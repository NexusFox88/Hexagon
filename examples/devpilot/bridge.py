"""Optional owner-only routes for a single, trusted DevPilot installation."""

import asyncio
import hashlib
import hmac
import json
import logging
import os
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from fastapi.responses import StreamingResponse
from hexagon import HexagonError
from jarvis.api.middleware.auth import verify_admin_key
from jarvis.api.v1.mobile.agent_stream import AgentStreamRequest, agent_stream
from jarvis.api.v1.mobile.external_agents import ClaudeCodeRequest, claude_code_stream
from pydantic import BaseModel, ConfigDict, Field

log = logging.getLogger(__name__)


class CheckedEffect(BaseModel):
    """References to the operator's stop record and a separate effect receipt."""

    model_config = ConfigDict(extra="forbid")
    after: str = Field(pattern=r"^[1-9][0-9]{0,18}$")
    outcome: Literal["applied", "not_applied"]
    stop_id: UUID
    receipt_id: UUID


def install_local(app):
    from hexagon import Hexagon

    instance = UUID(os.environ["HEXAGON_INSTANCE_ID"])
    binding_key = bytes.fromhex(os.environ["HEXAGON_BINDING_KEY"])
    client = Hexagon.local(data_directory=os.environ["HEXAGON_DATA_DIR"])
    install(app, client, instance=instance, binding_key=binding_key)


def install(app, client, *, instance: UUID, binding_key: bytes):
    """Keep this instance ID and private key stable across restarts and workers."""
    if not isinstance(binding_key, bytes) or len(binding_key) < 32:
        raise ValueError("private_binding_key_required")
    executor = f"devpilot/{UUID(str(instance))}"
    router = APIRouter(
        prefix="/api/v1/mobile/project/hexagon",
        dependencies=[Depends(verify_admin_key)],
    )
    active = {}

    async def worker(job, endpoint, request):
        # This owner runs even if the HTTP observer leaves. Never log upstream output.
        try:
            response = await endpoint(request)
            ended = done = failed = False
            index = 0
            async for raw in response.body_iterator:
                if isinstance(raw, bytes):
                    raw = raw.decode()
                if raw.strip() == "data: [DONE]":
                    ended = True
                    continue
                if not raw.startswith("data: "):
                    continue
                kind = json.loads(raw[6:]).get("type")
                if kind not in ("session", "tool_call", "tool_result", "error", "done"):
                    continue
                failed |= kind == "error"
                done |= kind == "done"
                await asyncio.to_thread(job.emit, f"frame/{index}", "agent." + kind)
                index += 1
            if ended and (done or failed):
                await asyncio.to_thread(job.finish, "failed" if failed else "completed")
            else:
                log.warning("devpilot_stream_needs_reconciliation")
        except Exception:  # noqa: BLE001 - never leak provider exceptions into logs
            # Do not restart the model or fabricate success after a transport error.
            log.warning("devpilot_run_needs_reconciliation")

    async def start(key, mode, request, endpoint):
        digest = hmac.new(
            binding_key,
            mode.encode() + b"\0" + request.model_dump_json().encode(),
            hashlib.sha256,
        )
        try:
            job = await asyncio.to_thread(
                client.track, executor, str(key), workspace=digest.hexdigest()
            )
        except (OSError, HexagonError) as exc:
            if getattr(exc, "code", None) == "external_id_conflict":
                raise HTTPException(409, "job_input_changed") from None
            raise HTTPException(503, "history_unavailable") from None
        try:
            await asyncio.to_thread(job.claim)
        except (OSError, ValueError, HexagonError) as exc:
            if not (
                (isinstance(exc, ValueError) and str(exc) == "agent_not_running")
                or getattr(exc, "code", "") in ("event_source_conflict", "external_run_finished")
            ):
                raise HTTPException(503, "check_existing_run") from None
        else:
            task = asyncio.create_task(worker(job, endpoint, request))
            active[job.id] = task
            task.add_done_callback(lambda _: active.pop(job.id, None))
        return {"run": job.id}

    @router.post("/react/{key}", status_code=202)
    async def react(key: UUID, request: AgentStreamRequest):
        return await start(key, "react", request, agent_stream)

    @router.post("/claude/{key}", status_code=202)
    async def claude(key: UUID, request: ClaudeCodeRequest):
        return await start(key, "claude", request, claude_code_stream)

    async def inspect_job(run):
        record = await asyncio.to_thread(client.external_run, str(run))
        if record["executor"] != executor:
            raise HTTPException(404, "unknown_job")
        job = await asyncio.to_thread(client.tracked, str(run))
        return job, await asyncio.to_thread(job.recovery)

    def unavailable(exc):
        if getattr(exc, "status", None) == 404:
            return HTTPException(404, "unknown_job")
        if getattr(exc, "status", None) == 409:
            return HTTPException(409, "check_existing_run")
        return HTTPException(503, "history_unavailable")

    @router.get("/{run}/recovery")
    async def recovery(run: UUID, response: Response):
        response.headers["Cache-Control"] = "private, no-store"
        try:
            _, point = await inspect_job(run)
        except (OSError, ValueError, HexagonError) as exc:
            raise unavailable(exc) from None
        proof = point["resolution"]
        return {
            "run": str(run),
            "after": point["after"],
            "state": point["state"],
            "last_type": point["last_type"],
            "outcome": proof["outcome"] if proof else None,
        }

    @router.post("/{run}/reconcile")
    async def reconcile(run: UUID, checked: CheckedEffect):
        if str(run) in active:
            raise HTTPException(409, "worker_still_active")
        try:
            job, point = await inspect_job(run)
            # A lost acknowledgment can be retried only with the original evidence.
            if point["resolution"] is not None:
                if point["resolution"] != checked.model_dump(mode="json"):
                    raise HTTPException(409, "check_existing_run")
            elif (
                point["after"] != checked.after
                or point["last_type"] != "agent.tool_call"
                or point["state"] not in ("running", "cancelling")
            ):
                raise HTTPException(409, "check_existing_run")
            else:
                await asyncio.to_thread(
                    job.reconcile,
                    point,
                    outcome=checked.outcome,
                    receipt_id=checked.receipt_id,
                    stop_id=checked.stop_id,
                )
            return {"run": str(run), "state": "failed", "outcome": checked.outcome}
        except ValueError:
            raise HTTPException(400, "invalid_evidence") from None
        except (OSError, HexagonError) as exc:
            raise unavailable(exc) from None

    async def page(run, after):
        try:
            record = await asyncio.to_thread(client.external_run, str(run))
            if record["executor"] != executor:
                raise HTTPException(404, "unknown_job")
            rows = await asyncio.to_thread(client.external_events, str(run), after=after)
            events = [{"id": row["id"], "type": row["type"]} for row in rows["events"]]
            return {"run": str(run), "events": events}, record["state"]
        except (OSError, HexagonError) as exc:
            if getattr(exc, "status", None) in (400, 404, 409):
                raise HTTPException(exc.status, "invalid_view") from None
            raise HTTPException(503, "history_unavailable") from None

    @router.get("/{run}/events")
    async def events(
        run: UUID,
        response: Response,
        after: str = Query("0", pattern=r"^(0|[1-9][0-9]{0,18})$"),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        batch, _ = await page(run, after)
        return batch

    @router.get("/{run}/stream")
    async def stream(
        run: UUID,
        last_event_id: Annotated[str, Header(pattern=r"^(0|[1-9][0-9]{0,18})$")] = "0",
    ):
        first, state = await page(run, last_event_id)
        final = {"completed", "failed", "cancelled"}
        if not first["events"] and state in final:
            return Response(status_code=204)

        async def follow():
            cursor, batch = last_event_id, first
            heartbeat = asyncio.get_running_loop().time()
            while True:
                for row in batch["events"]:
                    cursor = row["id"]
                    yield f"id: {cursor}\ndata: {json.dumps(row)}\n\n"
                    if row["type"] in ("run.completed", "run.failed", "run.cancelled"):
                        return
                if not batch["events"]:
                    await asyncio.sleep(0.75)
                    now = asyncio.get_running_loop().time()
                    if now - heartbeat >= 15:
                        heartbeat = now
                        yield ": keepalive\n\n"
                try:
                    batch, status = await page(run, cursor)
                except HTTPException:
                    # The next request can resume at the last complete frame.
                    return
                if not batch["events"] and status in final:
                    return

        return StreamingResponse(
            follow(), media_type="text/event-stream", headers={"Cache-Control": "private, no-store"}
        )

    app.include_router(router)
