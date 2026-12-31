"""Check whether the coordinator can distinguish the two post-consumption windows."""
import sys, os, sqlite3, signal, json, subprocess, tempfile
from pathlib import Path
from datetime import datetime, timezone
from uuid import uuid4
from hexagon import Hexagon
base=Path(sys.argv[1]).resolve()
config=json.loads(Path(sys.argv[2]).read_text())
client=Hexagon(config['base'],config['token'])
src=base/'agent-governance-python'/'agent-mesh'
sys.path[:0]=[str(src/'src'),str(src/'tests')]
from test_approval_protocol import (single_stage_chain,make_coordinator,make_binding,
    ActionTarget,ApproverKind,ALICE,EntryDecision,ReasonCode)

def run(action, file):
    job=client.track("governance",str(uuid4()))
    op=job.operation("marker")
    chain=single_stage_chain()
    coord=make_coordinator(chain)
    binding=make_binding(target=ActionTarget("append_marker","1",resource="scratch"),parameters={"marker":action})
    _,r=coord.open_request(binding,policy_rule_id="fixture",policy_version="v1",chain_id=chain.chain_id,ttl_seconds=300)
    rid=r.approval_request_id
    coord.submit_entry(rid,stage_index=0,approver_kind=ApproverKind.HUMAN,approver_identity=ALICE,identity_assurance="oidc",decision=EntryDecision.ALLOW)
    def check():
        return coord.validate_for_execution(rid,current_action_digest=binding.digest(),current_policy_version="v1",current_chain_version=chain.version)
    assert check().allowed
    grant=op.claim("append_v1")
    code="""
import sqlite3, os, sys, signal
if sys.argv[2]=='after':
    con=sqlite3.connect(sys.argv[1])
    con.execute('INSERT INTO markers VALUES (?)',(sys.argv[2],))
    con.commit()
os.kill(os.getpid(),signal.SIGKILL)
"""
    proc=subprocess.run([sys.executable,"-I","-c",code,str(file),action],timeout=10)
    assert proc.returncode==-signal.SIGKILL
    verdict=check()
    assert not verdict.allowed and verdict.reason_code==ReasonCode.ALREADY_CONSUMED
    with sqlite3.connect(file) as db:
        count=db.execute('SELECT count(*) FROM markers WHERE kind=?',(action,)).fetchone()[0]
    assert count==int(action=='after')
    # This fixture owns the only writer and observes the authoritative DB after exit.
    # A stale or inaccessible read must leave the operation pending.
    if action!='unavailable':
        op.resolve(grant, outcome="applied" if count else "not_applied",
                   receipt_id=str(uuid4()),stop_id=str(uuid4()))
        job.finish("failed")
    current=client.tracked(job.id).operation("marker").read()["state"]
    assert current=={"before":"not_applied","after":"applied","unavailable":"active"}[action]
    return dict(effect=current,interruption=action,worker='SIGKILL',approval=coord.store.get_request(rid).status.value,
                revalidation=verdict.reason_code,writes=count)

with tempfile.TemporaryDirectory() as d:
    file=Path(d)/'recipient.sqlite'
    with sqlite3.connect(file) as db:db.execute('CREATE TABLE markers(kind TEXT)')
    rows=[run(k,file) for k in ('before','after','unavailable')]
    assert rows[0]['approval']==rows[1]['approval']
    print(json.dumps(dict(at=datetime.now(timezone.utc).isoformat(),results=rows),indent=2))
