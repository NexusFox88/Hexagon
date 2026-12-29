"""Run a fixed validation task in an isolated scratch directory with a paired device."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid

from hexagon import Hexagon, SQLiteTimeline


def demo(root):
    workspace = root / "input"
    workspace.mkdir()
    (workspace / "report.txt").write_text("one\ntwo\nthree\n")
    profile = root / "tasks.json"
    workspace_ref = "demo-" + str(uuid.uuid4())
    profile.write_text(json.dumps({
        "workspace_ref": workspace_ref, "root": str(workspace),
        "tasks": {"validate": {"argv": [
            str(Path(sys.executable).resolve()), "-I", "-c",
            "from pathlib import Path; raise SystemExit(len(Path('report.txt').read_text().splitlines()) != 3)",
        ]}},
    }))
    owner = Hexagon.local()
    runner = [sys.executable, "-m", "hexagon.runner", "--state", str(root / "private")]
    invite = owner.invite_runner(workspace_ref)
    device = subprocess.check_output([
        *runner, "pair", "--server", owner.base_url, "--config", str(profile),
        "--allow-workspace", workspace_ref,
    ], input=invite["code"] + "\n", text=True, timeout=20).strip()
    try:
        run = owner.create_external_run({
            "executor": "reports", "external_id": str(uuid.uuid4()), "workspace_ref": workspace_ref,
        })["id"]
        request = {"runner_id": device, "action_id": "validation", "task": "validate"}
        owner.dispatch_action(run, **request)
        # Close the viewer while the independent worker runs.
        with SQLiteTimeline(root / "view.db") as view:
            stream = owner.follow_external_run(run, view)
            print(next(stream)["type"])
            stream.close()
        subprocess.run([*runner, "once"], check=True, timeout=20)
        action = owner.dispatch_action(run, **request)
        if action["state"] != "succeeded":
            raise RuntimeError("Inspect the runner receipt before continuing.")
        owner.finish_external_run(run, {
            "source_id": "summary", "state": "completed", "data": {"summary": "Validated the report."},
        })
        with SQLiteTimeline(root / "view.db") as view:
            for row in owner.follow_external_run(run, view):
                print(row["id"], row["type"])
    finally:
        owner.revoke_runner(device)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        demo(Path(directory).resolve())
