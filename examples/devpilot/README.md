# Resume an existing DevPilot task

A phone can go offline while ReAct or Claude Code edits the project. The DevPilot backend owns the work. Hexagon stores a timeline of event types. Reopen that timeline with the saved run ID when the phone reconnects.

This adapter targets [DevPilot at aecb25d](https://github.com/itsmeavanish/Neo--DevPilot-Agent/tree/aecb25dd44221dd1df0abdf38ee41ca1ca1864bb). Use it on a private, single-operator installation. Every holder of the DevPilot admin key shares access. For a multi-user service, persist an owner for each job and enforce ownership on all reads and writes before enabling the routes.

## Backend

Install the [Python SDK](../../docs/agent-sdk.md#install-sdk-020) in the DevPilot environment. Start the matching Hexagon control plane. Copy [bridge.py](bridge.py) to `src/jarvis/hexagon_bridge.py`. Add this block inside `create_app()` before it returns the app.

```python
import os
from uuid import UUID
from hexagon import Hexagon
from jarvis.hexagon_bridge import install

install(
    app,
    Hexagon.local(data_directory=os.environ["HEXAGON_DATA_DIR"]),
    instance=UUID(os.environ["HEXAGON_INSTANCE_ID"]),
    binding_key=bytes.fromhex(os.environ["HEXAGON_BINDING_KEY"]),
)
```

Point `HEXAGON_DATA_DIR` at your local control plane's private data directory. Assign one UUID per installation. Store a random 32-byte key as hex in the backend secret store. Keep both values stable across restarts and workers. For a hosted control plane, pass a server-side client authenticated with a dedicated application token. Keep credentials off the phone.

## Phone

Install the [Node package](../../docs/agent-sdk.md#install-sdk-020) in `Frontend`. Copy [hexagon.ts](hexagon.ts) to `Frontend/lib/hexagon.ts`. Connect the existing authenticated transport in `Frontend/lib/api.ts`.

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { trackedTasks } from './hexagon';

export const jobs = trackedTasks({ get: apiGet, post: apiPost, server: getApiUrl }, AsyncStorage);
```

Save a fresh UUID with the original task payload before submitting. Pass the same payload the upstream handler expects. Use `'claude'` for Claude Code.

```ts
const { run } = await jobs.start('react', task.id, task.payload);
await saveRunId(task.id, run);
const snapshot = await jobs.view(operator.id, run).resume();
```

Use your own persistent `saveRunId` and your authenticated operator ID. On reconnect call only the last line with the stored run ID. Render the returned snapshot and refresh while `terminal` is false. Keep each account's storage private. The timeline contains event IDs and types. DevPilot keeps prompts, file contents and tool output.

If the initial response is lost, repeat the exact submission with the original UUID. Changed inputs return 409. If the backend worker dies after claiming a task, inspect the upstream session and workspace before taking any further action. This example keeps workers in process. An unfinished claim needs reconciliation and never grants permission to execute twice.

[Run the integration checks](../../testing/devpilot_live/README.md) · [Observed results](../../testing/evidence/2026-12-29-sdk-release.md)
