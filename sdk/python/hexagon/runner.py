"""Paired outbound runner. Run with python -m hexagon.runner --help."""
import argparse
import hashlib
from http.client import HTTPException
import subprocess
from contextlib import contextmanager
from getpass import getpass
import json
import os
from pathlib import Path
import sqlite3
import sys
import time
from urllib.parse import urlsplit

from . import Hexagon, HexagonError
from ._runner_delivery import Delivery
from ._runner_process import execute
from ._runner_workspace import checkout, cleanup, digest, prepare, profile


def endpoint(url):
    p = urlsplit(url)
    local = p.hostname in ("127.0.0.1", "localhost", "::1")
    if (not p.hostname or p.username or p.password or p.path not in ("", "/") or p.query or p.fragment
            or not (p.scheme == "https" or (local and p.scheme == "http"))):
        raise ValueError("https_or_loopback_required")
    return url.rstrip("/")


def private_directory(directory):
    directory = Path(directory)
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if directory.is_symlink() or not directory.is_dir():
        raise ValueError("private_runner_directory_required")
    if os.name != "nt" and (directory.stat().st_uid != os.getuid() or directory.stat().st_mode & 0o077):
        raise ValueError("private_runner_directory_required")
    return directory.resolve()


@contextmanager
def ledger(directory):
    # A device identity has a single local consumer, including during reconciliation.
    directory = private_directory(directory)
    with (directory / "device.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        db = sqlite3.connect(directory / "runner.sqlite")
        try:
            db.executescript("""
                PRAGMA synchronous=FULL;
                CREATE TABLE IF NOT EXISTS identity (
                  singleton INTEGER PRIMARY KEY CHECK(singleton=1), device TEXT, url TEXT, token TEXT, config TEXT);
                CREATE TABLE IF NOT EXISTS snapshots (
                  run_id TEXT, action_id TEXT, contents TEXT NOT NULL, PRIMARY KEY(run_id,action_id));
                CREATE TABLE IF NOT EXISTS intents (
                  run_id TEXT, action_id TEXT, lease TEXT, task TEXT, profile TEXT, revision TEXT,
                  started_at INTEGER NOT NULL, PRIMARY KEY(run_id,action_id));
                CREATE TABLE IF NOT EXISTS actions (
                  run_id TEXT, action_id TEXT, binding TEXT NOT NULL, receipt TEXT, checkout TEXT,
                  PRIMARY KEY(run_id,action_id));
            """)
            yield db
        finally:
            db.close()


def pair(directory, base, code, config, consent):
    if not consent or consent != config["workspace_ref"]:
        raise ValueError("workspace_consent_required")
    base = endpoint(base)
    tasks = profile(config)
    directory = private_directory(directory)
    root = Path(config["root"])
    if directory == root or root in directory.parents or directory in root.parents:
        raise ValueError("runner_state_must_be_separate")
    with ledger(directory) as db:
        if db.execute("SELECT 1 FROM identity").fetchone():
            raise ValueError("already_paired")
        client = Hexagon(base, code, timeout=10)
        response = client.request("POST", "/runner/pair", {
            "protocol": 1, "workspace_ref": consent, "tasks": tasks,
            "platform": {"win32": "windows", "darwin": "darwin", "linux": "linux"}[sys.platform],
        })
        with db:
            db.execute("INSERT INTO identity VALUES (1,?,?,?,?)",
                       (response["id"], base, response["token"], json.dumps(config)))
    return response["id"]


class Runner:
    def __init__(self, db, directory):
        self.db, self.directory = db, Path(directory).resolve()
        row = db.execute("SELECT device,url,token,config FROM identity").fetchone()
        if not row:
            raise ValueError("pair_first")
        self.device, url, token, config = row
        self.config = json.loads(config)
        self.client = Hexagon(endpoint(url), token, timeout=2)

    def contact(self, op, **fields):
        return self.client.request("POST", "/runner/contact", {"op": op, **fields})

    def tick(self):
        offer = self.contact("poll")
        if offer["op"] in ("idle", "blocked"):
            return offer["op"]
        a = offer["action"]
        if a["runner_id"] != self.device:
            raise ValueError("wrong_runner")
        held = {k: a[k] for k in ("run_id", "action_id", "lease_id")}
        key = (a["run_id"], a["action_id"])
        binding = digest([self.device, held, a["task"], a["profile"], a["approval"]])
        row = self.db.execute("SELECT binding,receipt,checkout FROM actions WHERE run_id=? AND action_id=?", key).fetchone()
        if offer["op"] == "reconcile":
            if not row or row[0] != binding or row[1] is None:
                return self.contact("uncertain", **held)["op"]
            return self.contact("receipt", receipt=json.loads(row[1]), **held)["op"]
        if offer["op"] != "offer" or row:
            raise ValueError("local_action_conflict")
        delivery = None
        review = {}
        try:
            if a.get("delivery"):
                delivery = Delivery(self, a)
                proposal, preview = delivery.verify()
                if preview:
                    review["review"] = preview
            else:
                proposal, patch = prepare(self.config, a)
        except (ValueError, OSError, KeyError, subprocess.SubprocessError):
            return self.contact("decline", **held)["op"]
        reply = self.contact("begin", proposal=proposal, **review, **held)
        if reply["op"] != "execute":
            return reply["op"]
        if proposal and a["approval"] != proposal["revision"]:
            return self.contact("uncertain", **held)["op"]

        root = Path(self.config["root"])
        spec = self.config["tasks"][a["task"]]
        checkout_dir = self.directory / ("work-" + binding[:24]) if proposal else None
        # The durable intent precedes every process start. A crash after this
        # point must never be interpreted as permission for a second attempt.
        with self.db:
            self.db.execute("INSERT INTO intents VALUES(?,?,?,?,?,?,?)",
                            (*key, a["lease_id"], a["task"], a["profile"], a["approval"], int(time.time())))
            self.db.execute("INSERT INTO actions VALUES(?,?,?,NULL,?)",
                            (*key, binding, str(checkout_dir) if checkout_dir else None))
        def heartbeat():
            try:
                return self.contact("heartbeat", **held)["op"]
            except (OSError, HexagonError, HTTPException):
                return "disconnected"

        if delivery:
            result = delivery.run(checkout_dir, proposal, heartbeat)
        else:
            try:
                if checkout_dir:
                    checkout(root, checkout_dir, proposal, patch)
                if prepare(self.config, a)[0] != proposal:
                    raise ValueError("revision_changed_before_start")
                permission = heartbeat()
            except (ValueError, OSError, subprocess.SubprocessError):
                permission = "policy"
            if permission == "continue":
                # Execution exceptions leave an open intent. Only confirmed process
                # termination may produce a receipt.
                result = execute(spec["argv"], checkout_dir or root, spec.get("timeout_s", 120), heartbeat)
            else:
                result = {"state": "cancelled" if permission == "cancel" else "failed",
                          "reason": permission, "exit_code": None, "stopped": True,
                          "duration_ms": 0, "output_sha256": hashlib.sha256(b"").hexdigest()}
        with self.db:
            if delivery:
                delivery.snapshot()
            self.db.execute("UPDATE actions SET receipt=? WHERE run_id=? AND action_id=?",
                            (json.dumps(result), *key))
        self.cleanup()
        return self.contact("receipt", receipt=result, **held)["op"]

    def cleanup(self):
        rows = self.db.execute("SELECT run_id,action_id,binding,checkout FROM actions "
                               "WHERE checkout IS NOT NULL AND receipt IS NOT NULL").fetchall()
        for run, action, binding, location in rows:
            path = self.directory / ("work-" + binding[:24])
            if str(path) != location:
                raise ValueError("invalid_checkout")
            cleanup(Path(self.config["root"]), path)
            with self.db:
                self.db.execute("UPDATE actions SET checkout=NULL WHERE run_id=? AND action_id=?", (run, action))


def main():
    parser = argparse.ArgumentParser(description="Connect a trusted task profile to an external run.")
    parser.add_argument("--state", required=True, type=Path)
    commands = parser.add_subparsers(dest="command", required=True)
    pairing = commands.add_parser("pair")
    pairing.add_argument("--server", required=True)
    pairing.add_argument("--config", required=True, type=Path)
    pairing.add_argument("--allow-workspace", required=True)
    commands.add_parser("inspect")
    commands.add_parser("once")
    commands.add_parser("serve")
    args = parser.parse_args()
    if args.command == "pair":
        config = json.loads(args.config.read_text(encoding="utf-8"))
        code = getpass("Single-use pairing code: ") if sys.stdin.isatty() else sys.stdin.readline().strip()
        print(pair(args.state, args.server, code, config, args.allow_workspace))
        return
    with ledger(args.state) as db:
        service = Runner(db, args.state)
        if args.command == "inspect":
            for run, action, task, revision, started, result in db.execute(
                "SELECT run_id,action_id,task,revision,started_at,receipt FROM intents "
                "JOIN actions USING(run_id,action_id) ORDER BY started_at"
            ):
                print(json.dumps({"run_id": run, "action_id": action, "task": task, "revision": revision,
                                  "started_at": started, "receipt": json.loads(result) if result else None}))
            return
        delay = 1
        while True:
            try:
                service.cleanup()
                status = service.tick()
                if args.command == "once":
                    print(status)
                    return
                delay = 1
            except (OSError, HTTPException, HexagonError) as error:
                if args.command == "once" or (isinstance(error, HexagonError)
                   and error.status < 500 and error.status not in (409, 429)):
                    raise
                delay = min(8, delay * 2)
            time.sleep(delay)


if __name__ == "__main__":
    try:
        main()
    except (HexagonError, OSError, ValueError, RuntimeError, HTTPException, sqlite3.Error, subprocess.SubprocessError) as error:
        sys.exit("Runner stopped: " + (error.code if isinstance(error, HexagonError) else type(error).__name__))
