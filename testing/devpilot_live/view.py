"""Private read-only viewer bridge used by the browser contract test."""

import json
import sys
import time
from pathlib import Path

from hexagon import Hexagon, SQLiteTimeline

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "examples/external-runs"))
from phone import phone_frames

if __name__ == "__main__":
    client = Hexagon.local()
    root = Path(sys.argv[1])
    deadline = time.monotonic() + 10
    while not (root / "run").exists() and time.monotonic() < deadline:
        time.sleep(0.05)
    run = (root / "run").read_text()
    if len(sys.argv) == 4 and sys.argv[2] == "page":
        handle = client.tracked(run)
        print(json.dumps(handle.page(sys.argv[3])))
        sys.exit(0)
    with SQLiteTimeline(root / "reopened.db") as store:
        for frame in phone_frames(client.follow_external_run(run, store)):
            sys.stdout.write(frame)
            sys.stdout.flush()
            if len(sys.argv) > 2 and sys.argv[2] == "interrupt" and '"id":"2"' in frame:
                break
