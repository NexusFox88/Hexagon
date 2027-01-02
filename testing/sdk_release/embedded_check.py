"""Run outside the checkout with the installed wheel and npm tarball."""

import asyncio
import json
import os
import socket
import sqlite3
import subprocess
import sys
from contextlib import closing
from pathlib import Path
from threading import Event

from hexagon import EffectStore, Hexagon, Observer


def never(*_):
    raise AssertionError("unexpected dispatch")


def crash(grant):
    with open("paid.json", "x") as file:
        json.dump(dict(grant, receipt_id="original", reply="paid"), file)
    os._exit(37)


def main():
    db = "history.db"
    store = Hexagon.embedded(db, scope="alice")
    job = store.track("shop", "week")
    job.capture(lambda: [{"type": "progress", "secret": "private-input"}])
    try:
        job.capture(never)
    except ValueError as exc:
        assert str(exc) == "source_conflict"
    else:
        never()
    assert len(job.replay()) == 2
    try:
        store.restore("shop", "different", job.export())
    except ValueError:
        pass
    else:
        never()
    store.close()
    owner = EffectStore.sqlite(db, scope="alice")
    assert (
        owner.execute(
            "denied", intent="abc", authorize=lambda: False, execute=never, lookup=never
        )["outcome"]
        == "blocked"
    )
    child = subprocess.run([sys.executable, "-I", __file__, "child"], timeout=10)
    assert child.returncode == 37
    subprocess.run(["node", "embedded_check.mjs"], check=True, timeout=25)
    assert (
        owner.execute("bill", intent="charge", execute=never, lookup=never)["reply"]
        == "paid"
    )
    assert (
        owner.execute("second", intent="order", execute=never, lookup=never)["reply"]
        == "node"
    )
    owner.close()
    with closing(sqlite3.connect(db)) as host:
        host.execute("CREATE TABLE own(value TEXT)")
        local = Hexagon.embedded(host, scope="alice")
        view = local.track("shop", "week")
        assert [r["type"] for r in view.replay("2")] == ["otel.span", "run.completed"]
        assert "private-input" not in json.dumps(view.export())
        host.execute("INSERT INTO own VALUES('pending')")
        try:
            local.effects.execute("control", intent="x", execute=never, lookup=never)
        except ValueError as exc:
            assert str(exc) == "active_host_transaction"
        else:
            never()
        host.rollback()
        assert not host.execute("SELECT * FROM own").fetchall()
        archive = Hexagon.embedded(":memory:", scope="alice")
        assert archive.restore("shop", "week", view.export()).export() == view.export()
        archive.close()
        local.close()
        assert host.execute("SELECT 1").fetchone()[0] == 1

    with (
        closing(sqlite3.connect(db, timeout=0)) as lock,
        closing(sqlite3.connect(db, timeout=0)) as host,
    ):
        guard = EffectStore.sqlite(host)
        lock.execute("BEGIN IMMEDIATE")
        try:
            guard.execute("locked", intent="v1", execute=never, lookup=never)
        except sqlite3.OperationalError as exc:
            assert "locked" in str(exc)
        else:
            never()
        lock.rollback()
        guard.close()
    slow = Event()
    obs = Observer(lambda e: slow.wait(5), capacity=1)
    assert list(obs.tap([{"type": "result"}] * 20)) == [{"type": "result"}] * 20
    assert obs.stats["dropped"] == 19 and not obs.close(0)
    slow.set()
    assert obs.close(2) and obs.stats["delivered"] == 1
    with socket.socket() as refused:
        refused.bind(("127.0.0.1", 0))
        unavailable = Observer(
            lambda _: socket.create_connection(refused.getsockname(), timeout=1)
        )
        assert unavailable({"type": "started"})
        assert unavailable.close(3) and unavailable.stats["failed"] == 1
    bad = Observer(never)

    @bad.observe
    async def host_call():
        raise LookupError("original")

    try:
        asyncio.run(host_call())
    except LookupError as exc:
        assert str(exc) == "original"
    else:
        never()
    assert bad.close() and bad.stats["failed"] == 2
    obs = Observer.sqlite(db, "report", "42")
    assert obs({"type": "tool_call", "arguments": "hidden"}) and obs.close(5)
    assert obs.stats["delivered"] == 1
    print(
        "PASS installed embedded clients, crash after charge, isolated replay and passive failure"
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("assertions required")
    if len(sys.argv) > 1:
        EffectStore.sqlite("history.db", scope="alice").execute(
            "bill", intent="charge", execute=crash, lookup=never
        )
    else:
        main()
