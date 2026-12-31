# The ticket exists. The worker never saw the reply.

A worker opens a support ticket and dies between the database commit and the tool result. Resume the last Strands checkpoint and the tool can run again. The same problem comes up inside a single PraisonAI workflow when the first call times out.

## Reproduce the duplicate

In this directory, use Python 3.12 and an empty virtual environment.

```sh
python -m pip install 'strands-agents==1.71.0'
python replay.py --baseline
# Baseline 2 ticket(s)
```

[replay.py](replay.py) drives the real Strands event loop with a recorded tool request. It uses a file-backed snapshot, a separate SQLite database for the help desk and four short-lived processes. The second process exits with code 71 just after the insert. The third resumes the same `after_model` checkpoint. Both inserts succeed because this test deliberately gives the help desk no uniqueness constraint. No model account is needed.

## Recover the original ticket

Start a [local control plane](https://docs.hexagon.autos/en/start/install) under your own account. These checks create tracked runs. They do not provision sandboxes.

```sh
python -m pip install 'https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon_agent_sdk-0.3.0-py3-none-any.whl#sha256=a3b94279326e8252302fe8e0c7e155654ff845f6256fa1c87955494b992f8f98'
python replay.py
# Baseline 2 ticket(s)
# Recovered 1 ticket(s)
python verify.py
```

For the retry inside PraisonAI, run the following in a separate environment with the same Hexagon wheel installed.

```sh
python -m pip install 'praisonaiagents==1.13.0'
PRAISONAI_TELEMETRY_DISABLED=true python workflow.py
# Baseline 4 ticket(s)
# Guarded 1 ticket(s)
# Workflow recovered the original ticket
```

[workflow.py](workflow.py) uses an in-memory destination so you can see the effect of each retry. Only the Strands test kills a process.

## Where to put the check

If your destination already accepts an idempotency key, start there. Keep it stable across deliveries of the same request. A fresh UUID inside a retried function defeats that protection.

For a write where you can look up a receipt, [ticket.py](ticket.py) shows the host-side boundary.

1. Authorize the customer request in your application. Bind the tenant, request, named step and immutable revision before exposing a tool. Persist the binding. The demo generates a new job once per test case.
2. Claim the operation before writing. Store its generation alongside the ticket in the same transaction. Return the ticket ID only after the write commits.
3. After a crash, establish that the writer has stopped. The demo reaps the only child and SQLite has no asynchronous queue. For remote work, wait for authoritative termination evidence. A timeout or a local process exit alone cannot establish that.
4. Look up the generation in the correct tenant. Require one receipt matching the job, step, revision and generation. An empty, stale or ambiguous result leaves the operation unresolved. The next tool delivery cannot authorize a second write.

A destination with no way to identify the first write requires manual reconciliation. This pattern cannot make an arbitrary remote effect atomic with a checkpoint.

## Delegate a returns batch

[returns_task.py](returns_task.py) uses the other case. Hexagon already accepts an idempotency key when submitting a run. An application that owns a session can register this tool with Strands.

```python
from strands import Agent
from returns_task import returns_tool

tool = returns_tool(client, session_id, request_id)
agent = Agent(model=model, tools=[tool])
```

Use a dedicated authorized session with an immutable `returns.csv` and an output schema requiring one nonnegative integer, `approved_cents`. Running the tool consumes the configured sandbox and model. Persist the session ID and request ID before dispatch. Reuse both on resume. A different batch needs a new request ID. The tool checks the completed run against the downloaded report before returning a total. The host owns cancellation and session cleanup.

The [test record](../../../testing/evidence/2026-12-31-ticket-recovery.md) separates recorded turns, real tool execution and the remote model run.
