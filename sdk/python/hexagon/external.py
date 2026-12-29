"""Client-owned durable timelines for externally executed work."""
from contextlib import closing
from http.client import IncompleteRead
import json
from time import sleep


class SQLiteTimeline:
    """One consumer per timeline. Use a private, persistent file per tenant."""

    def __init__(self, path):
        import sqlite3
        if not str(path) or str(path) == ":memory:":
            raise ValueError("A durable timeline requires a file")
        self._db = sqlite3.connect(path)
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS external_timeline ("
            "run TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, "
            "data TEXT NOT NULL, PRIMARY KEY (run, seq))"
        )

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self._db.close()

    def read(self, run):
        for seq, kind, data in self._db.execute(
            "SELECT seq, type, data FROM external_timeline WHERE run=? ORDER BY seq", (run,)
        ):
            yield {"id": str(seq), "type": kind, "data": json.loads(data)}

    def append(self, run, event):
        with self._db:
            self._db.execute(
                "INSERT INTO external_timeline VALUES (?, ?, ?, ?)",
                (run, int(event["id"]), event["type"], json.dumps(event["data"])),
            )


def _validate(row, after):
    if (row.get("id") != str(int(after) + 1) or not isinstance(row.get("type"), str)
            or not row["type"] or row["type"] == "stream.end" or not isinstance(row.get("data"), dict)):
        raise ValueError("Invalid external timeline. Rebuild from retained history.")


def follow(run, store, authorize, open_stream, http_error, max_retries):
    """Replay committed rows once. Retry transport reads only, never storage or writes."""
    if not isinstance(max_retries, int) or max_retries < 0:
        raise ValueError("Invalid max_retries")
    after, last_type, failures = "0", None, 0

    def backoff(error):
        nonlocal failures
        if isinstance(error, http_error) and error.status != 429 and error.status < 500:
            raise error
        if failures >= max_retries:
            raise error
        sleep(min(0.25 * 2 ** min(failures, 4), 4))
        failures += 1

    # Never expose a saved view until the caller can still read this run.
    head = None
    for row in store.read(run):
        while head is None:
            try:
                head = authorize(run)
                failures = 0
            except (OSError, IncompleteRead, http_error) as error:
                backoff(error)
        _validate(row, after)
        if head["id"] != run or int(row["id"]) > int(head["last_id"]):
            raise ValueError("Invalid external timeline. Rebuild from retained history.")
        after, last_type = row["id"], row["type"]
        yield row
    while True:
        with closing(open_stream(run, after)) as stream:
            while True:
                try:
                    row = next(stream, None)
                    if row is None:
                        raise ConnectionError("Missing stream.end")
                except (OSError, IncompleteRead, http_error) as error:
                    backoff(error)
                    break
                if row["type"] == "stream.end":
                    state = row["data"].get("state")
                    if state not in ("completed", "failed", "cancelled") or last_type != "run." + state:
                        raise ValueError("Missing external run terminal event")
                    return
                _validate(row, after)
                store.append(run, row)
                after, last_type, failures = row["id"], row["type"], 0
                yield row
