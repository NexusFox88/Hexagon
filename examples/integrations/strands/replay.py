"""Drive Strands across a worker crash with a recorded tool request."""

import json
import os
import sqlite3
import subprocess
import sys
from dataclasses import astuple
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from strands import Agent, tool
from strands.models.model import Model
from strands.session.snapshot_session_manager import SnapshotSessionManager
from strands.storage.local_file_storage import LocalFileStorage
from ticket import Receipt, recover, ticket_tool


class RecordedRequest(Model):
    """One deterministic model turn. Never call a provider during replay."""

    def __init__(self, name="create_ticket"):
        self.name = name

    def get_config(self):
        return {"model_id": "recorded-turn"}

    def update_config(self, **kwargs):
        pass

    def structured_output(self, *args, **kwargs):
        raise NotImplementedError

    async def stream(self, messages, *args, **kwargs):
        yield {"messageStart": {"role": "assistant"}}
        if (
            messages[-1]["role"] == "user"
            and "toolResult" in messages[-1]["content"][0]
        ):
            yield {"contentBlockStart": {"contentBlockIndex": 0, "start": {}}}
            yield {
                "contentBlockDelta": {
                    "contentBlockIndex": 0,
                    "delta": {"text": "Request completed"},
                }
            }
            reason = "end_turn"
        else:
            yield {
                "contentBlockStart": {
                    "contentBlockIndex": 0,
                    "start": {"toolUse": {"name": self.name, "toolUseId": "call-1"}},
                }
            }
            yield {
                "contentBlockDelta": {
                    "contentBlockIndex": 0,
                    "delta": {"toolUse": {"input": "{}"}},
                }
            }
            reason = "tool_use"
        yield {"contentBlockStop": {"contentBlockIndex": 0}}
        yield {"messageStop": {"stopReason": reason}}


STEP = "invoice_ticket"
REVISION = "invoice_v1"


def lookup(directory, generation):
    with sqlite3.connect(directory / "tickets.db") as db:
        rows = db.execute(
            "SELECT * FROM tickets WHERE generation = ?", (generation,)
        ).fetchall()
    return Receipt(*rows[0]) if len(rows) == 1 else None


def drive(directory, run_id, stage):
    def insert(generation):
        receipt = Receipt(run_id, STEP, REVISION, generation, str(uuid4()))
        with sqlite3.connect(directory / "tickets.db") as db:
            db.execute("INSERT INTO tickets VALUES (?, ?, ?, ?, ?)", astuple(receipt))
        if stage == "crash":
            # The destination has committed. There is no tool result yet.
            os._exit(71)
        return receipt

    @tool
    def create_ticket() -> str:
        """Open the assigned support request."""
        return insert(str(uuid4())).ticket

    if run_id != "baseline":
        from hexagon import Hexagon

        job = Hexagon.local().tracked(run_id)
        create_ticket = ticket_tool(job, STEP, REVISION, insert)

    agent = Agent(
        model=RecordedRequest(),
        tools=[create_ticket],
        checkpointing=True,
        session_manager=SnapshotSessionManager(
            "helpdesk", storage=LocalFileStorage(str(directory))
        ),
        callback_handler=None,
    )
    marker = directory / "checkpoint.json"
    result = (
        agent("Create a ticket for my duplicate invoice.")
        if stage == "start"
        else agent({"checkpointResume": {"checkpoint": json.loads(marker.read_text())}})
    )
    if stage == "crash":
        raise RuntimeError("The tool did not reach the injected crash")
    if stage == "end":
        assert result.stop_reason == "end_turn"
        return
    assert result.checkpoint.position == (
        "after_model" if stage == "start" else "after_tools"
    )
    if stage == "resume":
        reply = agent.messages[-1]["content"][0]["toolResult"]
        assert reply["status"] == "success" and reply["toolUseId"] == "call-1"
        (directory / "answer").write_text(reply["content"][0]["text"])
    marker.write_text(json.dumps(result.checkpoint.to_dict()))


def replay(job=None):
    run_id = job.id if job else "baseline"
    with TemporaryDirectory() as temp:
        path = Path(temp)
        with sqlite3.connect(path / "tickets.db") as db:
            # Intentionally allow duplicates so the baseline can reproduce the failure.
            db.execute(
                "CREATE TABLE tickets(run, operation, revision, generation, ticket)"
            )

        def worker(stage):
            result = subprocess.run(
                [sys.executable, __file__, temp, run_id, stage], check=False, timeout=60
            )
            assert result.returncode == (71 if stage == "crash" else 0), stage

        worker("start")
        worker("crash")
        if job:
            # subprocess.run reaped the only writer. The local database has no queued jobs.
            stopped = str(uuid4())
            reference = recover(
                job, STEP, REVISION, lambda g: lookup(path, g), stop_id=stopped
            )
        worker("resume")
        worker("end")
        with sqlite3.connect(path / "tickets.db") as db:
            tickets = db.execute("SELECT ticket FROM tickets").fetchall()
        assert len(tickets) == (1 if job else 2)
        if job:
            assert reference == tickets[0][0] == (path / "answer").read_text()
            job.finish()
        print(
            "Recovered" if job else "Baseline",
            len(tickets),
            "ticket(s)",
            flush=True,
        )


if __name__ == "__main__":
    if sys.argv[1:] == ["--baseline"]:
        replay()
    elif len(sys.argv) == 1:
        from hexagon import Hexagon

        replay()
        replay(Hexagon.local().track("strands", str(uuid4())))
    else:
        drive(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
