"""Run in separate processes with a pinned Hermes checkout and a private gateway home."""

import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace
from uuid import uuid4

from gateway.config import GatewayConfig, Platform
from gateway.session import SessionSource, SessionStore
from hermes_cli.plugin_sdk.activation import Activation
from hexagon import Hexagon

sys.path.insert(0, str(Path.cwd() / "examples/integrations"))
from hermes import plugin

root = Path(sys.argv[1])
phase = sys.argv[2]


def connect(role):
    record = json.loads((root / (role + ".json")).read_text())
    return Hexagon(record["base"], record["token"])


store = SessionStore(root / "sessions", GatewayConfig())
source = SessionSource(platform=Platform.LOCAL, chat_id="shop", user_id="reviewer")
session = store.get_or_create_session(source).session_id
app = connect("client")
owner = connect("owner")
job = app.track("shop", session)
ticket = root / "ticket"
if phase == "start":
    ticket.write_text(json.dumps({"session": session, "generation": str(uuid4())}))
saved = json.loads(ticket.read_text())
assert saved["session"] == session
generation = saved["generation"]
current = "first"
log = root / "effects"


def write(grant):
    with log.open("x") as f:
        f.write(grant["generation"])
    return dict(outcome="applied", receipt_id=str(uuid4()), stop_id=str(uuid4()))


def resolve(session_id, task_id):
    assert session_id == session and task_id == current
    return job.operation(current), "check", generation, write


binding = ModuleType("hermes.binding")
binding.resolve = resolve
sys.modules["hermes.binding"] = binding
host = Activation(SimpleNamespace(plugin_id="review", tool_interrupted=lambda: False))
tools = {t.name: host.tool_handler(t) for t in plugin.tools}


def call(name="submit_check", sid=session):
    return tools[name]({}, session_id=sid, task_id=current)


if phase == "start":
    assert call() == "waiting"
    store.append_to_transcript(session, {"role": "user", "content": "Check the order."})
    review = owner.tracked(job.id).operation(current)
    review.decide(review.read(), True)
elif phase == "resume":
    assert any(
        m.get("content") == "Check the order." for m in store.load_transcript(session)
    )
    assert call("check_receipt", "other") == "unavailable"
    generation = str(uuid4())
    assert call() == "unconfirmed" and not log.exists()
    review = owner.tracked(job.id).operation(current)
    review.decide(review.read(), False)
    current = "second"
    assert call() == "waiting"
    review = owner.tracked(job.id).operation(current)
    review.decide(review.read(), True)
    assert call() == "applied" and log.read_text() == generation
    ticket.write_text(json.dumps({"session": session, "generation": generation}))
else:
    current = "second"
    assert call("check_receipt") == "applied" and call() == "applied"
    assert log.read_text() == generation
    job.finish()
host.dispose()
print("Gateway SessionStore and native tool handler:", phase)
