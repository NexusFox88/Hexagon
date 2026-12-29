"""Opt-in live DevPilot integration for the pinned public shop exercise."""

import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from uuid import uuid4

from hexagon import Hexagon, SQLiteTimeline
from hexagon.runner import Runner, ledger
from hexagon.workspace import make_patch

UPSTREAM = "aecb25dd44221dd1df0abdf38ee41ca1ca1864bb"
HERE = Path(__file__).resolve().parent
SHOP_TREE = "87d962c6beefa8c48d56c641c4732ac0a15db467"
TARGET = "shop/delivery.py"
MODEL = (
    "MINIMAX_ANTHROPIC_MODEL",
    "MINIMAX_ANTHROPIC_API_KEY",
    "MINIMAX_ANTHROPIC_BASE_URL",
)


def check(ok, why):
    if not ok:
        raise RuntimeError(why)


def git(root, *args, payload=None):
    # Git uses the configured credentials of the developer account only for the test remote.
    env = {
        k: v
        for k, v in os.environ.items()
        if not k.startswith("GIT_") and k not in MODEL
    }
    r = subprocess.run(
        ["git", "-c", "core.hooksPath=" + os.devnull, *args],
        cwd=root,
        input=payload,
        env=env,
        capture_output=True,
        check=False,
        timeout=70,
    )
    check(r.returncode == 0, "git_" + args[0])
    return r.stdout


def identity(repo, configure=False):
    keys = ("user.name", "user.email")
    author = tuple(os.environ.get(k) for k in ("GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL"))
    check(all(author), "set_GIT_AUTHOR_NAME_and_GIT_AUTHOR_EMAIL")
    for key, value in zip(keys, author):
        if configure:
            git(repo, "config", "--local", key, value)
        else:
            check(
                git(repo, "config", "--local", "--get", key).decode().strip() == value,
                "wrong_checkout_identity",
            )
    return author


def private_remote(slug):
    check(
        re.fullmatch(r"[A-Za-z0-9-]+/hexagon-devpilot-live-[A-Za-z0-9_-]+", slug),
        "private_target_only",
    )

    def api(route):
        return json.loads(
            subprocess.check_output(
                ["gh", "api", "--hostname", "github.com", route],
                timeout=30,
                env={k: v for k, v in os.environ.items() if k not in MODEL},
            )
        )

    record = api("repos/" + slug)
    check(
        record["full_name"] == slug
        and record["private"]
        and not record["fork"]
        and record["owner"]["id"] == api("user")["id"],
        "private_owner_required",
    )
    return "https://github.com/" + slug + ".git"


def check_shop(repo, revision="HEAD"):
    check(
        git(repo, "rev-parse", revision + "^{tree}").decode().strip() == SHOP_TREE,
        "wrong_shop_tree",
    )
    check(not git(repo, "status", "--porcelain"), "dirty_shop")


def pinned_fixture(upstream):
    check(
        git(upstream, "rev-parse", "HEAD").decode().strip() == UPSTREAM,
        "wrong_upstream",
    )
    check(not git(upstream, "status", "--porcelain"), "dirty_upstream")
    source = upstream / "tests/fixture_repo.py"
    check(
        hashlib.sha256(source.read_bytes()).hexdigest()
        == "4429fce17bf681c6e47ab6bbe49c5d61b6f699ee6d5fe01ece2a812a27355ea3",
        "fixture_mismatch",
    )
    sys.path.insert(0, str(source.parent))
    import fixture_repo

    return fixture_repo


def write(path, value):
    temporary = path.with_suffix(".part")
    temporary.write_bytes(value)
    temporary.replace(path)


def execute_model(ctx, phase, extra=None):
    home = ctx["root"]
    repo = ctx["repo"]
    upstream = ctx["upstream"]
    engine = ctx["mode"]
    client = ctx["client"]
    run = ctx["run"]

    handle = client.tracked(run)
    handle.claim(phase)

    def event(name, seq, data):
        handle.emit(phase + "-" + str(seq), "devpilot." + name, data)
        print(engine, phase, name, data.get("tool", ""), flush=True)

    with tempfile.TemporaryDirectory(prefix="hxshop-") as tmp:
        workspace = Path(tmp).resolve()
        for f in [
            "shop/__init__.py",
            TARGET,
            "tests/test_delivery.py",
            "pyproject.toml",
        ]:
            path = workspace / f
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(git(repo, "show", "HEAD:" + f))
        if extra:
            check(
                extra["base"] == git(repo, "rev-parse", "HEAD").decode().strip(),
                "moved_base",
            )
            git(workspace, "apply", "-", payload=extra["diff"].encode())
            check(
                extra["tests"]["failed"]
                and "test_order_at_500_ships_free" in extra["output"],
                "no_real_feedback",
            )
            task = (
                "The shop owner has now confirmed that a total of Rs. 500 or more ships free. "
                "Repair the failing boundary condition. Preserve the refactoring and the smaller order fee. "
                "Make a minimal change. The trusted test runner reported this failure:\n"
                + extra["output"][-1500:]
            )
        else:
            task = (
                "Refactor the delivery_fee function by extracting the existing free-delivery comparison into "
                "a clearly named boolean local variable and using that variable in the if statement. "
                "Preserve all existing behavior exactly in this first refactoring step. "
                "The owner will review the shipping policy separately after the automated checks."
            )
        prompt = (
            "Read shop/delivery.py, then edit that file in this workspace using the file tools. "
            "Do not edit any other file, change tests, run commands, install packages, or use Git. "
            "The review service runs the test suite separately. Use relative paths, keep the newline at EOF, "
            "and after saving reply with one sentence. " + task
        )
        env = {
            k: os.environ[k]
            for k in (
                "PATH",
                "LANG",
                "TMPDIR",
                "TEMP",
                "TMP",
                "SYSTEMROOT",
                "WINDIR",
                "PATHEXT",
                "PROGRAMFILES",
                "LOCALAPPDATA",
                "APPDATA",
                "COMSPEC",
                *MODEL,
            )
            if k in os.environ
        }
        env.update(
            PYTHONPATH=os.pathsep.join(
                [str(upstream / "src"), str(upstream / "agent-installer")]
            ),
            PYTHONDONTWRITEBYTECODE="1",
            PYTHONUNBUFFERED="1",
        )
        event("started", 0, {"mode": engine, "phase": phase})
        proc = subprocess.Popen(
            [sys.executable, str(HERE / "engine.py"), engine, str(workspace)],
            cwd=workspace,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
        proc.stdin.write(prompt.encode())
        proc.stdin.close()
        trace = []
        with proc:
            for i, line in enumerate(proc.stdout, 1):
                data = json.loads(line)
                kind = data.pop("kind")
                trace.append({"kind": kind, **data})
                write(home / (phase + ".json"), json.dumps(trace, indent=2).encode())
                if kind in ("failure", "error"):
                    print(kind, data, flush=True)
                if kind in (
                    "paired",
                    "cli_started",
                    "session",
                    "tool_call",
                    "tool_result",
                    "stream_complete",
                    "failure",
                    "error",
                ):
                    event(kind, i, {**data, "phase": phase})
        check(
            proc.returncode == 0 and trace[-1]["kind"] == "stream_complete",
            "model_stream_failed",
        )
        tools = [e["tool"] for e in trace if e["kind"] == "tool_call"]
        expected = (
            ["paired_read_file", "paired_write_file"]
            if engine == "react"
            else ["claude_code", "Read", "Edit"]
        )
        check(all(tool in tools for tool in expected), "missing_live_tools")
        check(
            all(
                (workspace / f).is_file()
                for f in (
                    "shop/__init__.py",
                    "tests/test_delivery.py",
                    "pyproject.toml",
                )
            ),
            "deleted_file",
        )
        for path in workspace.rglob("*"):
            check(not path.is_symlink(), "unexpected_link")
            if path.is_file() and str(path.relative_to(workspace)) != TARGET:
                check(
                    not path.is_symlink()
                    and path.read_bytes()
                    == git(repo, "show", "HEAD:" + str(path.relative_to(workspace))),
                    "scope",
                )
        candidate = workspace / TARGET
        check(
            not candidate.is_symlink() and candidate.is_file(), "invalid_model_output"
        )
        diff = make_patch(
            repo, {TARGET: candidate.read_text(encoding="utf-8")}
        ).encode()
        check(0 < len(diff) < 8192, "missing_or_large_patch")
        write(home / (phase + ".patch"), diff)
        event(
            "proposed",
            len(trace) + 1,
            {"phase": phase, "digest": hashlib.sha256(diff).hexdigest()},
        )
        return diff


def context(root, mode, upstream):
    client = Hexagon.local()
    run = (root / "run").read_text().strip()
    return {
        "root": root,
        "repo": root / "shop",
        "upstream": upstream,
        "client": client,
        "run": run,
        "mode": mode,
    }


def start(root, mode, upstream, base):
    client = Hexagon.local()
    root.mkdir(mode=0o700)
    check_shop(base)
    branch = "review/" + mode
    repo = root / "shop"
    git(root, "clone", "--quiet", "--no-hardlinks", str(base), str(repo))
    git(repo, "checkout", "-qb", branch)
    handle = client.track("devpilot-" + mode, str(uuid4()), workspace="shop-" + mode)
    run = handle.id
    write(root / "run", run.encode())
    feed = handle.watch(root / "viewer.db")
    check(next(feed)["type"] == "run.started", "missing_start")
    feed.close()
    print(mode, "viewer disconnected", flush=True)
    execute_model(context(root, mode, upstream), "initial")


def replay(ctx, terminal=False):
    root, run, client = ctx["root"], ctx["run"], ctx["client"]
    expected = client.external_events(run)["events"]
    with SQLiteTimeline(root / "viewer.db") as store:
        old = len(list(store.read(run)))
        feed = client.follow_external_run(run, store)
        seen = list(feed) if terminal else [next(feed) for _ in expected]
        feed.close()
        check(seen == list(store.read(run)), "viewer_store_mismatch")
        check(
            seen == [{k: r[k] for k in ("id", "type", "data")} for r in expected],
            "timeline_mismatch",
        )
        check(
            [int(r["id"]) for r in seen] == list(range(1, len(expected) + 1)),
            "missing_id",
        )
        print(
            ctx["mode"],
            "viewer",
            old,
            "->",
            len(seen),
            "terminal",
            terminal,
            flush=True,
        )
        write(root / "timeline.json", json.dumps(seen, indent=2).encode())


def latest(ctx):
    return ctx["client"].runner_actions(ctx["run"])["actions"][-1]


def tick(ctx):
    device = ctx["root"] / "device"
    with ledger(device) as db:
        return Runner(db, device).tick()


def dispatch(ctx, slug):
    root, repo, mode = ctx["root"], ctx["repo"], ctx["mode"]
    client, run = ctx["client"], ctx["run"]
    check_shop(repo)
    identity(repo, configure=True)
    git(repo, "remote", "set-url", "origin", private_remote(slug))
    git(repo, "config", "--local", "credential.https://github.com.helper", "")
    git(
        repo,
        "config",
        "--add",
        "credential.https://github.com.helper",
        "!gh auth git-credential",
    )
    branch = "review/" + mode
    check(
        git(repo, "ls-remote", "--heads", "origin", "refs/heads/" + branch).split()[0]
        == git(repo, "rev-parse", "HEAD").strip(),
        "base_drift",
    )
    (root / "mail").mkdir(exist_ok=True)
    python = str(Path(sys.executable).resolve())
    check(
        subprocess.run(
            [python, "-I", "-c", "import pytest"], capture_output=True, check=False
        ).returncode
        == 0,
        "use_a_copied_python_venv_with_pytest",
    )
    handle = client.tracked(run)
    action = handle.review(
        repo=repo,
        state=root / "device",
        remote="origin",
        patch=(root / "initial.patch").read_text(),
        timeout=190,
        checks=[python, "-m", "pytest", "-q", "--junitxml", "{report}"],
        repair=[python, str(HERE / "request_repair.py"), str(root / "mail")],
    )
    write(root / "device_id", action["runner_id"].encode())
    check(tick(ctx) == "review", "no_review")
    replay(ctx)
    a = latest(ctx)
    check(
        a["review"]["diff"].encode() == (root / "initial.patch").read_bytes(),
        "preview_mismatch",
    )
    print(mode, "REVIEW", a["proposal"]["revision"], a["proposal"]["patch"], flush=True)


def approve(ctx, revision):
    client, run = ctx["client"], ctx["run"]
    a = latest(ctx)
    check(
        a["review"]["diff"].encode() == (ctx["root"] / "initial.patch").read_bytes(),
        "initial_patch_changed",
    )
    check(
        a["state"] == "review" and a["proposal"]["revision"] == revision, "wrong_review"
    )
    client.decide_action(
        run, a["action_id"], {"decision": "approve", "revision": revision}
    )
    check(tick(ctx) == "recorded", "not_recorded")
    result = latest(ctx)
    print(
        ctx["mode"],
        "check",
        result["state"],
        result["receipt"].get("tests"),
        flush=True,
    )
    return result


def deliver(ctx, step, revision):
    a = latest(ctx)
    check(revision == a["approval"], "revision_mismatch")
    return ctx["client"].deliver_action(
        ctx["run"], a["action_id"], operation=step, revision=revision
    )


def repair(ctx, revision):
    from concurrent.futures import ThreadPoolExecutor

    from hexagon import HexagonError

    root = ctx["root"]
    a = approve(ctx, revision)
    check(
        a["receipt"]["tests"] == {"total": 3, "failed": 1, "skipped": 0}, "expected_red"
    )
    deliver(ctx, "repair", revision)
    inbox = root / "mail/request"
    with ThreadPoolExecutor(1) as pool:
        task = pool.submit(tick, ctx)
        deadline = time.monotonic() + 15
        while not inbox.is_file() and not task.done() and time.monotonic() < deadline:
            time.sleep(0.1)
        check(inbox.is_file(), "repair_request_missing")
        try:
            request = json.loads(inbox.read_bytes())
            check(request["diff"] == a["review"]["diff"], "repair_input_drift")
            candidate = execute_model(ctx, "repair", request)
        except BaseException:
            write(root / "mail/response", b"")
            raise
        write(root / "mail/response", candidate)
        check(task.result() == "recorded", "no_repair_receipt")
    check(tick(ctx) == "review", "no_second_review")
    new = latest(ctx)
    check(new["review"]["diff"].encode() == candidate, "repair_diff_mismatch")
    try:
        ctx["client"].decide_action(
            ctx["run"], new["action_id"], {"decision": "approve", "revision": revision}
        )
    except HexagonError as e:
        check(e.code == "stale_approval", "approval_error")
    else:
        raise RuntimeError("approval_reused")
    print(ctx["mode"], "prior approval refused", flush=True)
    replay(ctx)
    print(
        ctx["mode"],
        "REVIEW",
        new["proposal"]["revision"],
        new["proposal"]["patch"],
        flush=True,
    )


def after_console(ctx, step):
    root = ctx["root"]
    mode = ctx["mode"]
    repo = ctx["repo"]
    client = ctx["client"]
    a = latest(ctx)
    check(a["operation"] == step and a["state"] == "queued", "missing_owner_decision")
    check(a["approval"] == a["proposal"]["revision"], "stale_revision")
    check(
        a["review"]["diff"].encode() == (root / "repair.patch").read_bytes(),
        "wrong_patch",
    )
    check(
        a["review"]["branch"] == "review/" + mode and a["review"]["remote"] == "origin",
        "wrong_destination",
    )
    if step == "push":
        # Inject a missing receipt only after a real successful GitHub push.
        device = root / "device"
        with ledger(device) as db:
            worker = Runner(db, device)
            original = worker.contact

            class Dropped(Exception):
                pass

            def disconnect(op, **fields):
                if op == "receipt" and fields["receipt"]["state"] == "succeeded":
                    raise Dropped()
                return original(op, **fields)

            worker.contact = disconnect
            try:
                worker.tick()
            except Dropped:
                pass
            else:
                raise RuntimeError("no_successful_push")
        check(latest(ctx)["state"] == "running", "no_receipt_gap")
        tip = git(repo, "ls-remote", "origin", "refs/heads/review/" + mode).split()[0]
        check(
            tip == git(repo, "rev-parse", "HEAD").strip(), "remote_confirmation_missing"
        )
        print(mode, "GitHub verified, receipt still missing", tip.decode(), flush=True)
    check(tick(ctx) == "recorded", "receipt_missing")
    latest_action = latest(ctx)
    receipt = latest_action["receipt"]
    check(receipt["state"] == "succeeded", "failed_" + step)
    if step == "check":
        check(receipt["tests"] == {"total": 3, "failed": 0, "skipped": 0}, "not_green")
    else:
        check(
            receipt["commit"] == git(repo, "rev-parse", "HEAD").decode().strip(),
            "commit_mismatch",
        )
        check(
            git(repo, "diff", "--binary", "HEAD^", "HEAD")
            == (root / "repair.patch").read_bytes(),
            "committed_wrong_diff",
        )
    check(not git(repo, "status", "--porcelain"), "checkout_modified")
    print(mode, step, receipt.get("tests", receipt.get("commit")), flush=True)
    if step == "push":
        check(tick(ctx) == "idle", "unexpected_work")
        check(client.external_run(ctx["run"])["state"] == "completed", "not_complete")
        actions = client.runner_actions(ctx["run"])["actions"]
        check(
            [x["operation"] for x in actions]
            == ["check", "repair", "check", "commit", "push"],
            "duplicate_action",
        )
        check(
            client.revoke_runner((root / "device_id").read_text())["status"]
            == "revoked",
            "not_revoked",
        )
        replay(ctx, True)
        replay(ctx, True)
    else:
        replay(ctx)
