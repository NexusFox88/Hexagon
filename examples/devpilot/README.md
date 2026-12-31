# Resume an existing DevPilot task

A phone can go offline while ReAct or Claude Code edits the project. The DevPilot backend owns the work. Hexagon stores a timeline of event types. Reopen that timeline with the saved run ID when the phone reconnects.

This adapter targets [DevPilot at 34c8ce6](https://github.com/itsmeavanish/Neo--DevPilot-Agent/tree/34c8ce672734c2388b789c3890e2063e249bcdda). Use it on a private, single-operator installation. Every holder of the DevPilot admin key shares access. For a multi-user service, persist an owner for each job and enforce ownership on all reads and writes before enabling the routes.

## Backend

Install the [Python SDK](../../docs/agent-sdk.md#install-the-sdk) in the DevPilot environment. Start the matching Hexagon control plane. Copy [bridge.py](bridge.py) to `src/jarvis/hexagon_bridge.py`. Add this block inside `create_app()` before it returns the app.

```python
import os

if os.getenv("HEXAGON_INSTANCE_ID"):
    from jarvis.hexagon_bridge import install_local

    install_local(app)
```

Point `HEXAGON_DATA_DIR` at your local control plane's private data directory. Set `HEXAGON_INSTANCE_ID` to one UUID per installation. Store a random 32-byte key as hex in `HEXAGON_BINDING_KEY` in the backend secret store. Keep both values stable across restarts and workers. For a hosted control plane, use `install(app, client, instance=instance_uuid, binding_key=key_bytes)` with a server-side client authenticated using a dedicated application token. Keep credentials off the phone.

## Phone

Install the [Node package](../../docs/agent-sdk.md#install-the-sdk) in `Frontend`. Copy [hexagon.ts](hexagon.ts) to `Frontend/lib/hexagon.ts`. Connect the existing authenticated transport in `Frontend/lib/api.ts`.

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

## An edit landed before the worker stopped

Read `GET /api/v1/mobile/project/hexagon/{run}/recovery` as the owner. If the
last event is a tool call, preserve its `after` value. Do not issue another
command based on the event alone.

1. Fence all writers. Save the supervisor record, including the job and
   checkpoint, under a UUID. A dropped connection cannot prove a worker stopped.
2. Match the operation to a durable receipt from the destination. Save that
   record under another UUID. Only a confirmed rejection establishes
   `not_applied`. A missing receipt leaves the run open.
3. As the trusted admin, POST `after`, `stop_id`, `receipt_id` and `outcome`
   (`applied` or `not_applied`) to `/api/v1/mobile/project/hexagon/{run}/reconcile`.
   The adapter checks the local worker and the cursor. You are responsible for
   verifying both records. A lost reply permits the identical confirmation.
   On 409, stop and read the current state.

An interrupted run ends as `failed`. Its last edit may still be `applied`.
The timeline gives readers an end event without exposing either receipt ID.
This needs SDK 0.2.1 and the corresponding control plane. See the
[worker-exit test](../../testing/evidence/2026-12-31-devpilot-worker-exit.md).

[Run the integration checks](../../testing/devpilot_live/README.md) · [Observed results](../../testing/evidence/2026-12-29-sdk-release.md)
