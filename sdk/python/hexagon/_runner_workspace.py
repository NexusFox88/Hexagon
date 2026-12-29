"""Operator-defined workspace and exact task profiles. Remote requests carry labels only."""
import hashlib
import json
import os
import re
from pathlib import Path
import stat
import subprocess


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def checked(path, directory=False):
    if not isinstance(path, str) or not Path(path).is_absolute():
        raise ValueError("absolute_local_path_required")
    p = Path(path)
    if ".." in p.parts or (os.name == "nt" and p.drive.startswith("\\")):
        raise ValueError("invalid_local_path")
    for item in (p, *p.parents):
        meta = item.lstat()
        if stat.S_ISLNK(meta.st_mode) or getattr(meta, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise ValueError("workspace_link_forbidden")
    if p.resolve() != p or (not p.is_dir() if directory else not p.is_file()):
        raise ValueError("invalid_local_path")
    return p


def profile(config):
    if set(config) != {"workspace_ref", "root", "tasks"}:
        raise ValueError("invalid_workspace")
    root = checked(config["root"], True)
    if root.parent == root:
        raise ValueError("filesystem_root_forbidden")
    info = root.stat()
    tasks = []
    for key, spec in config["tasks"].items():
        if set(spec) - {"argv", "timeout_s", "patch_file", "delivery"}:
            raise ValueError("unknown_task_option")
        argv = spec["argv"]
        if not isinstance(argv, list) or not argv or not all(isinstance(s, str) and "\0" not in s for s in argv):
            raise ValueError("invalid_argv")
        exe = checked(argv[0])
        if os.name == "nt" and exe.suffix.lower() != ".exe":
            raise ValueError("native_executable_required")
        timeout = spec.get("timeout_s", 120)
        if type(timeout) is not int or not 1 <= timeout <= 3600:
            raise ValueError("invalid_timeout")
        mode = "git" if "patch_file" in spec else "fixed"
        if mode == "git":
            patch = checked(spec["patch_file"])
            if root in patch.parents:
                raise ValueError("keep_patch_outside_workspace")
        binding = [config["workspace_ref"], str(root), info.st_dev, info.st_ino,
                   key, spec, exe.stat().st_ino, exe.stat().st_mtime_ns]
        if "delivery" in spec:
            opts = spec["delivery"]
            if mode != "git" or set(opts) - {"branch", "remote", "repair_argv", "allow_binary"}:
                raise ValueError("invalid_delivery")
            if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._/-]{0,95}", opts.get("branch", "")):
                raise ValueError("invalid_branch")
            if type(opts.get("allow_binary", False)) is not bool:
                raise ValueError("invalid_binary_policy")
            git(root, "check-ref-format", "--branch", opts["branch"])
            if not any("{report}" in arg for arg in argv):
                raise ValueError("junit_report_required")
            if "remote" in opts:
                if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}", opts["remote"]):
                    raise ValueError("invalid_remote")
                targets = git(root, "remote", "get-url", "--push", "--all", opts["remote"])
                if not targets or b"\n" in targets or git(root, "remote", "get-url", opts["remote"]) != targets:
                    raise ValueError("single_remote_required")
                binding.append(hashlib.sha256(targets).hexdigest())
            if "repair_argv" in opts:
                repair = opts["repair_argv"]
                if not isinstance(repair, list) or not repair or not all(isinstance(v, str) for v in repair):
                    raise ValueError("invalid_repair")
                binary = checked(repair[0])
                if os.name == "nt" and binary.suffix.lower() != ".exe":
                    raise ValueError("native_executable_required")
                binding.append([binary.stat().st_ino, binary.stat().st_mtime_ns])
        tasks.append({"id": key, "profile": digest(binding), "mode": mode, "delivery": "delivery" in spec})
    return tasks


def git(root, *args, stdin=None, raw=False):
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_TERMINAL_PROMPT="0", GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull)
    result = subprocess.run(["git", "-c", "core.hooksPath=" + os.devnull,
                             "-c", "core.fsmonitor=false", "-c", "core.autocrlf=false", *args],
                            input=stdin, env=env, cwd=root, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, timeout=30)
    if result.returncode:
        raise ValueError("workspace_git_operation_failed")
    return result.stdout if raw else result.stdout.strip()


def prepare(config, action, saved_patch=None):
    selected = next((t for t in profile(config) if t["id"] == action["task"]), None)
    if not selected or selected["profile"] != action["profile"] or selected["mode"] != action["mode"]:
        raise ValueError("local_task_grant_changed")
    spec = config["tasks"][action["task"]]
    root = checked(config["root"], True)
    if action["mode"] == "fixed":
        return None, b""
    if Path(os.fsdecode(git(root, "rev-parse", "--show-toplevel"))).resolve() != root:
        raise ValueError("repository_root_required")
    base = git(root, "rev-parse", "--verify", "HEAD^{commit}").decode("ascii")
    if saved_patch is None:
        with checked(spec["patch_file"]).open("rb") as source:
            patch = source.read(4 * 1024 * 1024 + 1)
    else:
        patch = saved_patch
    if len(patch) > 4 * 1024 * 1024:
        raise ValueError("patch_too_large")
    patch_id = hashlib.sha256(patch).hexdigest()
    revision = digest([action["runner_id"], action["run_id"], action["action_id"],
                       action["profile"], base, patch_id])
    return {"base": base, "patch": patch_id, "revision": revision}, patch


def checkout(root, path, proposal, patch):
    # Test commands only run in an owned detached checkout.
    if path.exists() or path.is_symlink():
        raise ValueError("checkout_already_exists")
    git(root, "worktree", "add", "--detach", str(path), proposal["base"])
    if patch:
        git(path, "apply", "--index", "--whitespace=nowarn", "-", stdin=patch)


def cleanup(root, path):
    if not path.exists() and not path.is_symlink():
        return
    checked(str(path), True)
    original = git(root, "rev-parse", "--path-format=absolute", "--git-common-dir")
    linked = git(path, "rev-parse", "--path-format=absolute", "--git-common-dir")
    if original != linked or path == root:
        raise ValueError("workspace_ownership_changed")
    git(root, "worktree", "remove", "--force", str(path))
