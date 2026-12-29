"""Trusted local helpers for creating reviews and publishing an approved push."""

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote, urlencode

from ._runner_delivery import text_patch
from ._runner_workspace import git
from .runner import Runner, ledger, pair, private_directory


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def make_patch(repo, files):
    """Form a review from explicit tracked UTF-8 replacements without editing the real tree."""
    repo = Path(repo).resolve(strict=True)
    require(files and isinstance(files, dict), "files_required")
    base = git(repo, "rev-parse", "HEAD")
    require(not git(repo, "status", "--porcelain"), "dirty_repository")
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp).resolve() / "copy"
        git(repo, "clone", "--no-hardlinks", "--quiet", "--", str(repo), str(target))
        require(git(target, "rev-parse", "HEAD") == base, "changed_head")
        for name, content in files.items():
            require(
                isinstance(name, str)
                and isinstance(content, str)
                and name
                and not name.startswith(("/", ":"))
                and not any(
                    part.lower() in ("", ".", "..", ".git") for part in name.split("/")
                )
                and not any(c in name for c in "\\:\r\n\0"),
                "invalid_file",
            )
            path = target / name
            require(
                path.resolve() == path
                and path.is_file()
                and git(
                    target,
                    "--literal-pathspecs",
                    "ls-files",
                    "--error-unmatch",
                    "--",
                    name,
                ),
                "tracked_file_required",
            )
            path.write_bytes(content.encode("utf-8"))
        raw = git(
            target,
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "--binary",
            "HEAD",
            raw=True,
        )
        require(raw and git(repo, "rev-parse", "HEAD") == base, "empty_or_moved_patch")
        return text_patch(raw)


def provision(
    server,
    code,
    workspace,
    *,
    repo,
    state,
    checks,
    files=None,
    patch=None,
    remote=None,
    repair=None,
    timeout=180,
):
    """Pair one private runner for the local task. No command is supplied by the remote client."""
    repo = Path(repo).resolve(strict=True)
    require(not Path(state).is_symlink(), "unsafe_state")
    state = Path(state).resolve()
    require(
        repo != state and repo not in state.parents and state not in repo.parents,
        "separate_state_required",
    )
    require(
        bool(workspace) and (files is None) != (patch is None), "provide_files_or_patch"
    )
    require(not git(repo, "status", "--porcelain"), "dirty_repository")
    diff = make_patch(repo, files) if files is not None else text_patch(patch.encode())
    require(diff and "{report}" in " ".join(checks), "review_and_report_required")
    branch = git(repo, "symbolic-ref", "--short", "HEAD").decode()
    delivery = {"branch": branch}
    if remote:
        delivery["remote"] = remote
    if repair:
        delivery["repair_argv"] = repair
    state = private_directory(state)
    path = state / "proposal.patch"
    with path.open("xb") as out:
        out.write(diff.encode())
    spec = {
        "argv": checks,
        "timeout_s": timeout,
        "patch_file": str(path),
        "delivery": delivery,
    }
    return pair(
        state,
        server,
        code,
        {"root": str(repo), "workspace_ref": workspace, "tasks": {"review": spec}},
        workspace,
    )


def repair_with(handler):
    """Entrypoint for the registered local repair program. Return a full replacement patch."""
    source, target = map(Path, sys.argv[-2:])
    feedback = json.loads(source.read_bytes())
    patch = handler(feedback)
    data = patch.encode("utf-8") if isinstance(patch, str) else patch
    require(data and text_patch(data) != feedback["diff"], "replacement_required")
    with target.open("xb") as out:
        out.write(data)


def tick(state):
    with ledger(state) as db:
        return Runner(db, state).tick()


def propose(run, **options):
    require(run.workspace, "workspace_required")
    invite = run.client.invite_runner(run.workspace)
    device = provision(run.client.base_url, invite["code"], run.workspace, **options)
    return run.propose_changes(device)


def _github(route, body=None):
    args = ["gh", "api", "--hostname", "github.com", route]
    if body is not None:
        args.extend(["--method", "POST", "--input", "-"])
    result = subprocess.run(
        args,
        input=None if body is None else json.dumps(body).encode(),
        capture_output=True,
        timeout=40,
        check=False,
    )
    require(not result.returncode, "github_request_failed")
    return json.loads(result.stdout)


def _draft(
    state,
    server,
    run,
    action,
    *,
    repository,
    base,
    title,
    revision,
    body="",
    api=_github,
):
    require(
        re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+", repository)
        and repository.split("/")[1] not in (".", ".."),
        "invalid_repository",
    )
    require(
        isinstance(title, str)
        and 0 < len(title.strip()) <= 240
        and isinstance(body, str)
        and len(body) <= 32000,
        "invalid_pr_text",
    )
    require(
        action["run_id"] == run
        and action["operation"] == "push"
        and action["state"] == "succeeded"
        and revision == action["approval"] == action["proposal"]["revision"],
        "approved_push_required",
    )
    with ledger(state) as db:
        runner = Runner(db, state)
        device, url = db.execute("SELECT device,url FROM identity").fetchone()
        require(
            device == action["runner_id"] and url.rstrip("/") == server.rstrip("/"),
            "wrong_device",
        )
        row = db.execute(
            "SELECT receipt FROM actions WHERE run_id=? AND action_id=?",
            (run, action["action_id"]),
        ).fetchone()
        require(row and row[0], "local_receipt_required")
        receipt = json.loads(row[0])
        commit = receipt.get("commit")
        require(
            receipt["state"] == "succeeded"
            and commit
            and commit == action["receipt"]["commit"],
            "wrong_receipt",
        )
        snap = db.execute(
            "SELECT contents FROM snapshots WHERE run_id=? AND action_id=?",
            (run, action["action_id"]),
        ).fetchone()
        require(snap, "local_snapshot_required")
        local = json.loads(snap[0])
        require(
            local["kind"] == "push"
            and local["revision"] == revision
            and local["base"] == action["proposal"]["base"]
            and local["commit"] == commit
            and local["profile"] == action["profile"],
            "wrong_snapshot",
        )
        repo = Path(runner.config["root"])
        spec = runner.config["tasks"][action["task"]]["delivery"]
        head, remote = spec["branch"], spec.get("remote")
        require(
            remote
            and head == action["review"]["branch"]
            and base != head
            and not base.startswith("-"),
            "invalid_branches",
        )
        git(repo, "check-ref-format", "refs/heads/" + base)
        target = git(repo, "remote", "get-url", "--push", "--all", remote).decode()
        require(
            target.removesuffix(".git")
            in ("https://github.com/" + repository, "git@github.com:" + repository),
            "wrong_remote",
        )
        require(
            git(repo, "rev-parse", "HEAD").decode() == commit
            and git(repo, "symbolic-ref", "--short", "HEAD").decode() == head,
            "changed_checkout",
        )
        path = "repos/" + repository
        ref = api(path + "/git/ref/heads/" + quote(head))
        require(ref["object"]["sha"] == commit, "changed_head")
        require(
            api(path + "/git/ref/heads/" + quote(base))["object"]["sha"]
            == action["proposal"]["base"],
            "changed_base",
        )
        query = urlencode(
            {
                "state": "all",
                "head": repository.split("/")[0] + ":" + head,
                "base": base,
                "per_page": 100,
            }
        )

        def verified(pr):
            require(
                pr["head"]["sha"] == commit
                and pr["head"]["ref"] == head
                and pr["base"]["ref"] == base
                and pr["base"]["repo"]["full_name"] == repository
                and pr["head"]["repo"]["full_name"] == repository
                and pr["base"]["sha"] == action["proposal"]["base"],
                "pr_drift",
            )
            return {
                "number": pr["number"],
                "url": pr["html_url"],
                "state": pr["state"],
                "draft": pr["draft"],
                "commit": commit,
            }

        def lookup():
            matches = [
                p for p in api(path + "/pulls?" + query) if p["head"]["sha"] == commit
            ]
            require(len(matches) <= 1, "ambiguous_pull_request")
            return verified(matches[0]) if matches else None

        found = lookup()
        if found:
            return found
        # Commit intent first. Reopening an unresolved operation performs reads only.
        with db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS draft_requests(run TEXT PRIMARY KEY,commit_id TEXT NOT NULL)"
            )
            inserted = db.execute(
                "INSERT OR IGNORE INTO draft_requests VALUES (?,?)", (run, commit)
            )
            require(inserted.rowcount == 1, "pr_requires_reconciliation")
        try:
            return verified(
                api(
                    path + "/pulls",
                    {
                        "head": head,
                        "base": base,
                        "title": title,
                        "body": body,
                        "draft": True,
                    },
                )
            )
        except (OSError, ValueError, KeyError, subprocess.SubprocessError) as exc:
            match = lookup()
            if match:
                return match
            raise RuntimeError("pr_requires_reconciliation") from exc


def open_pull_request(client, run, *, state, **options):
    require(client.external_run(run)["state"] == "completed", "completed_run_required")
    actions = client.runner_actions(run)["actions"]
    require(actions, "approved_push_required")
    return _draft(state, client.base_url, run, actions[-1], **options)


if __name__ == "__main__":
    # Node uses this same installed device implementation. No secrets in argv.
    args = json.load(sys.stdin)
    operation = args.pop("operation")
    if operation == "provision":
        result = provision(**args)
    elif operation == "tick":
        result = tick(**args)
    elif operation == "draft":
        result = _draft(**args)
    else:
        raise ValueError("unknown_operation")
    print(json.dumps(result))
