"""What does the export owner know after a file moves?"""

import json
import sqlite3
import time
import unittest
from contextlib import closing
from hashlib import sha256
from uuid import uuid4

import receipt_endpoint
import watch
from business_outcomes import file_outcome, outcome
from hexagon import EffectStore
from retry_decisions import read_handoff, request_binding
from test_remote_receipts import HTTPSFixtureBase

CSV = b"invoice,cents\n7,500\n"
OP = "export-7"
WIRE = request_binding("exports", CSV, OP)


class Handoff(HTTPSFixtureBase):
    def setUp(self):
        super().setUp()
        self.store = self.db.parent / "guard.db"
        self.calls = 0

    def attempt(self, write, lookup):
        def dispatch(grant):
            self.calls += 1
            self.ref = self.send("first", OP, retry_binding=WIRE)
            write(grant)

        with closing(EffectStore.sqlite(self.store)) as store:
            result = self.record = store.execute(
                OP,
                intent="csv_" + WIRE["payloadSha256"],
                authorize=lambda: True,
                execute=dispatch,
                lookup=lookup,
            )
        self.assertEqual(self.calls, 1)
        return result["outcome"]

    def poll(self, now):
        # Reopen the watcher on each observation. Use its real loopback TLS reader.
        with watch.state(self.sender) as db:
            watcher = watch.Monitor(
                self.sender,
                db,
                grace=0,
                business=True,
                receipt_source=self.source,
                output=lambda _: None,
            )
            _, summary = watcher.tick(now)
        self.assertTrue(self.requests and all(m == "GET" for _, m in self.requests))
        return summary

    def inspect(self, now):
        self.poll(now)
        return self.report(now)

    def report(self, now):
        report = read_handoff(self.sender, now)
        (op,) = report["operations"]
        self.assertFalse(report["retry_authorized"])
        self.assertFalse(op["retry_authorized"])
        self.assertEqual(op["attempts"][0]["request"], WIRE)
        print(op["decision"], op["reason"], flush=True)
        return op["decision"], op["reason"]

    def test_moved(self):
        path = self.db.parent / "out.csv"
        inbox = self.db.parent / "inbox"
        inbox.mkdir()
        target = inbox / path.name
        expected = {
            "path": path.name,
            "id": OP,
            "size": len(CSV),
            "sha256": sha256(CSV).hexdigest(),
        }

        def write(grant):
            path.write_bytes(CSV)
            path.rename(target)
            self.assertFalse(path.exists())
            # A consumer commits its import and acknowledgement together.
            received = target.read_bytes()
            with closing(sqlite3.connect(self.db)) as peer, peer:
                peer.execute(
                    "CREATE TABLE imported(op TEXT PRIMARY KEY, payload BLOB, ack TEXT)"
                )
                ack = {
                    "sender": self.ref,
                    "grant": grant,
                    "operation": OP,
                    "wire": request_binding("exports", received, OP),
                    "receipt": str(uuid4()),
                    "stop": str(uuid4()),
                }
                peer.execute(
                    "INSERT INTO imported VALUES(?,?,?)",
                    (OP, received, json.dumps(ack)),
                )

        def lookup(grant, wire=WIRE):
            with closing(sqlite3.connect(self.db)) as peer:
                payload, raw = peer.execute(
                    "SELECT payload,ack FROM imported WHERE op=?", (OP,)
                ).fetchone()
            ack = json.loads(raw)
            if (
                ack["sender"] != self.ref
                or ack["operation"] != OP
                or ack["wire"] != wire
                or request_binding("exports", payload, OP) != wire
                or ack["grant"] != grant
            ):
                return None
            return dict(
                grant,
                outcome="applied",
                receipt_id=ack["receipt"],
                stop_id=ack["stop"],
                reply="delivered",
            )

        self.assertEqual(self.attempt(write, lambda _: None), "unknown")
        missing = file_outcome(self.ref, OP, expected, path.parent)
        self.assertEqual(missing["status"], "unknown")
        now = missing["observedAt"]
        with closing(sqlite3.connect(self.db)) as peer, peer:
            receipt_endpoint.remember_outcome(peer, missing)
        self.assertEqual(self.inspect(now)[0], "hold")
        wrong = request_binding("exports", CSV.replace(b"500", b"501"), OP)
        self.assertEqual(self.attempt(write, lambda g: lookup(g, wrong)), "unknown")
        self.assertEqual(self.attempt(write, lookup), "applied")
        record = self.record
        # Bind the exact consumer acknowledgement, never the missing pathname.
        with closing(sqlite3.connect(self.db)) as peer, peer:
            self.assertEqual(
                peer.execute("SELECT count(*) FROM imported").fetchone()[0], 1
            )
            time.sleep(max(0, now + 1 - time.time()) + 0.05)
            confirmed = int(time.time())
            proof = outcome(self.ref, OP, "confirmed", record["receipt_id"], confirmed)
            receipt_endpoint.remember_outcome(peer, proof)
        self.assertEqual(self.inspect(confirmed), ("suppress", "confirmed_effect"))
        self.assertFalse(path.exists())
        print(
            "Moved CSV: one consumer import. A same-size payload change did not match."
        )


if __name__ == "__main__":
    unittest.main()
