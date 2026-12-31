# Recover a Binex task after the worker exits

A returns batch contains two copies of R1. The agent should count it once,
ignore pending and denied returns, and hand the next Binex node a JSON object
containing 3,275 cents. Kill the Binex worker while the agent is running, then
run the same workflow again. Both submissions should point to one Hexagon run.

This optional entry point works with Binex 0.11.4 and the Hexagon Python SDK
0.3.0. Use a trusted workflow and a dedicated session on your local Hexagon
control plane. The session runs in a cloud sandbox. Binex never needs the
sandbox or model provider keys.

## Run the example

From this directory in a Python 3.11+ environment, run `python -m pip install .`.
The plugin pins the SDK wheel and its SHA-256 digest from the
[GitHub release](https://github.com/NexusFox88/Hexagon/releases/tag/sdk-v0.3.0).
Set `SANDBOX_CONNECTION_ID` and `MODEL_CONNECTION_ID` to existing, enabled
connection IDs from your console. The example uses Pi and a Messages endpoint.

```sh
set -e
HEXAGON_BINEX_SESSION_ID=$(python - <<'PY'
import os
from pathlib import Path
from hexagon import Hexagon

api = Hexagon.local()
session = api.create_session(
    name="Returns batch 71",
    sandbox_connection_id=os.environ["SANDBOX_CONNECTION_ID"],
    model_connection_id=os.environ["MODEL_CONNECTION_ID"],
    credential_mode="sandbox",
    harness={"id": "pi", "version": "1.5.2"},
    resources={"timeout_seconds": 600},
    output_schema={
        "type": "object", "required": ["approved_cents"], "additionalProperties": False,
        "properties": {"approved_cents": {"type": "integer", "minimum": 0}},
    },
)
try:
    api.upload(session["id"], {"returns.csv": Path("returns.csv").read_bytes()})
except Exception:
    api.close(session["id"])
    raise
print(session["id"])
PY
)
export HEXAGON_BINEX_SESSION_ID
binex run reconcile.yaml --json --verbose
```

Look for `{"approved_cents": 3275}` in the receipt. Run the last command again
in the same shell to reattach. Each Binex execution gets a fresh artifact ID.
The source run ID is in the first artifact's `metadata.hexagon_run_id`. You
can also check the downloaded file against the expected total before closing
the session.

```sh
python - <<'PY'
import json
import os
from hexagon import Hexagon

api = Hexagon.local()
sid = os.environ["HEXAGON_BINEX_SESSION_ID"]
try:
    run, = api.request("GET", f"/sessions/{sid}/runs")["runs"]
    print(run["id"], run["state"])
    report, = [a for a in api.artifacts(run["id"])["artifacts"]
               if a["name"] == "approved-total.json"]
    assert json.loads(api.download_artifact(report["id"])) == {"approved_cents": 3275}
finally:
    api.close(sid)
PY
unset HEXAGON_BINEX_SESSION_ID
```

## Adapt a node

- Give each logical request a unique URI, e.g. `hexagon://returns-batch-71-r1`.
  Reuse that URI **and session** after a lost acknowledgement. The server
  rejects a different prompt under the same key. File changes are invisible
  to the key. Use a fresh revision for new input files, a new batch, or a
  deliberate rerun. Reserve this pattern for single operations outside loops.
- Supply instructions in `system_prompt`. Literal inputs and complete upstream
  artifacts travel as JSON. Keep sensitive data out of prompts and workflow
  files. Only use workflows you trust with the current operator's access.
- Set a positive `deadline_ms`. A client deadline stops polling. Check the
  existing run in Hexagon to approve or cancel work. Session cleanup belongs
  to the operator.
- The node emits one `result`. Use `config.result: structured` with a session
  output schema to require validated data. Omit the config for text.
  A schema check covers shape and types. Verify the business value separately.
  Session tools, approvals and costs stay in Hexagon.

For offline checks, run `python -m unittest discover -s tests` after installation.
