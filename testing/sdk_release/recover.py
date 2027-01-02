"""Run from an installed SDK venv. Faults target only processes created here."""

import base64
import contextlib
import http.client
import json
import os
import secrets
import socket
import sqlite3
import select
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from hexagon import Hexagon, HexagonError

# -I keeps the installed SDK ahead of the isolated consumer's test helpers.
sys.path.append(str(Path(__file__).resolve().parent))
import t07


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@contextlib.contextmanager
def database(root):
    db = root / "postgres"
    subprocess.run(
        [
            "initdb",
            "-U",
            "postgres",
            "-D",
            db,
            "-A",
            "trust",
            "--locale=C",
            "-E",
            "UTF8",
        ],
        stdout=subprocess.DEVNULL,
        check=True,
    )
    # A private Unix socket in an owner-only temporary directory, no TCP listener.
    pg = ["pg_ctl", "-D", db, "-w"]
    log = root / "pg.log"

    def start():
        subprocess.run(
            [*pg, "-l", log, "-o", f"-c listen_addresses='' -k {root}", "start"],
            stdout=subprocess.DEVNULL,
            check=True,
        )

    def stop(mode):
        subprocess.run([*pg, "-m", mode, "stop"], stdout=subprocess.DEVNULL, check=True)

    def restart():
        stop("immediate")
        start()

    start()
    try:
        yield f"postgresql://postgres@localhost/postgres?host={root}", restart
    finally:
        if (db / "postmaster.pid").exists():
            stop("fast")


@contextlib.contextmanager
def lose_receipt(base):
    class Proxy(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            assert self.path.endswith("/events")
            with contextlib.closing(
                http.client.HTTPConnection(base.split("//")[1], timeout=8)
            ) as conn:
                conn.request(
                    "POST",
                    self.path,
                    self.rfile.read(int(self.headers["Content-Length"])),
                    {
                        "Authorization": self.headers["Authorization"],
                        "Content-Type": "application/json",
                    },
                )
                response = conn.getresponse()
                response.read()
                self.server.receipts.append(response.status)
            self.close_connection = True

    with HTTPServer(("127.0.0.1", 0), Proxy) as proxy:
        proxy.receipts = []
        thread = threading.Thread(target=proxy.handle_request, daemon=True)
        thread.start()
        yield f"http://127.0.0.1:{proxy.server_port}"
        thread.join(timeout=10)
        assert len(proxy.receipts) == 1 and 200 <= proxy.receipts[0] < 300


def effect_contract(api, node):
    job = api.track("approval", str(uuid.uuid4()))
    rows = []

    def never(*args):
        raise AssertionError("unexpected authorization or write")

    def write(grant):
        rows.append(dict(grant, stop_id=str(uuid.uuid4()), receipt_id=str(uuid.uuid4()),
                         outcome="applied", reply="private-order"))
        raise TimeoutError("lost response")

    def call(**overrides):
        args = dict(intent="v1", authorize=never, execute=never, lookup=lambda _: rows[0])
        return job.effect("order", **{**args, **overrides})

    for invalid in (dict(max_reads=0), dict(delay_ms=-1), dict(intent={}), dict(lookup=None)):
        try:
            call(**invalid)
        except (ValueError, TypeError):
            pass
        else:
            raise AssertionError("invalid options accepted")
    assert call(authorize=lambda: False) == {"outcome": "blocked", "reads": 0}
    assert job.operation("order").read() is None
    try:
        call(authorize=lambda: True, execute=write)
    except TimeoutError:
        pass
    else:
        raise AssertionError("lost write was silently consumed")
    assert call(lookup=lambda _: None, max_reads=3, delay_ms=0)["outcome"] == "unknown"
    assert job.operation("order").read()["state"] == "active"
    other = node("effect", job=job, receipt=rows[0])
    assert call()["reply"] == call()["reply"] == "private-order"
    assert len(rows) == 1
    try:
        call(intent="changed")
    except ValueError as exc:
        assert str(exc) == "operation_intent_conflict"
    else:
        raise AssertionError("mismatched payment")
    assert job.effect_metrics.snapshot() == dict(
        execution_attempts=1, confirmed_effects=1, blocked_attempts=1,
        recovered_receipts=2, unknown_outcomes=2, reconciliation_reads=5, unauthorized_attempts=0)
    assert job.effect("other", intent="v2", authorize=never, execute=never,
                      lookup=lambda _: other)["reply"] == "private-second"
    reviewed = job.operation("review")
    waiting = reviewed.request("v3")
    approved = reviewed.decide(waiting, True)
    for state in ("approved", "denied"):
        assert job.effect("review", intent="v3", authorize=never, execute=never,
                          lookup=never)["outcome"] == "blocked"
        assert reviewed.read()["state"] == state
        if state == "approved":
            reviewed.decide(approved, False)
    job.finish()
    history = list(job.replay())
    assert "private-" not in json.dumps(history)
    assert sum(e["type"] == "operation.applied" for e in history) == 2
    print("PASS permission, timeout, bounded lookups, immutable approval and cross-SDK effect replies")


def recovery_contract(api, node, first, root, restart, restart_db):
    """Force a real uncommitted write and lose the tool result after commit."""
    job = api.track("receipts", str(uuid.uuid4()))
    operation = job.operation("write")
    intent = "invoice_v1"
    grant = operation.claim(intent) if first == "python" else node("claim", job=job)
    binding = {k: grant[k] for k in ("run_id", "operation_id", "generation", "intent_ref")}
    ledger = root / (job.id + ".sqlite")
    with sqlite3.connect(ledger) as db:
        db.execute("CREATE TABLE writes(receipt TEXT)")
    payload = dict(binding, outcome="applied", receipt_id=str(uuid.uuid4()),
                   reply={"status": "ok", "ticket": "private-ticket", "amount": 2500})
    # The test owns the only writer. No constraint can hide a second insertion.
    worker = """
import sqlite3, os, sys
db = sqlite3.connect(sys.argv[1])
db.execute("INSERT INTO writes VALUES (?)", (input(),))
print("in-flight", flush=True)
if input() == "commit":
    db.commit()
    os._exit(71)
"""
    with subprocess.Popen([sys.executable, "-c", worker, ledger], text=True,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as child:
        try:
            child.stdin.write(json.dumps(payload) + "\n")
            child.stdin.flush()
            if not select.select([child.stdout], [], [], 10)[0]:
                raise TimeoutError("writer did not start")
            assert child.stdout.readline().strip() == "in-flight"

            def lookup(snapshot):
                with sqlite3.connect(ledger) as db:
                    rows = db.execute("SELECT receipt FROM writes").fetchall()
                if not rows:
                    return None
                assert len(rows) == 1 and child.returncode == 71
                return dict(json.loads(rows[0][0]), stop_id=stop_id)

            assert operation.recover(intent, lookup) == {"outcome": "unknown", "reads": 1}
            node("pending", job=job)
            assert child.poll() is None and operation.read()["state"] == "active"
            child.communicate("commit\n", timeout=10)
            assert child.returncode == 71
        finally:
            if child.poll() is None:
                child.kill()
    stop_id = str(uuid.uuid4())
    restart_db()
    restart()
    row = lookup(grant)
    for bad in (dict(row, intent_ref="other"), dict(row, run_id=str(uuid.uuid4())),
                dict(row, generation=str(uuid.uuid4())), dict(row, operation_id="other"),
                {k: v for k, v in row.items() if k != "reply"}):
        try:
            operation.recover(intent, lambda _: bad)
        except ValueError as exc:
            assert str(exc) == "operation_receipt_mismatch"
        else:
            raise AssertionError("unbound reply")
    assert operation.read()["state"] == "active"

    def python():
        return job.effect("write", intent=intent, authorize=lambda: False,
                          execute=lambda _: 1 / 0, lookup=lookup)

    def typescript():
        return node("recover", job=job, receipt=row)

    settle, replay = (typescript, python) if first == "python" else (python, typescript)
    result = settle()
    restart()
    assert result == replay() == {"outcome": "applied", "reads": 1,
                                  "receipt_id": row["receipt_id"], "reply": row["reply"]}
    assert operation.recover(intent, lambda _: None)["outcome"] == "unknown"
    try:
        operation.recover(intent, lambda _: dict(row, receipt_id=str(uuid.uuid4())))
    except ValueError as exc:
        assert str(exc) == "operation_receipt_mismatch"
    else:
        raise AssertionError("conflicting receipt accepted")
    rejection = job.operation("deny")
    denied = rejection.claim("invoice_v2")
    rejection_row = dict(denied, outcome="not_applied", receipt_id=str(uuid.uuid4()),
                         stop_id=str(uuid.uuid4()), reply={"status": "rejected"})
    delayed = iter([None, None, rejection_row])
    negative = rejection.recover("invoice_v2", lambda _: next(delayed), max_reads=3, delay_ms=0)
    assert negative["reads"] == 3 and negative["outcome"] == "not_applied"
    assert negative["reply"] == {"status": "rejected"}
    job.finish()
    history = list(job.replay())
    assert "private-ticket" not in json.dumps(history)
    assert sum(e["type"] == "operation.applied" for e in history) == 1
    assert lookup(grant) == row
    print("PASS", first, "uncommitted lookup, worker death, API/DB restart, original reply, explicit rejection")


def isolated_readers(api, node):
    job = api.track("subscribers", str(uuid.uuid4()))
    # A stops consuming the live socket. B must finish before A is released.
    with contextlib.closing(api.stream_external_run(job.id)) as slow:
        assert next(slow)["id"] == "1"

        def publish(i):
            api.append_external_event(job.id, {
                "source_id": f"row-{i}", "type": "test.progress",
                "data": {"payload": "x" * 32768 if i <= 160 else "x"},
            })

        publish(2)
        frozen = job.replay()
        assert next(frozen)["id"] == "1"
        for i in range(3, 504):
            publish(i)
        assert [e["id"] for e in frozen] == ["2"]
        expected = [str(i) for i in range(2, 504)]
        assert node("catchup", job=job) == expected
        assert [e["id"] for e in job.replay("1")] == expected
        try:
            list(job.replay("504"))
        except ValueError as exc:
            assert str(exc) == "cursor_ahead"
        else:
            raise AssertionError("cursor ahead")
        job.finish()
        with contextlib.closing(api.stream_external_run(job.id, after="1")) as other:
            ids = [event["id"] for event in other if event["type"] != "stream.end"]
        assert ids == expected + ["504"]
    assert [e["id"] for e in job.replay()] == ["1"] + ids
    print("PASS independent readers, 504 events, blocked live client, paged replay and terminal SSE")


def exercise(base, token, root, restart, restart_db):
    api = Hexagon(base, token, timeout=10)
    for first in ("python", "node"):
        key = str(uuid.uuid4())
        job = api.track("shop", key)

        def node(op, key=key, job=job, receipt=None):
            args = {
                "base": base,
                "token": token,
                "op": op,
                "receipt": receipt,
                "cache": str(root / (key + ".db")),
                "key": key,
                "run": job.id,
            }
            result = subprocess.check_output(
                ["node", "observe.mjs"], input=json.dumps(args).encode(), timeout=25
            )
            return json.loads(result) if result else None

        recovery_contract(api, node, first, root, restart, restart_db)
        if first == "python":
            t07.check(base, token, api, node, root)
            # Lose the first response after the server committed its event.
            store = Hexagon.embedded(root / "source.db", scope="tenant")
            local = store.track("import", key)
            local.emit("first", "import.checked")
            with lose_receipt(base) as proxy:
                try:
                    from unittest.mock import patch
                    with patch.object(api, "append_external_event",
                                      Hexagon(proxy, token, timeout=5).append_external_event):
                        local.sync(api)
                except http.client.RemoteDisconnected:
                    pass
                else:
                    raise AssertionError("expected lost migration receipt")
            local.finish()
            target = local.sync(api)
            assert target == local.sync(api)
            # A new binding must fail before any labels reach the other job.
            foreign = api.track("other", key)
            with patch.object(api, "track", return_value=foreign):
                try:
                    local.sync(api)
                except ValueError as exc:
                    assert str(exc) == "sync_target_mismatch"
                else:
                    raise AssertionError("migration switched targets")
            node("migrated", job=api.tracked(target), key=key)
            store.close()
            print("PASS local to remote migration, lost response and duplicate-safe replay")
            effect_contract(api, node)
            isolated_readers(api, node)
        assert node("detach") == [["1", "run.started"]]
        if first == "python":
            job.capture(
                lambda: [{"type": "tool_call", "arguments": "should-stay-private"}]
            )
        else:
            node("start")
        with lose_receipt(base) as proxy:
            try:
                Hexagon(proxy, token, timeout=10).append_external_event(
                    job.id,
                    {
                        "source_id": "receipt",
                        "type": "shop.result",
                        "data": {"amount": 500},
                    },
                )
            except http.client.RemoteDisconnected:
                pass
            else:
                raise AssertionError("expected lost response")
        restart()
        assert api.track("shop", key).id == job.id
        observed = job.page()["events"]
        assert [e["type"] for e in observed].count("shop.result") == 1
        try:
            job.capture(lambda: sys.exit("worker invoked twice"))
        except HexagonError as error:
            assert error.status == 409
        else:
            raise AssertionError("claim not fenced")
        restart_db()
        # Only reads may retry. The original API process must survive this outage.
        for attempt in range(10):
            try:
                assert api.tracked(job.id).page()["events"] == observed
                break
            except (OSError, HexagonError):
                if attempt == 9:
                    raise
                time.sleep(0.5)
        if first == "python":
            node("finish")
        else:
            job.finish()
        restart()
        history = list(api.tracked(job.id).watch(root / (key + ".sqlite")))
        assert "should-stay-private" not in json.dumps(history)
        expected = [
            [str(i + 1), kind]
            for i, kind in enumerate(
                [
                    "run.started",
                    "agent.claimed",
                    "agent.tool_call",
                    "shop.result",
                    "run.completed",
                ]
            )
        ]
        assert [[e["id"], e["type"]] for e in history] == expected
        assert node("replay") == node("replay") == expected
        print(
            "PASS",
            first,
            "lost HTTP receipt, SIGKILL, PostgreSQL crash, claim fence, dual SDK and mobile replay",
        )


def run(bundle, root, url, restart_db):
    env = {k: os.environ[k] for k in ("PATH", "HOME", "LANG") if k in os.environ}
    base = "http://127.0.0.1:" + str(port())
    env.update(
        DATABASE_URL=url,
        HEXAGON_DEPLOYMENT_MODE="hosted",
        HEXAGON_DATA_DIR=str(root / "state"),
        HOST="127.0.0.1",
        PORT=base.split(":")[-1],
        PREVIEW_HOST="127.0.0.1",
        PREVIEW_PORT="0",
        HEXAGON_MASTER_KEY=base64.b64encode(secrets.token_bytes(32)).decode(),
    )
    subprocess.run(
        ["node", "tooling/migrate.js"],
        cwd=bundle,
        env=env,
        check=True,
        stdout=subprocess.DEVNULL,
    )
    init = """import {openDatabase} from './modules/storage/database.js';
import {initializeOwner} from './modules/credentials/api-auth.js';
const db=openDatabase(process.env.DATABASE_URL);
process.stdout.write((await initializeOwner(db)).token);
await db.end();"""
    token = subprocess.check_output(
        ["node", "--input-type=module", "-e", init], cwd=bundle, env=env
    ).decode()
    env["HEXAGON_BOOTSTRAP_TOKEN"] = token
    proc = None

    def stop():
        if proc and proc.poll() is None:
            proc.kill()
            proc.wait(timeout=12)

    def restart():
        nonlocal proc
        if proc and proc.poll() is not None:
            raise AssertionError("API died before the planned restart")
        stop()
        with (root / "process.log").open("ab") as log:
            proc = subprocess.Popen(
                ["node", "apps/control-plane/main.js"],
                cwd=bundle,
                env=env,
                stdout=log,
                stderr=log,
            )
        for _ in range(200):
            if proc.poll() is not None:
                raise RuntimeError("control_plane_exited")
            try:
                with urllib.request.urlopen(base + "/health/live", timeout=1) as r:
                    if r.status == 200:
                        return
            except OSError:
                time.sleep(0.1)
        raise RuntimeError("startup_timeout")

    try:
        restart()
        exercise(base, token, root, restart, restart_db)
    finally:
        stop()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("checks require assertions")
    os.umask(0o077)
    os.environ["NO_PROXY"] = "127.0.0.1,localhost"
    with tempfile.TemporaryDirectory(prefix="hxsdk-", dir="/tmp") as work:
        temp = Path(work)
        with database(temp) as (url, restart_db):
            run(Path(sys.argv[1]).resolve(), temp, url, restart_db)
