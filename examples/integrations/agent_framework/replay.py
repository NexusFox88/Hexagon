"""Kill the process after the receiver commits and resume the previous superstep."""

import asyncio
import os
import sqlite3
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from dispatch import Assignment, execute


class Receiver:
    """A local stand-in for a destination with an atomic uniqueness constraint."""

    def __init__(self, folder, stable):
        self.db = folder / "jobs.db"
        self.stable = stable

    def submit(self, session, instruction, key):
        if not self.stable:
            key = str(uuid4())
        with sqlite3.connect(self.db) as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS jobs(id, session, request, instruction, UNIQUE(session,request))"
            )
            db.execute(
                "INSERT OR IGNORE INTO jobs VALUES (?,?,?,?)",
                (str(uuid4()), session, key, instruction),
            )
            run_id, original = db.execute(
                "SELECT id, instruction FROM jobs WHERE session=? AND request=?",
                (session, key),
            ).fetchone()
            if original != instruction:
                raise ValueError("Request content changed")
        return {"id": run_id}


class LoseReply:
    def __init__(self, client):
        self.client = client

    def submit(self, *args):
        self.client.submit(*args)
        # The remote side committed. No response reaches the executor.
        os._exit(71)


def demo(stable):
    with TemporaryDirectory() as root:
        folder = Path(root)
        task = Assignment("shop", "batch-71", "Reconcile returns")
        worker = subprocess.run(
            [sys.executable, __file__, root, str(int(stable))], check=False, timeout=40
        )
        if worker.returncode != 71:
            raise RuntimeError("Failed to reach the crash point")
        client = Receiver(folder, stable)
        receipt = asyncio.run(execute(folder, client, task, resume=True))
        with sqlite3.connect(client.db) as db:
            rows = db.execute("SELECT id FROM jobs ORDER BY rowid").fetchall()
        assert len(rows) == (1 if stable else 2)
        assert (rows[0][0] == receipt) == stable
        print("Stable key" if stable else "Fresh key", len(rows), "job(s)")


if __name__ == "__main__":
    if len(sys.argv) == 1:
        demo(False)
        demo(True)
    else:
        directory = Path(sys.argv[1])
        receiver = Receiver(directory, bool(int(sys.argv[2])))
        asyncio.run(
            execute(
                directory,
                LoseReply(receiver),
                Assignment("shop", "batch-71", "Reconcile returns"),
                resume=False,
            )
        )
