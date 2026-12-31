"""Simulate a lost acknowledgement after committing one local receipt."""
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4
import json
import os

from hexagon import Hexagon


def demo(client):
    with TemporaryDirectory() as directory:
        path = Path(directory) / "receipt.json"
        job = client.track("example", str(uuid4()))
        operation = job.operation("write_report")
        grant = operation.claim("revision_one")
        with path.open("x") as dest:
            json.dump({"grant": grant, "receipt": str(uuid4())}, dest)
            dest.flush()
            os.fsync(dest.fileno())
        # The writer is synchronous. Its file is closed before the reader takes over.
        stopped = str(uuid4())
        reopened = client.tracked(job.id).operation("write_report")
        pending = reopened.read()
        receipt = json.loads(path.read_text())
        if pending != receipt["grant"]:
            raise ValueError("Unexpected receipt")
        result = reopened.resolve(
            pending, outcome="applied", receipt_id=receipt["receipt"], stop_id=stopped
        )
        assert result["state"] == "applied"
        job.finish()
        print("Recovered one report", job.id)


if __name__ == "__main__":
    demo(Hexagon.local())
