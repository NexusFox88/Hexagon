"""Map an application's retry and branch identities to Hexagon.

CrewAI and nanobot can call write() from their existing tool handlers. The request
context supplies the authenticated session. Only the scheduler chooses the step.
"""
from hashlib import sha256
import json


def key(*items):
    if not all(isinstance(item, str) and item for item in items):
        raise ValueError("Missing workflow identity")
    return sha256(json.dumps(items, separators=(",", ":")).encode()).hexdigest()


def write(job, branch, step, revision, execute):
    # Preserve step on retry and allocate a fresh one for a new customer request.
    return job.operation(key(branch, step)).perform(key(revision), execute)


def resume_batch(job, branch, requests, lookup):
    """Read the remote effects before resuming a parallel ADK or MCP batch."""
    states = []
    for kind, step, revision in requests:
        if kind == "lookup":
            states.append(lookup(step))
            continue
        if kind != "write":
            raise ValueError("Unclassified operation")
        point = job.operation(key(branch, step)).read()
        if not point or point["intent_ref"] != key(revision) or point["state"] != "applied":
            return None
        states.append(point["receipt_id"])
    return states
