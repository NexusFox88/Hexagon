# Recover a Run from a Microsoft Agent Framework executor

A returns worker hands a batch to a remote agent. The service accepts the job. Before the worker can save the Run ID, its process dies. The last workflow checkpoint still has the message that triggered the handoff.

Run this from the example directory with Python 3.12. The workflow and file checkpoints are real. SQLite stands in for the remote receiver so the crash is safe to repeat.

```sh
python -m pip install agent-framework-core==1.29.0
python replay.py
python test_dispatch.py
```

The first worker uses a new request key on every attempt and produces two jobs. The second uses the same customer batch ID and gets the original job back. Both workers exit with code 71 immediately after the database commit. The parent restarts the workflow in a separate process.

## Connect an existing Hexagon session

Install the [released Python SDK](../../../sdk/release/0.3.0.sha256) in the same environment.

```sh
python -m pip install https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon_agent_sdk-0.3.0-py3-none-any.whl
```

Keep the authorized session, request ID and original instruction in your application's job record. The worker needs a private checkpoint directory per tenant and batch, one active writer, and access to the same control plane across restarts. Only load checkpoints written by your own workers.

```python
from pathlib import Path

from hexagon import Hexagon
from dispatch import Assignment, execute


async def submit_batch(private_dir, job, *, resume=False):
    plane = Hexagon.local()
    task = Assignment(job.session_id, job.batch_id, job.instruction)
    return await execute(Path(private_dir), plane, task, resume=resume)
```

After a crash, call the same function with `resume=True`. A checkpoint before dispatch can repeat the call to `submit`. The unchanged key lets the control plane return the existing Run. A checkpoint after dispatch contains the receipt, so a second restart can recover it without calling the service. The executor rejects a changed session, request ID or instruction.

Use `plane.run(run_id)` to check the outcome. A receipt only establishes acceptance. Check the terminal state and validate the actual payload or artifact before marking an order complete. Payments and other side effects inside a Run still need their own reconciliation.

See [how the framework restores checkpoints](https://learn.microsoft.com/en-us/agent-framework/workflows/checkpoints) and the [verification notes](../../../testing/evidence/2026-12-31-executor-recovery.md).
