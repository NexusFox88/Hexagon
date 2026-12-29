"""Opt-in, revision-bound Git delivery. Only device-local profiles select commands and remotes."""
import hashlib
import json
import re
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

from ._runner_process import execute
from ._runner_workspace import checkout, git, prepare

SECRET = re.compile(r"(?i)(?:bearer\s+\S+|hx[ri]?_[\w-]{20,}|(?:secret|token|password|api[_-]?key|authorization)\s*[:=]|-----BEGIN .*PRIVATE KEY|://[^/\s]+:[^/\s]+@)")
HASH = re.compile(r"[0-9a-f]{40}(?:[0-9a-f]{24})?")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def text_patch(patch, allow_binary=False):
    text = patch.decode("utf-8")
    if (len(patch) > 32768 or SECRET.search(text) or ("GIT binary patch" in text and not allow_binary) or
            re.search(r"[\x00-\x08\x0b-\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]", text)):
        raise ValueError("unsafe_review")
    return text


def feedback(output):
    return "\n".join("[redacted]" if SECRET.search(line) else line
                     for line in output.decode("utf-8", errors="replace").splitlines())[:8192]


def verified_tests(report):
    counts = {"total": 0, "failed": 0, "skipped": 0}
    if not report.is_file() or report.is_symlink() or report.stat().st_size > 4 * 1024 * 1024:
        return counts
    source = report.read_bytes()
    if b"<!DOCTYPE" in source.upper() or b"\x00" in source:
        return counts
    try:
        xml = ET.fromstring(source)
    except (ET.ParseError, LookupError, ValueError):
        return counts
    if xml.tag not in ("testsuites", "testsuite"):
        return counts
    for case in xml.iter("testcase"):
        counts["total"] += 1
        counts["failed"] += int(case.find("failure") is not None or case.find("error") is not None)
        counts["skipped"] += int(case.find("skipped") is not None or case.get("status") in ("skipped", "notrun"))
    # Reject truncated or contradictory aggregate reports even when the command exited zero.
    for suite in xml.iter():
        if suite.tag not in ("testsuite", "testsuites"):
            continue
        cases = list(suite.iter("testcase"))
        if any(attr in suite.attrib and suite.attrib[attr] != str(expected) for attr, expected in (
            ("tests", len(cases)), ("failures", sum(c.find("failure") is not None for c in cases)),
            ("errors", sum(c.find("error") is not None for c in cases)),
            ("skipped", sum(c.find("skipped") is not None for c in cases)),
        )):
            return {"total": 0, "failed": 0, "skipped": 0}
    return counts


def outcome(reason, **evidence):
    ok = reason == "exit"
    state = "succeeded" if ok else "cancelled" if reason == "cancel" else "failed"
    return {"state": state, "reason": reason, "exit_code": 0 if ok else None,
            "duration_ms": 0, "stopped": True, "output_sha256": sha(b""), **evidence}


class Delivery:
    def __init__(self, service, action):
        self.service = service
        self.a = action
        self.db = service.db
        self.root = Path(service.config["root"])
        self.spec = service.config["tasks"][action["task"]]
        self.options = self.spec["delivery"]
        self.branch = self.options["branch"]
        self.remote = self.options.get("remote")
        self.kind = action["operation"]
        self.parent = action["parent_action"]
        self.patch = None
        self.tree = None
        self.commit = None
        self.observation = ""
        self.deadline = action.get("deadline_epoch") or time.time() + 300
        self.saved = None
        if self.parent:
            row = self.db.execute(
                "SELECT d.contents,a.receipt FROM snapshots d JOIN actions a USING(run_id,action_id) "
                "WHERE d.run_id=? AND d.action_id=?", (action["run_id"], self.parent)
            ).fetchone()
            if not row or not row[1]:
                raise ValueError("missing_parent_receipt")
            self.saved = json.loads(row[0])
            self.previous = json.loads(row[1])
            if self.saved["profile"] != action["profile"]:
                raise ValueError("profile_changed")
            self.patch = self.saved["diff"].encode()
            self.tree = self.saved["tree"]
            self.commit = self.saved["commit"]
            if self.kind != "check" and self.saved["revision"] != action["approval"]:
                raise ValueError("approval_changed")
            expected = {"check": "repair", "repair": "check", "commit": "check",
                        "push": "commit", "undo": "commit"}[self.kind]
            required = "failed" if self.kind == "repair" else "succeeded"
            if self.saved["kind"] != expected or self.previous["state"] != required:
                raise ValueError("invalid_parent")

    def verify(self):
        a = self.a
        proposal, patch = prepare(self.service.config, a, self.patch if self.parent else None)
        if not proposal or git(self.root, "symbolic-ref", "--short", "HEAD").decode() != self.branch:
            raise ValueError("branch_changed")
        if self.saved:
            expected = self.commit if self.kind in ("push", "undo") else self.saved["base"]
            if proposal["base"] != expected:
                raise ValueError("base_changed")
        text = text_patch(patch, self.options.get("allow_binary", False))
        if SECRET.search(json.dumps(self.spec["argv"])):
            raise ValueError("unsafe_command")
        self.patch = patch
        self.base = self.saved["base"] if self.saved else proposal["base"]
        if self.kind == "check":
            return proposal, {"diff": text, "command": self.spec["argv"], "branch": self.branch,
                              "remote": self.remote, "can_repair": "repair_argv" in self.options}
        return None, None

    def snapshot(self):
        data = {"base": self.base, "diff": text_patch(self.patch, self.options.get("allow_binary", False)), "tree": self.tree,
                "profile": self.a["profile"], "kind": self.kind, "commit": self.commit,
                "revision": self.a["approval"], "feedback": self.observation}
        self.db.execute("INSERT INTO snapshots VALUES(?,?,?)",
                        (self.a["run_id"], self.a["action_id"], json.dumps(data)))

    def run(self, directory, proposal, heartbeat):
        try:
            if self.verify()[0] != proposal:
                return outcome("workspace_changed")
            if self.kind in ("commit", "push", "undo"):
                return self.publish(heartbeat)
            remaining = self.deadline - time.time()
            if remaining <= 0:
                return outcome("timeout")
            timeout = min(self.spec.get("timeout_s", 120), remaining)
            if self.kind == "repair":
                return self.repair(timeout, heartbeat)
            checkout(self.root, directory, proposal, self.patch)
            self.tree = git(directory, "write-tree").decode()
        except (ValueError, OSError, subprocess.SubprocessError):
            return outcome("workspace_changed")
        with tempfile.TemporaryDirectory(dir=self.service.directory) as scratch:
            report = Path(scratch) / "results.xml"
            argv = [arg.replace("{report}", str(report)) for arg in self.spec["argv"]]
            signal = heartbeat()
            if signal != "continue":
                return outcome(signal)
            timeout = min(timeout, self.deadline - time.time())
            if timeout <= 0:
                return outcome("timeout")
            result = execute(argv, directory, timeout, heartbeat, self.capture)
            counts = verified_tests(report)
            result["tests"] = counts
            if result["reason"] == "exit":
                if result["exit_code"] or counts["failed"]:
                    result.update(state="failed", reason="test_failed")
                elif not counts["total"] or counts["skipped"]:
                    result.update(state="failed", reason="no_tests")
                elif (git(directory, "write-tree").decode() != self.tree or git(directory, "diff", "--name-only")
                      or git(directory, "rev-parse", "HEAD").decode() != self.base):
                    result.update(state="failed", reason="workspace_changed")
            return result

    def capture(self, output):
        self.observation = feedback(output)

    def repair(self, timeout, heartbeat):
        with tempfile.TemporaryDirectory(dir=self.service.directory) as scratch:
            inputs = Path(scratch) / "feedback.json"
            output = Path(scratch) / "proposal.patch"
            inputs.write_text(json.dumps({"base": self.base, "diff": text_patch(self.patch, self.options.get("allow_binary", False)),
                              "output": self.saved["feedback"], "tests": self.previous["tests"],
                              "attempt": self.a["attempt"]}), encoding="utf-8")
            result = execute([*self.options["repair_argv"], str(inputs), str(output)], scratch, timeout, heartbeat)
            if result["state"] == "succeeded":
                if not output.is_file() or output.is_symlink() or output.stat().st_size > 32768:
                    return outcome("repair_failed")
                patch = output.read_bytes()
                text_patch(patch, self.options.get("allow_binary", False))
                if not patch or self.patch == patch:
                    return outcome("repair_failed")
                self.patch = patch
                result["patch"] = sha(patch)
            return result

    def publish(self, heartbeat):
        # Resolve all destination information locally and refuse stale or dirty workspaces.
        root = self.root
        if git(root, "status", "--porcelain", "--untracked-files=all"):
            return outcome("workspace_changed")
        if git(root, "diff", "--cached", "--name-only"):
            return outcome("workspace_changed")
        if self.kind != "commit" and self.remote:
            tip = git(root, "ls-remote", "--refs", self.remote, "refs/heads/" + self.branch).split()
            if (not tip and self.kind == "push") or (tip and tip[0].decode() != self.base):
                return outcome("remote_changed")
        signal = heartbeat()
        if signal != "continue":
            return outcome(signal)
        self.verify()
        if self.kind == "push":
            if not self.remote or not self.commit:
                return outcome("policy")
            # If the remote outcome is ambiguous the caller must reconcile.
            try:
                git(root, "push", "--porcelain", "--no-follow-tags", self.remote,
                    self.commit + ":refs/heads/" + self.branch)
            except (ValueError, OSError, subprocess.SubprocessError) as error:
                raise RuntimeError("remote_outcome_unknown") from error
            return outcome("exit", commit=self.commit)
        if self.kind == "commit":
            if self.previous["tests"]["failed"] or self.previous["tests"]["skipped"] or not self.previous["tests"]["total"]:
                return outcome("policy")
            tree, parent = self.tree, self.base
            if not tree or tree == git(root, "rev-parse", parent + "^{tree}").decode():
                return outcome("workspace_changed")
            subject = "Apply reviewed change"
        else:
            if self.kind != "undo" or not self.commit:
                return outcome("policy")
            tree = git(root, "rev-parse", self.base + "^{tree}").decode()
            parent = self.commit
            subject = "Revert reviewed change"
        oid = git(root, "commit-tree", tree, "-p", parent, "-m", subject + " (" + self.a["run_id"] + ")").decode()
        if not HASH.fullmatch(oid) or git(root, "rev-parse", "HEAD").decode() != parent:
            return outcome("workspace_changed")
        try:
            git(root, "merge", "--ff-only", "--no-overwrite-ignore", "--no-edit", oid)
            if git(root, "rev-parse", "HEAD").decode() != oid:
                raise RuntimeError("merge_not_confirmed")
        except (ValueError, OSError, subprocess.SubprocessError) as error:
            raise RuntimeError("merge_outcome_unknown") from error
        self.commit = oid
        return outcome("exit", commit=oid)
