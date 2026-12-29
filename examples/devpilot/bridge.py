"""Optional owner-only routes for a single, trusted DevPilot installation."""

import asyncio
import hashlib
import hmac
import json
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from hexagon import HexagonError
from jarvis.api.middleware.auth import verify_admin_key
from jarvis.api.v1.mobile.agent_stream import AgentStreamRequest, agent_stream
from jarvis.api.v1.mobile.external_agents import ClaudeCodeRequest, claude_code_stream

log = logging.getLogger(__name__)


def install(app, client, *, instance: UUID, binding_key: bytes):
    """Keep this instance ID and private key stable across restarts and workers."""
    if not isinstance(binding_key, bytes) or len(binding_key) < 32:
        raise ValueError("private_binding_key_required")
    executor = f"devpilot/{UUID(str(instance))}"
    router = APIRouter(
        prefix="/api/v1/mobile/project/hexagon",
        dependencies=[Depends(verify_admin_key)],
    )
    active = set()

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
        except HexagonError as exc:
            if exc.code == "external_id_conflict":
                raise HTTPException(409, "job_input_changed") from None
            raise HTTPException(503, "history_unavailable") from None
        try:
            await asyncio.to_thread(job.claim)
        except (ValueError, HexagonError) as exc:
            if not (
                (isinstance(exc, ValueError) and str(exc) == "agent_not_running")
                or getattr(exc, "code", "")
                in ("event_source_conflict", "external_run_finished")
            ):
                raise HTTPException(503, "check_existing_run") from None
        else:
            task = asyncio.create_task(worker(job, endpoint, request))
            active.add(task)
            task.add_done_callback(active.discard)
        return {"run": job.id}

    @router.post("/react/{key}", status_code=202)
    async def react(key: UUID, request: AgentStreamRequest):
        return await start(key, "react", request, agent_stream)

    @router.post("/claude/{key}", status_code=202)
    async def claude(key: UUID, request: ClaudeCodeRequest):
        return await start(key, "claude", request, claude_code_stream)

    @router.get("/{run}/events")
    async def events(
        run: UUID,
        response: Response,
        after: str = Query("0", pattern=r"^(0|[1-9][0-9]{0,18})$"),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        try:
            record = await asyncio.to_thread(client.external_run, str(run))
            if record["executor"] != executor:
                raise HTTPException(404, "unknown_job")
            job = await asyncio.to_thread(client.tracked, str(run))
            return await asyncio.to_thread(job.page, after)
        except HexagonError as exc:
            if exc.status in (400, 404, 409):
                raise HTTPException(exc.status, "invalid_view") from None
            raise HTTPException(503, "history_unavailable") from None

    app.include_router(router)
