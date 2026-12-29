"""A one-step-at-a-time acceptance driver. It never clicks Console approvals."""

import argparse
import json
import os
from pathlib import Path

from journey import (
    MODEL,
    TARGET,
    UPSTREAM,
    after_console,
    check,
    check_shop,
    context,
    dispatch,
    git,
    identity,
    pinned_fixture,
    private_remote,
    repair,
    replay,
    start,
    write,
)


def verify_delivery(ctx):
    repo, root, mode = ctx["repo"], ctx["root"], ctx["mode"]
    client, run = ctx["client"], ctx["run"]
    check(client.external_run(run)["state"] == "completed", "run_incomplete")
    check_shop(repo, "HEAD^")
    author = identity(repo)
    check(
        git(repo, "log", "-1", "--format=%an%n%ae%n%cn%n%ce").decode().splitlines()
        == list(author) * 2,
        "commit_identity_changed",
    )
    check(
        git(repo, "diff", "--name-only", "HEAD^", "HEAD").decode().strip() == TARGET,
        "scope_changed",
    )
    sha = git(repo, "rev-parse", "HEAD").decode().strip()
    branch = "refs/heads/review/" + mode
    check(
        git(repo, "ls-remote", "--heads", "origin", branch).decode().split()
        == [sha, branch],
        "remote_drift",
    )
    patch = (root / "repair.patch").read_bytes()
    check(
        git(repo, "diff", "--binary", "HEAD^", "HEAD") == patch, "commit_patch_mismatch"
    )
    actions = client.runner_actions(run)["actions"]
    check(
        [a["operation"] for a in actions]
        == ["check", "repair", "check", "commit", "push"],
        "wrong_actions",
    )
    check(
        [a["state"] for a in actions] == ["failed"] + 4 * ["succeeded"],
        "wrong_outcomes",
    )
    check(
        actions[0]["receipt"]["tests"] == {"total": 3, "failed": 1, "skipped": 0},
        "wrong_red",
    )
    check(
        actions[2]["receipt"]["tests"] == {"total": 3, "failed": 0, "skipped": 0},
        "wrong_green",
    )
    check(actions[0]["approval"] != actions[2]["approval"], "approval_reused")
    evidence = []
    for idx, a in enumerate(actions):
        check(a["approval"] == a["proposal"]["revision"], "revision_drift")
        check(
            a["review"]["diff"].encode()
            == (patch if idx >= 2 else (root / "initial.patch").read_bytes()),
            "patch_drift",
        )
        receipt = a["receipt"]
        if idx >= 3:
            check(receipt["commit"] == sha, "wrong_commit")
        evidence.append(
            {
                "operation": a["operation"],
                "state": a["state"],
                "approval": a["approval"],
                **{k: receipt[k] for k in ("tests", "commit") if k in receipt},
            }
        )
    replay(ctx, True)
    write(
        root / "audit.json",
        json.dumps(
            {"mode": mode, "run": run, "head": sha, "actions": evidence}, indent=2
        ).encode(),
    )
    print(mode, "verified", sha)


def main():
    os.umask(0o077)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--work",
        type=Path,
        required=True,
        help="Private directory outside the upstream checkout",
    )
    p.add_argument("--upstream", type=Path, required=True)
    sub = p.add_subparsers(dest="step", required=True)
    for step in ("setup", "start", "dispatch", "repair", "consume", "verify", "draft"):
        cmd = sub.add_parser(step)
        if step != "setup":
            cmd.add_argument("mode", choices=("react", "claude"))
        if step == "dispatch":
            cmd.add_argument("repo", help="OWNER/hexagon-devpilot-live-SUFFIX")
        if step == "repair":
            cmd.add_argument(
                "reviewed_revision",
                help="Exact initial revision to approve for checks and repair",
            )
        if step == "draft":
            cmd.add_argument(
                "revision", help="Explicitly request a draft for this pushed revision"
            )
        if step == "consume":
            cmd.add_argument("operation", choices=("check", "commit", "push"))
    a = p.parse_args()
    upstream = a.upstream.resolve(strict=True)
    work = a.work.resolve()
    check(not work.is_relative_to(upstream), "separate_directories_required")
    work.mkdir(mode=0o700, parents=True, exist_ok=True)
    check(
        work.stat().st_uid == os.getuid() and work.stat().st_mode & 0o077 == 0,
        "private_work_directory_required",
    )
    baseline = work / "baseline"
    fixture = pinned_fixture(upstream)
    if a.step == "setup":
        check(not baseline.exists(), "fresh_baseline_required")
        fixture.make_fixture(baseline)
        check_shop(baseline)
        identity(baseline, configure=True)
        git(
            baseline,
            "commit",
            "--amend",
            "--reset-author",
            "-m",
            "Record upstream DevPilot shipping exercise at " + UPSTREAM[:7],
        )
        print("Local baseline", git(baseline, "rev-parse", "HEAD").decode().strip())
        return
    if a.step in ("start", "repair"):
        check(all(os.environ.get(k) for k in MODEL), "model_configuration_missing")
    root = work / a.mode
    if a.step == "start":
        start(root, a.mode, upstream, baseline)
        return
    ctx = context(root, a.mode, upstream)
    check(
        git(ctx["repo"], "branch", "--show-current").decode().strip()
        == "review/" + a.mode,
        "wrong_local_branch",
    )
    if a.step == "dispatch":
        write(root / "destination", a.repo.encode())
        dispatch(ctx, a.repo)
        print(
            ctx["client"].base_url.rstrip("/") + "/console/#runners?run=" + ctx["run"]
        )
        return
    slug = (root / "destination").read_text().strip()
    remote = private_remote(slug)
    for flags in ([], ["--push"]):
        check(
            git(ctx["repo"], "remote", "get-url", *flags, "--all", "origin")
            .decode()
            .splitlines()
            == [remote],
            "destination_changed",
        )
    identity(ctx["repo"])
    if a.step == "repair":
        repair(ctx, a.reviewed_revision)
    elif a.step == "consume":
        after_console(ctx, a.operation)
    else:
        verify_delivery(ctx)
        if a.step == "draft":
            handle = ctx["client"].tracked(ctx["run"])
            result = handle.open_pull_request(
                state=root / "device",
                repository=slug,
                base="main",
                revision=a.revision,
                title="Include orders of exactly Rs. 500 in free delivery ("
                + a.mode
                + ")",
                body="Orders of Rs. 500 paid the standard fee. The inclusive comparison fixes that boundary and preserves the fee at Rs. 499. All three original tests passed after review.",
            )
            write(root / "pr.json", json.dumps(result, indent=2).encode())
            print(result["url"])


if __name__ == "__main__":
    main()
