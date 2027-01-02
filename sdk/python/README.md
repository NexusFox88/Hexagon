# Hexagon for Python

Track a job your application already runs. If the browser closes, another client can reopen the same run and read the events it missed.

Install the client with Python 3.10 or later.

```sh
python -m pip install hexagon-agent-sdk
```

## Keep a history in this process

```python
from hexagon import Hexagon

hx = Hexagon.embedded("history.db")
job = hx.track("reports", "july")
job.emit("first", "report.ready")
print(job.replay())
hx.close()
```

Run it twice. The same source ID produces one event. No account or service is needed.
See the [embedded guide](https://github.com/NexusFox88/Hexagon/blob/sdk-v0.6.0/docs/embedded.md)
for passive observation, tool receipts and data ownership.

## Share history with other machines

Start a [Hexagon control plane](https://github.com/NexusFox88/Hexagon/blob/main/docs/local-installation.md) first. This example records a line count without storing the file contents. It needs no model or sandbox account.

```python
from pathlib import Path
from uuid import uuid4
from hexagon import Hexagon

client = Hexagon.local()
job = client.track("line-counter", str(uuid4()))
print(job.id, flush=True)
with Path("input.txt").open("rb") as source:
    count = sum(1 for _ in source)
job.emit("count", "counter.ready", {"rows": count})
job.finish()
```

To resume, call `client.tracked(run_id)` and iterate over `job.watch(private_cache_path)` on the returned job. Use a separate private cache per server, tenant and audience. To record an existing agent stream, use `job.capture(lambda: agent.stream(task))` with a stable ID from your scheduler. Check the executor's final status before calling `finish()`.

For a remote control plane, construct `Hexagon(base_url, token)` on the backend. Keep the token off the phone and out of browser bundles.

[Integration guide](https://github.com/NexusFox88/Hexagon/blob/main/docs/agent-sdk.md) · [Source](https://github.com/NexusFox88/Hexagon) · [Security](https://github.com/NexusFox88/Hexagon/security/policy)

### Interrupted tools and slow readers

Call `job.operation(id).recover(intent, lookup)` with a read-only receipt lookup.
An empty lookup returns an unknown outcome. Keep the original operation ID.
Use `job.replay(after)` for a finite catch-up from the last event saved by this reader.
See the [recovery guide](https://github.com/NexusFox88/Hexagon/blob/sdk-v0.6.0/docs/operation-recovery.md).


### Guard a write

Use a stable authorization ID for each action. Let the host check permission at the destination and store the original reply with the grant. On reentry only the receipt lookup runs.

```python
result = job.effect("order_42", intent="revision_1", authorize=can_submit,
                    execute=place_order, lookup=read_receipt)
if result["outcome"] == "applied":
    print(result["reply"])
```


Keep the same IDs after a timeout. Hold unknown outcomes for reconciliation. See [the callback contract and six examples](https://github.com/NexusFox88/Hexagon/blob/sdk-v0.6.0/docs/effect-recipes/README.md).
