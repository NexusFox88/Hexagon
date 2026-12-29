# Hexagon for Python

Track a job your application already runs. If the browser closes, another client can reopen the same run and read the events it missed.

Install the client with Python 3.10 or later.

```sh
python -m pip install hexagon-agent-sdk
```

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
