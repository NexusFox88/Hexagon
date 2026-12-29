"""Small, provider-independent adapters for existing application workers."""

import asyncio
import re
from uuid import uuid4

from .external import SQLiteTimeline

# Only labels known to be structural are safe by default. Never forward
# arbitrary provider messages, arguments, tool output, or reasoning.
KINDS = frozenset(
    (
        "started",
        "session",
        "tool_call",
        "tool_result",
        "done",
        "error",
        "progress",
        "result",
    )
)


def project(event):
    kind = event.get("type") if isinstance(event, dict) else None
    if not isinstance(kind, str) or kind not in KINDS:
        return None
    return {"type": "agent." + kind, "data": {}}


class AgentRun:
    """One stable job in the caller's scheduler. All mutating calls are explicit."""

    def __init__(self, client, record):
        self.client, self.id, self.workspace = (
            client,
            record["id"],
            record["workspace_ref"],
        )

    def claim(self, phase="main"):
        """Acquire a one-shot execution claim before opening a lazy source."""
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", phase):
            raise ValueError("invalid_phase")
        current = self.client.external_run(self.id)
        if current["state"] != "running":
            raise ValueError("agent_not_running")
        # The same phase key with a fresh claimant conflicts atomically on the
        # server. A lost response requires reconciliation, never a new invocation.
        return self.client.append_external_event(
            self.id,
            {
                "source_id": "agent/claim/" + phase,
                "type": "agent.claimed",
                "expected_after": current["last_id"],
                "data": {"phase": phase, "claim": uuid4().hex},
            },
        )

    def emit(self, key, kind, data=None):
        return self.client.append_external_event(
            self.id, {"source_id": key, "type": kind, "data": data or {}}
        )

    def capture(self, source, *, phase="main", mapper=project):
        """Call source() once. A stream ending is not a successful job receipt."""
        self.claim(phase)
        for i, event in enumerate(source()):
            item = mapper(event)
            if item is not None:
                self.emit(
                    item.get("source_id", f"agent/{phase}/{i}"),
                    item["type"],
                    item.get("data"),
                )
        return self

    async def capture_async(self, source, *, phase="main", mapper=project):
        await asyncio.to_thread(self.claim, phase)
        i = 0
        async for event in source():
            item = mapper(event)
            if item is not None:
                await asyncio.to_thread(
                    self.emit,
                    item.get("source_id", f"agent/{phase}/{i}"),
                    item["type"],
                    item.get("data"),
                )
            i += 1
        return self

    def finish(self, state="completed", data=None):
        return self.client.finish_external_run(
            self.id, {"source_id": "agent/finish", "state": state, "data": data or {}}
        )

    def watch(self, path, *, max_retries=5):
        with SQLiteTimeline(path) as store:
            yield from self.client.follow_external_run(
                self.id, store, max_retries=max_retries
            )

    def propose_changes(self, runner_id, task="review", *, action_id="review"):
        return self.client.dispatch_action(
            self.id, runner_id=runner_id, task=task, action_id=action_id
        )

    def page(self, after="0"):
        rows = self.client.external_events(self.id, after=after)["events"]
        return {
            "run": self.id,
            "events": [{"id": row["id"], "type": row["type"]} for row in rows],
        }

    def review(self, **options):
        from .workspace import propose

        return propose(self, **options)

    def open_pull_request(self, **options):
        from .workspace import open_pull_request

        return open_pull_request(self.client, self.id, **options)
