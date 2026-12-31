# Did the prompt fix duplicate refunds?

A batch contains two copies of a 2,400-cent refund and a separate 875-cent refund. The original instruction counts all three rows. The proposed change counts each return ID once. A second batch checks whether the new rule accidentally drops two different refunds for the same amount.

Run each instruction on the same CSV in a fresh Hexagon session. Kitaru stores the exact structured result, reads it back and evaluates it against an answer that the agent never sees. All rows are synthetic.

| Case | Original instruction | Count each ID once | Expected cents |
| --- | ---: | ---: | ---: |
| Duplicate ID | 5,675 | 3,275 | 3,275 |
| Equal amounts, distinct IDs | 1,900 | 1,900 | 1,900 |

These are [observed results](../../../testing/evidence/2026-12-31-kitaru-returns.md) from four isolated runs with one model. They illustrate what the evaluator catches. Two batches are too small to justify rolling out a prompt.

## Check the contract locally

Use Python 3.12 in a clean environment.

```sh
python -m pip install 'kitaru[worker]==0.31.0' https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon_agent_sdk-0.3.0-py3-none-any.whl
python test_compare.py
python compare.py --help
```

## Run a paid comparison

Use a private Kitaru test project, a configured Kitaru API client and a test agent you control. Each invocation sends the fixture, prompt, external Run ID and structured result to that project. The Hexagon control plane holds the model and sandbox connections.

Provision one session for each case and arm. The following code runs **once** in the trusted host, before handing a case to a worker. Store the returned session ID and a unique request ID in the host's job record along with the case, arm and Kitaru agent ID. If provisioning fails without a receipt, inspect the existing resources before continuing.

```python
from uuid import uuid4

from hexagon import Hexagon
from compare import SCHEMA


def allocate(sandbox_connection_id, model_connection_id):
    session = Hexagon.local().create_session(
        sandbox_connection_id=sandbox_connection_id,
        model_connection_id=model_connection_id,
        credential_mode="sandbox",
        harness={"id": "pi", "version": "1.5.2"},
        resources={"timeout_seconds": 600},
        output_schema=SCHEMA,
    )
    return session["id"], str(uuid4())
```

From the saved record for the first arm, run the following command.

```sh
python compare.py duplicate baseline --session "$SESSION_ID" --request "$REQUEST_ID" --agent "$KITARU_AGENT_ID"
```

Run `duplicate candidate`, `distinct baseline` and `distinct candidate` with their own saved records. One worker owns each record. Keep the model, harness and sandbox settings fixed. After checking the stored score, close each session with `Hexagon.local().close(session_id)` and verify cleanup on the control plane.

## What survives an interruption?

| Boundary | Behavior |
| --- | --- |
| Run accepted, reply lost | Restart with the same session, request, case and arm. The receiver resolves the original key. |
| Polling stops | The default poll budget is 180 seconds between SDK calls. Read the known Run ID. To request cancellation, repeat the command with `--cancel RUN_ID` and check the returned state. Only a terminal state confirms the outcome. |
| Score committed, worker dies | The Run ID supplies the ingest key and external ID. Read the session back and compare the stored score before creating another one. If the server rejects a conflicting or expired key, reconcile by external ID. |
| Output fails validation | Stop before scoring. An invalid result is distinct from a valid answer with the wrong total. |

This example changes the instruction for one fresh task. It leaves production prompts and importer replay settings alone. It uses Kitaru's `call_evaluator` in the worker and stores the result with the session evaluation API. It does not run Kitaru's scheduled experiment pipeline, change models, substitute tools, resume conversations or deploy a winner.
