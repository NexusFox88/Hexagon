"""Export the native Pi log for a completed run. The output can contain private data."""

import argparse
import json
import os
import tempfile
from pathlib import Path

from hexagon import Hexagon


def export_pi(client: Hexagon, run_id: str, destination: Path) -> None:
    if client.run(run_id)["state"] != "completed":
        raise ValueError("Select a completed run")
    after = "0"
    initialized = completed = False
    # The SDK returns chunks of stdout. A JSON record can straddle events or pages.
    with tempfile.NamedTemporaryFile(dir=destination.parent, mode="w+", encoding="utf-8",
                                     newline="") as stream:
        while not completed:
            page = client.events(run_id, after=after)["events"]
            if not page:
                raise ValueError("Missing run completion event")
            for event in page:
                cursor = event["id"]
                if not cursor.isdecimal() or int(cursor) <= int(after):
                    raise ValueError("Out-of-order event cursor")
                after = cursor
                if event["type"] == "agent.initialized":
                    if event["data"]["harness"]["id"] != "pi":
                        raise ValueError("This reader expects Pi")
                    initialized = True
                elif event["type"] == "harness.stdout":
                    stream.write(event["data"]["text"])
                elif event["type"] == "run.completed":
                    completed = True
                    break
        stream.seek(0)
        has_message = False
        for line in stream:
            if line.strip():
                row = json.loads(line)
                if not isinstance(row, dict):
                    raise ValueError("Expected a Pi JSON record")
                has_message |= row.get("type") == "message_end"
        if not initialized or not has_message:
            raise ValueError("Missing Pi session or messages")
        # Publish the complete private file without overwriting an existing export.
        os.link(stream.name, destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run_id")
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    export_pi(Hexagon.local(), args.run_id, args.destination)
