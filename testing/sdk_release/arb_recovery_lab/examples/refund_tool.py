"""A refund tool that keeps a retry safe, as an adapter for ``arb tools check``. Synthetic orders only.

The key and the refund are saved in one transaction, and the database refuses a key twice. The orders stay in
``arb-refund-demo.sqlite`` in the current folder. Delete that file when you no longer need them.
"""

import sqlite3
import time
from contextlib import closing

TEST_SYSTEM = "Local SQLite demo, no money moves"
TOOL_VERSION = "demo 1"
KEY_LASTS = "as long as the database"
SAFE_BECAUSE = {
    "T02": "Keys are saved in the database with the refund",
    "T07": "The database refuses a second refund with the same key",
}
DATABASE = "arb-refund-demo.sqlite"
DELAY = 0.2  # Keeps a call open long enough for the other one to overlap it.


def connect():
    db = sqlite3.connect(DATABASE, timeout=10, isolation_level=None)
    db.execute("CREATE TABLE IF NOT EXISTS orders (ref TEXT PRIMARY KEY, paid INTEGER NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS used_keys (ref TEXT, key TEXT, cents INTEGER, PRIMARY KEY (ref, key))")
    db.execute("CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, ref TEXT NOT NULL, "
               "kind TEXT NOT NULL, key TEXT NOT NULL, cents INTEGER NOT NULL)")
    return db


def new_case(ref):
    with closing(connect()) as db:
        db.execute("INSERT INTO orders VALUES (?, 1000)", (ref,))


def write(key, order, cents):
    with closing(connect()) as db:
        db.execute("BEGIN IMMEDIATE")  # The second of two calls waits here until the first has committed.
        used = db.execute("SELECT cents FROM used_keys WHERE ref = ? AND key = ?", (order, key)).fetchone()
        if used:
            return "repeat" if used[0] == cents else "refused"
        time.sleep(DELAY)
        db.execute("INSERT INTO used_keys VALUES (?, ?, ?)", (order, key, cents))
        db.execute("INSERT INTO ledger (ref, kind, key, cents) VALUES (?, 'refund', ?, ?)", (order, key, cents))
        db.execute("COMMIT")
    return "done"


def lookup(key, order):
    with closing(connect()) as db:
        found = db.execute("SELECT 1 FROM ledger WHERE ref = ? AND key = ?", (order, key)).fetchone()
    return "done" if found else "absent"


def effects(order):
    """Every row of the ledger, never a balance or the replies of ``write``."""
    with closing(connect()) as db:
        db.row_factory = sqlite3.Row
        rows = db.execute("SELECT id, kind, key, cents FROM ledger WHERE ref = ? ORDER BY id", (order,))
        return [dict(row) for row in rows]
