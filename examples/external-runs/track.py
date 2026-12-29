"""Track a non-agent worker. The file contents never enter the timeline."""

import sys
from pathlib import Path
from uuid import uuid4

from hexagon import Hexagon


def count(path):
    with path.open("rb") as stream:
        yield {"rows": sum(1 for _ in stream)}


if __name__ == "__main__":
    path = Path(sys.argv[1])
    job = Hexagon.local().track(
        "line-counter", sys.argv[2] if len(sys.argv) > 2 else str(uuid4())
    )
    print(job.id, flush=True)
    job.capture(
        lambda: count(path), mapper=lambda row: {"type": "counter.ready", "data": row}
    )
    job.finish()
