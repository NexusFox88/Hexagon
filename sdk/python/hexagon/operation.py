"""Operation handles for host-owned actions with independently verified effects."""

import re
import time
from urllib.parse import quote
from uuid import uuid4


class Operation:
    def __init__(self, client, run_id, operation_id):
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}", operation_id):
            raise ValueError("invalid_operation_id")
        self.client, self.run_id, self.id = client, run_id, operation_id
        self.path = f"/external-runs/{quote(run_id, safe='')}/operations"

    def read(self):
        rows = self.client.request(
            "GET", self.path + "?operation_id=" + self.id
        )["operations"]
        return rows[0] if rows else None

    def _bind(self, snapshot):
        if snapshot["run_id"] != self.run_id or snapshot["operation_id"] != self.id:
            raise ValueError("operation_mismatch")
        return {key: snapshot[key] for key in ("intent_ref", "generation", "version")}

    def _send(self, action, **values):
        suffix = "/decision" if action == "decide" else ""
        return self.client.request(
            "POST", self.path + suffix, dict(values, action=action, operation_id=self.id)
        )

    def request(self, intent_ref, ttl_seconds=300, generation=None):
        return self._send(
            "request", intent_ref=intent_ref, ttl_seconds=ttl_seconds,
            generation=str(uuid4()) if generation is None else generation,
        )["operation"]

    def decide(self, snapshot, allow):
        return self._send("decide", **self._bind(snapshot), allow=allow)["operation"]

    def claim(self, intent, generation=None):
        """Only a successful claim authorizes dispatch. Do not execute after an error."""
        identity = (
            dict(intent_ref=intent, generation=str(uuid4()) if generation is None else generation)
            if isinstance(intent, str) else self._bind(intent)
        )
        result = self._send("claim", **identity)
        if not result["granted"] or result["operation"]["state"] != "active":
            raise ValueError("operation_not_granted")
        return result["operation"]

    def resolve(self, snapshot, *, outcome, receipt_id, stop_id):
        return self._send(
            "resolve", **self._bind(snapshot), outcome=outcome,
            receipt_id=receipt_id, stop_id=stop_id,
        )["operation"]

    def perform(self, intent_ref, execute, *, review=None):
        """Dispatch once. A missing acknowledgement requires reconciliation."""
        if review is not None and not review.get("generation"):
            raise ValueError("missing_review_generation")
        previous = self.read()
        if previous:
            if previous["intent_ref"] != intent_ref:
                raise ValueError("operation_intent_conflict")
            if review and review["generation"] != previous["generation"]:
                raise ValueError("operation_generation_conflict")
            if not review or previous["state"] != "approved":
                return previous
        elif review:
            return self.request(intent_ref, review.get("ttl_seconds", 300), review["generation"])
        grant = self.claim(previous or intent_ref)
        return self.resolve(grant, **execute(grant))

    def recover(self, intent_ref, lookup, *, max_reads=1, delay_ms=250):
        """Read the host's durable receipt. Return unknown if it is not available."""
        validate_budget(max_reads, delay_ms)
        snapshot = self.read()
        if snapshot is None:
            raise ValueError("operation_missing")
        self._bind(snapshot)
        if snapshot["intent_ref"] != intent_ref:
            raise ValueError("operation_intent_conflict")
        return self._recover(snapshot, lookup, max_reads, delay_ms)

    def _recover(self, snapshot, lookup, max_reads, delay_ms):
        if snapshot["state"] not in ("active", "applied", "not_applied"):
            raise ValueError("operation_not_dispatched")

        identity = ("run_id", "operation_id", "generation", "intent_ref")
        for reads in range(1, max_reads + 1):
            if reads > 1 and delay_ms:
                time.sleep(delay_ms / 1000)
            row = lookup(snapshot.copy())
            if row is None:
                continue
            if (not isinstance(row, dict) or "reply" not in row
                    or row.get("outcome") not in ("applied", "not_applied")
                    or not all(isinstance(row.get(k), str) and row[k] == row[k].lower() for k in ("stop_id", "receipt_id"))
                    or any(row.get(k) != snapshot[k] for k in identity)):
                raise ValueError("operation_receipt_mismatch")
            evidence = {k: row[k] for k in ("outcome", "stop_id", "receipt_id")}
            settled = snapshot
            if snapshot["state"] == "active":
                settled = self.resolve(snapshot, **evidence)
            if (settled["state"] != row["outcome"]
                    or any(row[k] != settled[k] for k in (*identity, "stop_id", "receipt_id"))):
                raise ValueError("operation_receipt_mismatch")
            return dict(outcome=row["outcome"], reply=row["reply"],
                        receipt_id=row["receipt_id"], reads=reads)
        return dict(outcome="unknown", reads=max_reads)


def validate_budget(max_reads, delay_ms):
    if not (type(max_reads) is int and 1 <= max_reads <= 100
            and type(delay_ms) is int and 0 <= delay_ms <= 60000):
        raise ValueError("invalid_recovery_budget")
