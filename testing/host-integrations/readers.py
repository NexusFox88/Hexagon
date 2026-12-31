"""Offline LangWatch attribute mapping and DeepEval call counts."""
import json
import sys
from pathlib import Path
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "examples/integrations/readers"))
from evaluate import check
from spans import export

provider = TracerProvider()
sink = InMemorySpanExporter()
provider.add_span_processor(SimpleSpanProcessor(sink))
tracer = provider.get_tracer("receipt-test")
a, b, unknown, empty = json.loads(Path(sys.argv[1]).read_text())
assert check(a, ["write", "write"])
assert not check(a, ["write"])
assert check(b, ["write"])
assert check(unknown, []) is None
assert check(empty, [])
export(tracer, a)
span, = sink.get_finished_spans()
assert len(span.events) == 2
assert span.attributes["langwatch.session.id"] == a["session"]
assert span.attributes["hexagon.parent"] == a["parent"]
assert "private-canary" not in str(span.attributes)
print("LangWatch attributes and DeepEval checks passed without inference or network export.")

from outbox import Outbox
from tempfile import TemporaryDirectory
from uuid import uuid4

with TemporaryDirectory() as tmp:
    file = Path(tmp) / "outbox.sqlite"
    store = Outbox(file)
    ref, action = store.reserve("team", "1", a)
    assert action == "send"
    store.db.close()  # The receiver returned HTTP 200 but no durable receipt.
    store = Outbox(file)
    assert store.reserve("team", "1", a) == (ref, "reconcile")
    try:
        store.confirm("other", ref, str(uuid4()))
    except ValueError:
        pass
    else:
        raise AssertionError("Wrong owner")
    store.confirm("team", ref, str(uuid4()))
    assert store.reserve("team", "1", a) == (ref, "confirmed")
    store.db.close()
print("A transport acknowledgement did not mark the export durable.")
