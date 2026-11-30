"""Bound native process keep-alive to one Runtime Run, without network access."""
import fcntl
import json
from pathlib import Path
import sys
import time


def wait_for_run(state_path, seconds, startup_seconds=30, pulse=False):
    path = Path(state_path)
    deadline = time.monotonic() + seconds
    startup_deadline = min(deadline, time.monotonic() + startup_seconds)
    observed = False
    next_pulse = 0
    while time.monotonic() < deadline:
        try:
            state = json.loads(path.read_text())["state"]
            observed = True
            if state in ("exited", "failed", "cancelled", "interrupted"):
                return 0
        except FileNotFoundError:
            if observed or time.monotonic() >= startup_deadline:
                return 1
        if pulse and time.monotonic() >= next_pulse:
            print("hexagon-run-active", flush=True)
            next_pulse = time.monotonic() + 5
        time.sleep(0.25)
    return 124


if __name__ == "__main__":
    path = Path(sys.argv[1])
    # Duplicate/recovered native process requests cannot create two long-lived
    # guards. This helper never starts or replays the Harness itself.
    with (path.parents[2] / (path.parent.name + ".keepalive.lock")).open("w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit(0)
        raise SystemExit(wait_for_run(path, int(sys.argv[2]), pulse="--pulse" in sys.argv[3:]))
