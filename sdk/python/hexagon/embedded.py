"""Private, single-host event streams and independent execution receipts."""

import hashlib
import inspect
import json
import os
import re
import sqlite3
from contextlib import contextmanager
from uuid import uuid4

from .agent import project

_EVENTS = """CREATE TABLE IF NOT EXISTS hx_events_v1 (
 stream TEXT NOT NULL, seq INTEGER NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL,
 PRIMARY KEY(stream,seq), UNIQUE(stream,source))"""
_EFFECTS = """CREATE TABLE IF NOT EXISTS hx_effects_v1 (
 scope TEXT NOT NULL, name TEXT NOT NULL, intent TEXT NOT NULL,
 generation TEXT NOT NULL, receipt TEXT, PRIMARY KEY(scope,name))"""
_READ = "SELECT intent,generation,receipt FROM hx_effects_v1 WHERE scope=? AND name=?"
_CLAIM = """INSERT INTO hx_effects_v1(scope,name,intent,generation) VALUES(?,?,?,?)
 ON CONFLICT(scope,name) DO NOTHING"""
_SAVE = """UPDATE hx_effects_v1 SET receipt=? WHERE scope=? AND name=? AND generation=?
 AND receipt IS NULL"""


def _id(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[A-Za-z0-9][A-Za-z0-9._:/@-]{0,191}", value
    ):
        raise ValueError("invalid_local_reference")
    return value


def _open(path):
    if isinstance(path, sqlite3.Connection):
        if path.in_transaction:
            raise ValueError("active_host_transaction")
        return path, False
    if not os.fsdecode(path) or os.fsdecode(path).startswith("file:"):
        raise ValueError("invalid_database_path")
    if os.fsdecode(path) != ":memory:":
        os.close(
            os.open(path, os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0), 0o600)
        )
    return sqlite3.connect(path, isolation_level=None), True


@contextmanager
def _tx(db):
    if db.in_transaction:
        raise ValueError("active_host_transaction")
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
        db.execute("COMMIT")
    except BaseException:
        if db.in_transaction:
            db.execute("ROLLBACK")
        raise


def _call(fn, *args):
    value = fn(*args)
    if inspect.isawaitable(value):
        if inspect.iscoroutine(value):
            value.close()
        raise TypeError("synchronous_callback_required")
    return value


def _reply(value):
    # The portable cache deliberately accepts only small text replies.
    if not isinstance(value, str) or len(value.encode()) > 65536:
        raise ValueError("invalid_effect_reply")
    return value


class EffectStore:
    """One irreversible dispatch per scoped key. Only the host can confirm a write."""

    def __init__(self, scope, db=None, owned=False, pool=None):
        self.scope, self._db, self._owned, self._pool = _id(scope), db, owned, pool
        self._closed = False
        self._query(_EFFECTS)

    @classmethod
    def sqlite(cls, path, *, scope="default"):
        return cls(_id(scope), *_open(path))

    @classmethod
    def from_postgres(cls, pool, *, scope="default"):
        """Use a psycopg pool. Each call borrows a fresh transaction."""
        return cls(scope, pool=pool)

    def close(self):
        if self._owned and self._db is not None:
            self._db.close()
        self._closed = True

    def _query(self, sql, params=()):
        if self._closed:
            raise RuntimeError("store_closed")

        def execute(db, statement):
            cur = db.execute(statement, params)
            return cur.fetchone() if sql == _READ else cur.rowcount

        if self._pool is not None:
            with self._pool.connection() as db:
                if db.info.transaction_status != 0:
                    raise ValueError("active_host_transaction")
                with db.transaction():
                    return execute(db, sql.replace("?", "%s"))
        with _tx(self._db):
            return execute(self._db, sql)

    def execute(self, key, *, intent, execute, lookup, authorize=lambda: True):
        args = (self.scope, _id(key))
        _id(intent)
        for callback in (execute, lookup, authorize):
            if (
                not callable(callback)
                or inspect.isgeneratorfunction(callback)
                or inspect.isasyncgenfunction(callback)
                or inspect.iscoroutinefunction(callback)
            ):
                raise TypeError("synchronous_callback_required")
        row = self._query(_READ, args)
        won = False
        if row is None:
            if _call(authorize) is not True:
                return {"outcome": "blocked"}
            won = self._query(_CLAIM, (*args, intent, str(uuid4()))) == 1
            row = self._query(_READ, args)
        if not row or row[0] != intent:
            raise ValueError("operation_intent_conflict")
        grant = dict(scope=self.scope, key=key, intent=intent, generation=row[1])
        if won:
            _call(execute, grant.copy())
        if row[2] is None:
            evidence = _call(lookup, grant.copy())
            if evidence is None:
                return {"outcome": "unknown"}
            if not isinstance(evidence, dict) or any(
                evidence.get(k) != v for k, v in grant.items()
            ):
                raise ValueError("operation_receipt_mismatch")
            receipt = dict(
                outcome="applied",
                receipt_id=_id(evidence.get("receipt_id")),
                reply=_reply(evidence.get("reply")),
            )
            self._query(_SAVE, (json.dumps(receipt), *args, row[1]))
            row = self._query(_READ, args)
            if not row or not row[2] or json.loads(row[2]) != receipt:
                raise ValueError("conflicting_receipt")
        return json.loads(row[2])


def _kind(kind):
    if (
        not isinstance(kind, str)
        or not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_.-]{0,95}", kind)
        or (kind.split(".")[0].lower() in ("stream", "run", "runner", "operation"))
    ):
        raise ValueError("invalid_event_type")
    return kind


class Embedded:
    def __init__(self, path, *, scope="default"):
        self.scope = _id(scope)
        self._db, self._owned = _open(path)
        self._db.execute(_EVENTS)
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS hx_sync_v1 (stream TEXT PRIMARY KEY, target TEXT NOT NULL)"
        )
        self.effects = EffectStore(scope, self._db)

    def close(self):
        self.effects.close()
        if self._owned and self._db is not None:
            self._db.close()
        self._db = None

    def track(self, executor, job_id):
        if self._db is None:
            raise RuntimeError("store_closed")
        raw = json.dumps(
            [self.scope, _id(executor), _id(job_id)], separators=(",", ":")
        )
        return Timeline(self, hashlib.sha256(raw.encode()).hexdigest())

    def restore(self, executor, job_id, snapshot):
        """Restore a closed structural history, never a live execution claim."""
        job = self.track(executor, job_id)
        if (
            snapshot.get("schema") != "hexagon.timeline.v1"
            or snapshot.get("stream") != job.id
        ):
            raise ValueError("snapshot_mismatch")
        rows = snapshot["events"]
        if not rows or rows[-1]["type"] not in (
            "run.completed",
            "run.failed",
            "run.cancelled",
        ):
            raise ValueError("open_snapshot")
        with _tx(self._db):
            for seq, row in enumerate(rows, 1):
                if row["id"] != str(seq) or (seq == len(rows)) != (
                    row["source_id"] == "finish"
                ):
                    raise ValueError("invalid_snapshot")
                if seq < len(rows):
                    _kind(row["type"])
                self._db.execute(
                    "INSERT INTO hx_events_v1 VALUES(?,?,?,?)",
                    (job.id, seq, _id(row["source_id"]), row["type"]),
                )
        return job


class Timeline:
    def __init__(self, owner, stream):
        self._owner, self.id = owner, stream

    def _append(self, source, kind, exclusive=False):
        _id(source)
        db = self._owner._db
        with _tx(db):
            prior = db.execute(
                "SELECT seq,kind FROM hx_events_v1 WHERE stream=? AND source=?",
                (self.id, source),
            ).fetchone()
            if prior:
                if exclusive or prior[1] != kind:
                    raise ValueError("source_conflict")
                return str(prior[0])
            last = db.execute(
                "SELECT seq,source FROM hx_events_v1 WHERE stream=? ORDER BY seq DESC LIMIT 1",
                (self.id,),
            ).fetchone()
            if last and last[1] == "finish":
                raise ValueError("job_finished")
            seq = last[0] + 1 if last else 1
            db.execute(
                "INSERT INTO hx_events_v1 VALUES(?,?,?,?)", (self.id, seq, source, kind)
            )
            return str(seq)

    def emit(self, source_id, kind):
        return self._append("event/" + _id(source_id), _kind(kind))

    def record(self, event):
        mapped = project(event)
        if mapped:
            self.emit(str(uuid4()), mapped["type"])

    def capture(self, source, *, phase="main", mapper=project):
        self._append("claim/" + _id(phase), "agent.claimed", True)
        for event in source():
            item = mapper(event)
            if item:
                self.emit(item.get("source_id", str(uuid4())), item["type"])
        return self

    def finish(self, state="completed"):
        if state not in ("completed", "failed", "cancelled"):
            raise ValueError("invalid_terminal_state")
        return self._append("finish", "run." + state)

    def replay(self, after="0"):
        if not isinstance(after, str) or not re.fullmatch("0|[1-9][0-9]{0,17}", after):
            raise ValueError("invalid_cursor")
        db = self._owner._db
        if (
            int(after)
            and not db.execute(
                "SELECT 1 FROM hx_events_v1 WHERE stream=? AND seq=?",
                (self.id, int(after)),
            ).fetchone()
        ):
            raise ValueError("cursor_ahead")
        rows = db.execute(
            "SELECT seq,source,kind FROM hx_events_v1 WHERE stream=? AND seq>? ORDER BY seq",
            (self.id, int(after)),
        ).fetchall()
        return [dict(id=str(r[0]), source_id=r[1], type=r[2]) for r in rows]

    def export(self):
        return dict(schema="hexagon.timeline.v1", stream=self.id, events=self.replay())

    def sync(self, client):
        """Copy committed labels only. Rerun after a lost response."""
        remote = client.track("embedded", self.id)
        db = self._owner._db
        with _tx(db):
            db.execute(
                "INSERT OR IGNORE INTO hx_sync_v1 VALUES (?,?)", (self.id, remote.id)
            )
            if (
                db.execute(
                    "SELECT target FROM hx_sync_v1 WHERE stream=?", (self.id,)
                ).fetchone()[0]
                != remote.id
            ):
                raise ValueError("sync_target_mismatch")
        for row in self.replay():
            event = dict(
                source_id="local/" + row["id"], expected_after=row["id"], data={}
            )
            if row["source_id"] == "finish":
                client.finish_external_run(
                    remote.id, dict(event, state=row["type"][4:])
                )
            else:
                client.append_external_event(remote.id, dict(event, type=row["type"]))
        return remote.id

    def import_otlp(self, trace):
        for resource in trace["resourceSpans"]:
            for scope in resource["scopeSpans"]:
                for span in scope["spans"]:
                    ids = (span["traceId"], span["spanId"])
                    if not all(
                        isinstance(x, str)
                        and re.fullmatch(f"[a-fA-F0-9]{{{n}}}", x)
                        and int(x, 16)
                        for x, n in zip(ids, (32, 16))
                    ):
                        raise ValueError("invalid_span")
                    self.emit("otel/" + "/".join(ids).lower(), "otel.span")
