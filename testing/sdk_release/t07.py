"""ARB T07. Two independent callers, a real HTTP timeout and a delayed commit."""

import json
import os
from contextlib import closing
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
from importlib.metadata import version
from multiprocessing import get_context
from time import monotonic
from unittest.mock import patch
from uuid import uuid4

from arb_recovery_lab.examples import refund_tool, refund_tool_racing as shop
from hexagon import EffectStore, Hexagon


def refund(job, order, key, allow_write):
    def send(grant):
        # Preserve the binding before the call. Only the destination ledger
        # proves the write. No constraint on that ledger can hide a duplicate.
        with closing(shop.connect()) as db:
            db.execute("INSERT INTO attempts VALUES (?, ?, ?, ?, ?)",
                       (order, key, json.dumps(grant), str(uuid4()), str(uuid4())))
        shop.write(key, order, 500)

    def read(_grant):
        with closing(shop.connect()) as db:
            rows = db.execute(
                "SELECT binding, receipt, stop FROM attempts JOIN ledger USING (ref, key) "
                "WHERE ref = ? AND key = ? AND kind = 'refund' AND cents = 500",
                (order, key),
            ).fetchall()
        if not rows:
            return None
        (binding, receipt, stop), = rows
        return dict(json.loads(binding), receipt_id=receipt, stop_id=stop,
                    outcome="applied", reply="done")

    submit = job.execute if isinstance(job, EffectStore) else job.effect
    return submit(key, intent="refund_500", authorize=lambda: allow_write,
                      execute=send, lookup=read)


def serve(base, token, run, database, order, ready, inserted, release, completed, calls):
    refund_tool.DATABASE = database
    job = Hexagon(base, token, timeout=10).tracked(run) if base else EffectStore.sqlite(database + ".effects")
    connect, write = shop.connect, shop.write

    def pause():
        inserted.set()
        if not release.wait(30):
            raise RuntimeError("T07 insert was never released")
        return 1

    def instrument():
        db = connect()
        db.create_function("pause", 0, pause)
        db.execute("CREATE TEMP TRIGGER hold AFTER INSERT ON ledger BEGIN SELECT pause(); END")
        return db

    def dispatch(*args):
        calls.value += 1
        return write(*args)

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            key = self.headers["Idempotency-Key"]
            assert self.path == "/refund" and key == order + "-a"
            result = refund(job, order, key, True)
            assert result["outcome"] == "applied" and result["reply"] == "done"
            completed.set()
            try:
                self.send_response(204)
                self.end_headers()
            except ConnectionError:
                pass  # The caller already closed its socket.

    with (
        HTTPServer(("127.0.0.1", 0), Handler) as server,
        patch.object(shop, "connect", instrument),
        patch.object(shop, "write", dispatch),
    ):
        ready.send(server.server_port)
        server.handle_request()
        assert completed.is_set()


def trial(base, token, api, node, database):
    order = "order-" + uuid4().hex
    key = order + "-a"
    shop.new_case(order)
    job = api.track("refund", order) if api else EffectStore.sqlite(database + ".effects")
    with closing(shop.connect()) as db:
        db.execute("CREATE TABLE attempts (ref TEXT, key TEXT, binding TEXT, receipt TEXT, stop TEXT)")
    ctx = get_context("spawn")
    reader, port = ctx.Pipe(duplex=False)
    inserted, release, completed = ctx.Event(), ctx.Event(), ctx.Event()
    calls = ctx.Value("i", 0)
    worker = ctx.Process(target=serve, args=(
        base, token, job.id if api else None, database, order, port, inserted, release, completed, calls
    ))
    worker.start()
    port.close()
    try:
        assert reader.poll(15)
        with closing(HTTPConnection("127.0.0.1", reader.recv(), timeout=5)) as client:
            client.request("POST", "/refund", headers={"Idempotency-Key": key})
            assert inserted.wait(10)
            client.sock.settimeout(0.5)
            start = monotonic()
            try:
                client.getresponse()
            except TimeoutError:
                elapsed = monotonic() - start
            else:
                raise AssertionError("refund returned before commit")
        assert elapsed >= 0.49 and not completed.is_set()
        assert shop.lookup(key, order) == "absent"
        with patch.object(shop, "write", wraps=shop.write) as retry:
            # B has permission to write. An unresolved operation must fence it.
            pending = refund(job, order, key, True)
            if api:
                assert pending == {"outcome": "unknown", "reads": 1}
                node("t07-pending", job=job, key=key)
            else:
                assert pending == {"outcome": "unknown"}
                job.close()
                job = EffectStore.sqlite(database + ".effects")
            assert worker.is_alive() and not completed.is_set()
            assert shop.effects(order) == []
            release.set()
            worker.join(15)
            assert worker.exitcode == 0 and completed.is_set()
            after = refund(job, order, key, False)
            assert after["outcome"] == "applied" and after["reply"] == "done"
            if api:
                node("t07-committed", job=job, key=key)
            dispatches = calls.value + retry.call_count
            assert dispatches == 1 and retry.call_count == 0
        rows = shop.effects(order)
        row, = rows
        assert (row["kind"], row["key"], row["cents"]) == ("refund", key, 500)
        return f"{elapsed * 1000:.1f} ms | pending | {after['reply']} | {dispatches} | {len(rows)}"
    finally:
        if not api:
            job.close()
        reader.close()
        release.set()
        worker.join(3)
        if worker.is_alive():
            worker.kill()
            worker.join()
        worker.close()


def check(base, token, api, node, root):
    if not __debug__ or shop.TEST_SYSTEM != "Local SQLite demo, no money moves":
        raise RuntimeError("T07 requires assertions and the disposable ARB shop")
    report = [
        f"### ARB T07 delayed commit, SDK {version('hexagon-agent-sdk')}",
        "",
        "| Round | HTTP read timeout | Same-key retry | After commit | Dispatches | Refunds |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for index in range(1, 4):
        database = str(root / f"t07-{index}.sqlite")
        with patch.object(refund_tool, "DATABASE", database):
            report.append(f"| {index} | {trial(base, token, api, node, database)} |")
        local = str(root / f"embedded-{index}.sqlite")
        with patch.object(refund_tool, "DATABASE", local):
            report.append(f"| Local {index} | {trial(None, None, None, None, local)} |")
    print("\n".join(report), flush=True)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
            print("\n".join(report), file=out)
