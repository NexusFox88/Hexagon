"""One explicit business request per URI, scoped to an operator-selected session."""

import asyncio
import json
import os
import re
from collections.abc import Callable
from http.client import IncompleteRead
from typing import Any, TypeVar
from uuid import UUID, uuid4

from binex.adapters.base import literal_inputs
from binex.models.agent import AgentHealth
from binex.models.artifact import Artifact, Lineage
from binex.models.task import TaskNode
from hexagon import Hexagon, HexagonError


T = TypeVar("T")


async def _request(call: Callable[..., T], *args: str) -> T:
    # Binex treats TimeoutError as the node deadline. A socket timeout here
    # only means the acknowledgement may have been lost.
    try:
        return await asyncio.to_thread(call, *args)
    except (OSError, IncompleteRead) as exc:
        raise ConnectionError("Lost contact with Hexagon. Reuse the same request ID.") from exc


class Plugin:
    prefix = "hexagon"

    def create_adapter(self, uri: str, node_config: dict[str, Any]) -> "Adapter":
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", uri):
            raise ValueError("Use hexagon:// followed by a stable request ID")
        if node_config and node_config != {"result": "structured"}:
            raise ValueError("Configure the session outside the workflow")
        session = os.getenv("HEXAGON_BINEX_SESSION_ID")
        if not session:
            raise ValueError("Set HEXAGON_BINEX_SESSION_ID to a dedicated session UUID")
        return Adapter(Hexagon.local(timeout=15), str(UUID(session)), "binex:" + uri)


class Adapter:
    def __init__(self, client: Hexagon, session: str, key: str):
        self.client = client
        self.session = session
        self.key = key
        self.running: dict[str, str] = {}

    async def execute(
        self, task: TaskNode, input_artifacts: list[Artifact], trace_id: str,
    ) -> list[Artifact]:
        if not task.deadline_ms or task.deadline_ms < 1:
            raise ValueError("Set a positive deadline_ms for the node")
        if task.tools or (task.config and task.config != {"result": "structured"}):
            raise ValueError("Configure tools in Hexagon and use a single result")
        if not task.system_prompt or not task.system_prompt.strip():
            raise ValueError("Provide task instructions in system_prompt")
        if any(a.status != "complete" for a in input_artifacts):
            raise ValueError("An upstream artifact is incomplete")

        # Replaying a workflow allocates fresh run, trace and artifact IDs.
        # Keep those out of both the request key and the submitted text.
        inputs = literal_inputs(task)
        upstream = [
            {"from": a.lineage.produced_by, "type": a.type, "content": a.content}
            for a in input_artifacts
        ]
        text = task.system_prompt
        if inputs or upstream:
            text += "\n\nInput data (JSON)\n" + json.dumps(
                {"inputs": inputs, "artifacts": upstream}, sort_keys=True, allow_nan=False,
            )
        submitted = await _request(self.client.submit, self.session, text, self.key)
        run_id = submitted["id"]
        self.running[task.id] = run_id
        try:
            # A Binex timeout stops observation. Only an explicit cancel stops the run.
            while True:
                run = await _request(self.client.run, run_id)
                if run["state"] == "completed":
                    break
                if run["state"] in ("failed", "cancelled"):
                    raise RuntimeError(f"Hexagon run {run_id} {run['state']}")
                await asyncio.sleep(1)
        finally:
            self.running.pop(task.id, None)

        result = run.get("output") or {}
        validation = (result.get("validation") or {}).get("status")
        if validation == "invalid":
            raise ValueError(f"Hexagon run {run_id} failed output validation")
        if task.config.get("result") == "structured":
            if validation != "valid" or "structured" not in result:
                raise ValueError(f"Hexagon run {run_id} needs a validated result")
            output = result["structured"]
        else:
            output = result.get("text")
            if not isinstance(output, str) or not output.strip():
                raise ValueError(f"Hexagon run {run_id} returned no text")
        return [Artifact(
            id=str(uuid4()), run_id=task.run_id, type="result", content=output,
            metadata={"hexagon_run_id": run_id},
            lineage=Lineage(produced_by=task.node_id, derived_from=[a.id for a in input_artifacts]),
        )]

    async def cancel(self, task_id: str) -> None:
        if run_id := self.running.get(task_id):
            await _request(self.client.cancel, run_id)

    async def health(self) -> AgentHealth:
        try:
            session = await _request(self.client.session, self.session)
        except (OSError, HexagonError, RuntimeError, ValueError):
            return AgentHealth.DOWN
        return AgentHealth.ALIVE if session["state"] == "open" else AgentHealth.DEGRADED
