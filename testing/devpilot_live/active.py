"""Start one real request, wait for browser reattachment and reject its diff."""

import os
import sys
import time
from pathlib import Path

from hexagon.runner import pair
from journey import (
    check,
    check_shop,
    context,
    git,
    latest,
    pinned_fixture,
    replay,
    start,
    tick,
    write,
)


def run(upstream, work, mode):
    pinned_fixture(upstream)
    root = work / mode
    start(root, mode, upstream, work.parent / "baseline")
    ctx = context(root, mode, upstream)
    client, repo, run_id = ctx["client"], ctx["repo"], ctx["run"]
    before = git(repo, "rev-parse", "HEAD")
    deadline = time.monotonic() + 20
    while not (root / "reconnected").is_file() and time.monotonic() < deadline:
        time.sleep(0.1)
    check((root / "reconnected").is_file(), "no_browser_rejoin")
    # A rejected action may not execute a check, create a commit, or push.
    marker = root / "unexpected-check"
    ref = "shop-" + mode
    task = {
        "argv": [
            str(Path(sys.executable).resolve()),
            "-I",
            "-c",
            "import pathlib,sys;pathlib.Path(sys.argv[1]).touch()",
            str(marker),
            "{report}",
        ],
        "delivery": {"branch": "review/" + mode},
        "patch_file": str(root / "initial.patch"),
    }
    config = {"root": str(repo), "workspace_ref": ref, "tasks": {"review": task}}
    code = client.invite_runner(ref)["code"]
    device = pair(root / "device", client.base_url, code, config, ref)
    write(root / "device_id", device.encode())
    try:
        client.dispatch_action(
            run_id, runner_id=device, action_id="reject-test", task="review"
        )
        check(tick(ctx) == "review", "review_expected")
        action = latest(ctx)
        check(
            action["review"]["diff"].encode() == (root / "initial.patch").read_bytes(),
            "diff_changed",
        )
        client.decide_action(
            run_id,
            action["action_id"],
            {"decision": "reject", "revision": action["proposal"]["revision"]},
        )
        check(client.external_run(run_id)["state"] == "cancelled", "not_cancelled")
        check(tick(ctx) in ("idle", "rejected"), "unexpected_work")
        check(
            not marker.exists() and git(repo, "rev-parse", "HEAD") == before,
            "unexpected_side_effect",
        )
        check_shop(repo)
        replay(ctx, True)
    finally:
        check(client.revoke_runner(device)["status"] == "revoked", "revoke_failed")


if __name__ == "__main__":
    os.umask(0o077)
    run(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3])
