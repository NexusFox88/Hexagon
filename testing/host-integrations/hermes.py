"""Use the pinned Hermes SDK TestHost and the installed Hexagon wheel."""
import json
import sys
from pathlib import Path
from uuid import uuid4
from hermes_sdk.testing import TestHost, FakeServices
from hexagon import Hexagon

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "examples/integrations"))
from hermes import plugin
from types import ModuleType


def client(path):
    data = json.loads(Path(path).read_text())
    return Hexagon(data["base"], data["token"])


app, owner = (client(path) for path in sys.argv[1:3])
job = app.track("review", str(uuid4()))
attempt = str(uuid4())
task = "first"
effects = []


def execute(grant):
    effects.append(grant["generation"])
    return dict(outcome="applied", receipt_id=str(uuid4()), stop_id=str(uuid4()))


def resolve(session, task_id):
    assert session == "author" and task_id == task
    return job.operation(task), "v1", attempt, execute


binding = ModuleType("hermes.binding")
binding.resolve = resolve
sys.modules["hermes.binding"] = binding


def call(name="submit_check", session="author"):
    with TestHost(plugin, services=FakeServices(session_id=session)) as host:
        return host.call_tool(name, task_id=task)


assert call() == "waiting"
assert call("check_receipt") == "waiting"
assert call("check_receipt", "other") == "unavailable"
review = owner.tracked(job.id).operation(task)
approved = review.decide(review.read(), True)
attempt = str(uuid4())
assert call() == "unconfirmed" and not effects
review.decide(approved, False)
task = "replacement"
assert call() == "waiting"
review = owner.tracked(job.id).operation(task)
review.decide(review.read(), True)
assert call() == "applied"
assert call() == "applied" and effects == [attempt]
job.finish()
print("Hermes SDK TestHost: fresh host per call, wrong session blocked, stale grant rejected, one effect.")
