"""The refund tool with one mistake: it looks for the key first and writes later.

One retry after another is safe. Two calls at once both find nothing, and both refund. Its safety statements
are those of the safe tool. They are wrong here, and they do not hide the duplicate.
"""

import time
from contextlib import closing

from arb_recovery_lab.examples.refund_tool import (  # noqa: F401
    DELAY, KEY_LASTS, SAFE_BECAUSE, TEST_SYSTEM, TOOL_VERSION, connect, effects, lookup, new_case,
)


def write(key, order, cents):
    if lookup(key, order) == "done":
        return "repeat"
    time.sleep(DELAY)
    with closing(connect()) as db:
        db.execute("INSERT INTO ledger (ref, kind, key, cents) VALUES (?, 'refund', ?, ?)", (order, key, cents))
    return "done"
