"""Kill a worker at a transaction boundary. Run against a disposable local control plane."""

import os
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4

from hexagon import Hexagon


def worker(path, run, cursor, case):
    db = sqlite3.connect(path)
    db.execute("BEGIN IMMEDIATE")
    if case != "rejected":
        db.execute("UPDATE inventory SET remaining = remaining - 1")
    outcome = "not_applied" if case == "rejected" else "applied"
    db.execute("INSERT INTO decisions VALUES (?, ?, ?, ?)", (run, cursor, outcome, str(uuid4())))
    if case != "missing":
        db.commit()
    os._exit(73)  # Lose the reply, including any return value from the tool.


def demonstrate(client, directory, case):
    path = directory / (case + ".sqlite")
    with sqlite3.connect(path) as db:
        db.executescript("""
            CREATE TABLE inventory(remaining INTEGER);
            INSERT INTO inventory VALUES(5);
            CREATE TABLE decisions(run TEXT, cursor TEXT, outcome TEXT, receipt TEXT,
                                   PRIMARY KEY(run, cursor));
            CREATE TABLE stops(run TEXT, cursor TEXT, pid INTEGER, exit_code INTEGER, id TEXT);
        """)
    job = client.track("reservation", str(uuid4()))
    job.claim()
    job.emit("reserve", "agent.tool_call")
    point = job.recovery()
    cursor = point["after"]
    child = subprocess.Popen([sys.executable, __file__, "--worker", str(path), job.id, cursor, case])
    code = child.wait(timeout=10)
    if code != 73:
        raise RuntimeError("Unexpected worker exit")
    # This worker has no descendants. A distributed supervisor must also fence other writers.
    stop = str(uuid4())
    with db:
        db.execute("INSERT INTO stops VALUES (?, ?, ?, ?, ?)", (job.id, cursor, child.pid, code, stop))
    decision = db.execute(
        "SELECT outcome, receipt FROM decisions WHERE run = ? AND cursor = ?", (job.id, cursor)
    ).fetchone()
    balance = db.execute("SELECT remaining FROM inventory").fetchone()[0]
    db.close()
    restored = client.tracked(job.id)
    assert restored.recovery() == point
    if decision is None:
        assert case == "missing" and point["state"] == "running" and point["resolution"] is None
        print(case, "no decision, left open", job.id)
        return
    outcome, receipt = decision
    assert (outcome, balance) == (("applied", 4) if case == "commit" else ("not_applied", 5))
    for _ in range(2):  # Simulate a lost acknowledgment. Never issue the reservation again.
        restored.reconcile(point, stop_id=stop, outcome=outcome, receipt_id=receipt)
    result = restored.recovery()
    assert result["state"] == "failed" and int(result["after"]) == int(cursor) + 1
    assert result["resolution"] == dict(after=cursor, outcome=outcome, stop_id=stop, receipt_id=receipt)
    print(case, outcome, "remaining", balance, "one terminal event")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--worker"]:
        worker(*sys.argv[2:])
    else:
        with TemporaryDirectory() as folder:
            for scenario in ("commit", "rejected", "missing"):
                demonstrate(Hexagon.local(), Path(folder), scenario)
