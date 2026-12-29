"""Forward bounded test feedback to the private local DevPilot process."""

import os
import sys
import time
from pathlib import Path


def exchange(mailbox, feedback, output):
    os.umask(0o077)
    with (mailbox / "request.part").open("xb") as f:
        f.write(feedback.read_bytes())
    (mailbox / "request.part").replace(mailbox / "request")
    deadline = time.monotonic() + 170
    while time.monotonic() < deadline:
        if (mailbox / "response").is_file():
            output.write_bytes((mailbox / "response").read_bytes())
            return
        time.sleep(0.2)
    raise SystemExit(1)


if __name__ == "__main__":
    exchange(*(Path(arg) for arg in sys.argv[1:]))
