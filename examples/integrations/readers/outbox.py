"""Record export attempts separately from durable acknowledgements."""
import hashlib
import json
import sqlite3
from uuid import UUID


class Outbox:
    def __init__(self, path):
        self.db = sqlite3.connect(path)
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS exports(scope TEXT, ref TEXT, digest TEXT, receipt TEXT,"
            "PRIMARY KEY(scope,ref))"
        )

    def reserve(self, scope, revision, projection):
        # Scope comes from the authenticated destination, never from an incoming trace.
        body = json.dumps(projection, sort_keys=True, separators=(",", ":")).encode()
        signature = hashlib.sha256(body).hexdigest()
        ref = hashlib.sha256(json.dumps([scope, projection["run"], revision]).encode()).hexdigest()
        with self.db:
            new = self.db.execute(
                "INSERT INTO exports VALUES(?,?,?,NULL) ON CONFLICT DO NOTHING", (scope, ref, signature)
            ).rowcount
            saved, receipt = self.db.execute(
                "SELECT digest,receipt FROM exports WHERE scope=? AND ref=?", (scope, ref)
            ).fetchone()
            if saved != signature:
                raise ValueError("Export revision changed")
        return ref, "send" if new else ("confirmed" if receipt else "reconcile")

    def confirm(self, scope, ref, verified_receipt):
        receipt = str(UUID(verified_receipt))
        with self.db:
            if not self.db.execute(
                "UPDATE exports SET receipt=? WHERE scope=? AND ref=? AND (receipt IS NULL OR receipt=?)",
                (receipt, scope, ref, receipt)
            ).rowcount:
                raise ValueError("Unknown or conflicting export")
