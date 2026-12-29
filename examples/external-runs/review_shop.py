"""Prepare an isolated Git exercise for Infrastructure > Runners. Requires Git and pytest."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys

CHECKS = """from shipping import fee


def test_below():
    assert fee(499) == 40


def test_boundary():
    assert fee(500) == 0


def test_above():
    assert fee(501) == 0
"""

# A small deterministic example of the repair adapter contract.
ADAPTER = """import json
from pathlib import Path
import sys

request = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
if request["tests"]["failed"] != 1 or "test_boundary" not in request["output"]:
    raise SystemExit("Expected a single failure at the delivery threshold")
new_patch = request["diff"].replace("+    return 0 if total > 500", "+    return 0 if total >= 500")
Path(sys.argv[2]).write_bytes(new_patch.encode("utf-8"))
"""


def generate(root):
    if importlib.util.find_spec("pytest") is None:
        raise SystemExit("Install pytest in the active Python environment first.")
    root = root.resolve()
    root.mkdir(mode=0o700)
    repo = root / "shop"
    repo.mkdir()
    python = str(Path(sys.executable).resolve())
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_TERMINAL_PROMPT="0")

    def git(*args):
        return subprocess.check_output(["git", "-c", "core.hooksPath=" + os.devnull, *args],
                                       env=env, cwd=repo)

    git("init", "-q", "-b", "main")
    git("config", "user.name", "Shop example")
    git("config", "user.email", "shop@example.invalid")
    git("config", "core.autocrlf", "false")
    (repo / "test_shipping.py").write_bytes(CHECKS.encode())
    source = repo / "shipping.py"
    original = b"def fee(total):\n    return 40\n"
    source.write_bytes(original)
    git("add", "shipping.py", "test_shipping.py")
    git("commit", "-qm", "Charge a flat shipping fee")
    git("init", "-q", "--bare", str(root / "destination.git"))
    git("remote", "add", "origin", str(root / "destination.git"))
    git("push", "-q", "origin", "main:main")
    source.write_bytes(b"def fee(total):\n    return 0 if total > 500 else 40\n")
    patch = root / "shipping.patch"
    patch.write_bytes(git("diff", "--", "shipping.py"))
    source.write_bytes(original)
    adapter = root / "repair.py"
    adapter.write_bytes(ADAPTER.encode())
    config = {
        "root": str(repo),
        "workspace_ref": "delivery-shop",
        "tasks": {
            "verify": {
                "argv": [python, "-m", "pytest", "-q", "--junitxml", "{report}"],
                "patch_file": str(patch),
                "delivery": {
                    "branch": "main", "remote": "origin", "repair_argv": [python, str(adapter)],
                },
            }
        },
    }
    (root / "tasks.json").write_text(json.dumps(config, indent=2), encoding="utf-8")
    print("Created a disposable repository and local remote in", root)
    print("Open Infrastructure > Runners. Pair delivery-shop from this directory, then run verify.")
    print("Expected: one failure at 500. Request repair, review the new comparison and approve it.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python review_shop.py NEW_PRIVATE_DIRECTORY")
    generate(Path(sys.argv[1]))
