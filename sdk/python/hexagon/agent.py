"""Small, provider-independent adapters for existing application workers."""

import asyncio
import re
from uuid import UUID, uuid4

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

    def operation(self, operation_id):
        from .operation import Operation

        return Operation(self.client, self.id, operation_id)

    def replay(self, after="0"):
        """Read through the head seen at the first read, without following new writes."""
        if not isinstance(after, str) or not re.fullmatch(r"0|[1-9][0-9]{0,18}", after):
            raise ValueError("invalid_cursor")
        end = int(self.client.external_run(self.id)["last_id"])
        cursor = int(after)
        if cursor > end:
            raise ValueError("cursor_ahead")
        while cursor < end:
            events = self.client.external_events(self.id, str(cursor))["events"]
            if not events:
                raise ValueError("incomplete_history")
            for event in events:
                if event["id"] != str(cursor + 1):
                    raise ValueError("incomplete_history")
                cursor += 1
                yield event
                if cursor == end:
                    return

    def receive(self, child_id):
        return self.client.request(
            "POST", f"/external-runs/{self.id}/deliveries", {"child_id": child_id}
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

    def recovery(self):
        """Read the last committed checkpoint without starting or resuming work."""
        head = self.client.external_run(self.id)
        cursor = head["last_id"]
        rows = self.client.external_events(self.id, after=str(int(cursor) - 1))["events"]
        if not rows or rows[0]["id"] != cursor:
            raise ValueError("missing_checkpoint")
        last = rows[0]
        receipt = None
        if last["source_id"] == "agent/reconcile" and last["type"] == "run.failed":
            data = last["data"]
            if data.get("reason") == "worker_interrupted":
                receipt = {key: data[key] for key in
                           ("after", "outcome", "receipt_id", "stop_id")}
        return {"run_id": self.id, "state": head["state"], "after": cursor,
                "last_type": last["type"], "resolution": receipt}

    def reconcile(self, checkpoint, *, stop_id, outcome, receipt_id):
        """Close an interrupted worker after independent verification of its last effect.

        Both UUIDs refer to evidence retained by the trusted application. Never
        call this on timeout alone, or use a new checkpoint to retry a stale write.
        """
        if checkpoint["run_id"] != self.id or checkpoint["state"] not in ("running", "cancelling"):
            raise ValueError("invalid_checkpoint")
        after = checkpoint["after"]
        if not isinstance(after, str) or not re.fullmatch(r"[1-9][0-9]{0,18}", after):
            raise ValueError("invalid_checkpoint")
        if any(not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", str(x))
               for x in (stop_id, receipt_id)):
            raise ValueError("invalid_evidence")
        stop, receipt = UUID(str(stop_id)), UUID(str(receipt_id))
        if not stop.int or not receipt.int or stop == receipt or outcome not in ("applied", "not_applied"):
            raise ValueError("invalid_evidence")
        return self.client.finish_external_run(self.id, {
            "source_id": "agent/reconcile", "state": "failed", "expected_after": after,
            "data": {"reason": "worker_interrupted", "after": after, "outcome": outcome,
                     "stop_id": str(stop), "receipt_id": str(receipt)},
        })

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
