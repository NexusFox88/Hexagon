"""Read Spiral's actual runner history from a disposable checkout."""

import subprocess, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256
from project import snapshot
from hexagon import Hexagon

for case in ("pass", "fail"):
    with TemporaryDirectory() as home, TemporaryDirectory() as cache:
        binary = sys.argv[1]
        db = Path(cache) / "events.db"

        def read():
            return snapshot(binary, home, "example/changes#1", 7)

        def apply(job, source):
            for row in source["rows"]:
                job.emit(
                    "span/" + sha256(str(row["id"]).encode()).hexdigest(),
                    "span." + row["kind"],
                )

        with subprocess.Popen(
            [binary, "demo", home, case],
            stdout=subprocess.PIPE,
            stdin=subprocess.PIPE,
            text=True,
        ) as proc:
            try:
                assert proc.stdout.readline().strip() == "checking"
                start = read()
                assert start["state"] == "in_flight"
                local = Hexagon.embedded(db)
                first = local.track("worker", "run-7")
                apply(first, start)
                cursor = first.replay()[-1]["id"]
                local.close()
                proc.communicate("go\n", timeout=45)
                assert proc.returncode == 0
            finally:
                if proc.poll() is None:
                    proc.kill()
        end = read()
        assert end["state"] == {"pass": "success", "fail": "failed"}[case]
        reopened = Hexagon.embedded(db)
        job = reopened.track("worker", "run-7")
        apply(job, end)
        apply(job, end)
        assert len(job.replay()) == len(end["rows"])
        assert any(row["type"] == "span.run_finished" for row in job.replay(cursor))
        reopened.close()
        print("Spiral", case, len(start["rows"]), len(end["rows"]))
