"""Replay synthetic branch and tool payloads against a real Hexagon server."""
from pathlib import Path
from uuid import uuid4
import json
import sys
from hexagon import Hexagon
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "examples/integrations/tools"))
from workflow import write, resume_batch, key

cfg = json.loads(Path(sys.argv[1]).read_text())
client = Hexagon(cfg["base"],cfg["token"])
job = client.track("batch", str(uuid4()))
rows = []


def execute(grant):
    proof = dict(receipt_id=str(uuid4()),stop_id=str(uuid4()),outcome="applied")
    rows.append(proof)
    return proof


first = write(job, "left", "1", "same", execute)
reopened = client.tracked(job.id)
assert write(reopened, "left", "1", "same", execute) == first and len(rows) == 1
requests = [("lookup", "order", "v1"), ("write", "1", "same")]
assert resume_batch(reopened,"left",requests,str) == ["order",rows[0]["receipt_id"]]
assert resume_batch(reopened,"right",requests,str) is None
pending = reopened.operation(key("right","1")).claim(key("same"))
assert resume_batch(reopened,"right",requests,str) is None
assert write(reopened,"right","1","same",execute)["state"]=="active"
assert len(rows)==1
reopened.operation(key("right","1")).resolve(pending,outcome="not_applied",
    stop_id=str(uuid4()),receipt_id=str(uuid4()))
write(reopened, "left", "2", "same", execute)
assert len(rows)==2
reopened.finish("failed")
print("Branch isolation, safe reads, pending write, new customer intent and replay passed.")
