"""Report a read-only batch job from an existing backend. No model or sandbox required."""
import argparse
from pathlib import Path
from uuid import uuid4

from hexagon import Hexagon


def count(client, path, job):
    run = client.create_external_run({"executor": "line-counter", "external_id": job})
    key = run["id"]
    print(key, flush=True)
    if run["state"] != "running":
        return
    try:
        with path.open("rb") as stream:
            lines = sum(1 for _ in stream)
    except OSError:
        client.finish_external_run(key, {
            "state": "failed", "source_id": "error", "data": {"summary": "Input unavailable."},
        })
        raise
    # Keep raw input and local paths out of the timeline.
    client.append_external_event(key, {
        "type": "file.counted", "source_id": "count", "expected_after": "1",
        "data": {"lines": lines},
    })
    client.finish_external_run(key, {
        "state": "completed", "source_id": "result", "expected_after": "2",
        "data": {"summary": f"Counted {lines} lines."},
    })


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("file", type=Path)
    parser.add_argument("--job", default=str(uuid4()), help="Reuse only for the same immutable input.")
    args = parser.parse_args()
    count(Hexagon.local(), args.file, args.job)
