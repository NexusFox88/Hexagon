"""Set up the unchanged business fixture for the installed Node client."""

import json
import os
import sys
from pathlib import Path

from devpilot_fixture import fixture_module
from hexagon.workspace import make_patch

module = fixture_module({"fixture": os.environ["HEXAGON_DEVPILOT_FIXTURE"]})
root = Path(sys.argv[1])
repo = module.make_fixture(root / "shop").path
for name in (
    "../outside",
    "shop/../../x",
    ".git/config",
    "shop/unknown.py",
    "/absolute",
):
    try:
        make_patch(repo, {name: "unexpected"})
    except (ValueError, OSError):
        continue
    raise AssertionError("unsafe path accepted")
remote = root / "review.git"
module.git(repo, "init", "--bare", str(remote))
module.git(repo, "remote", "add", "origin", str(remote))
module.git(repo, "push", "origin", "main:main")
print(json.dumps({"exe": str(Path(sys.executable).resolve())}))
