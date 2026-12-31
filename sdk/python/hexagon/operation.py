"""Operation handles for host-owned actions with independently verified effects."""

import re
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
