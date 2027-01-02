# Hexagon for Node.js and React Native

Give an existing agent a durable task history. A worker can write events in Python and a separate Node.js process can replay them from a saved run ID.

```sh
npm install hexagon-agent-sdk
```

## Keep a history in this process

With Node 22.19+ save this as `local.mjs`. No account or service is needed.

```js
import { Hexagon } from 'hexagon-agent-sdk';

const hx = Hexagon.embedded('history.db');
const job = hx.track('reports', 'july');
job.emit('first', 'report.ready');
console.log(job.replay());
hx.close();
```

Run it twice. The same source ID produces one event. See the
[embedded guide](https://github.com/NexusFox88/Hexagon/blob/sdk-v0.6.0/docs/embedded.md)
for passive observation, tool receipts and data ownership.

## Share history with other machines

The main entry is an ES module for Node.js 20 or later. Use Node.js 22.19 or later for the built-in SQLite viewer. Start a [Hexagon control plane](https://github.com/NexusFox88/Hexagon/blob/main/docs/local-installation.md) and save this example as `job.mjs`.

```js
import { randomUUID } from 'node:crypto';
import { Hexagon } from 'hexagon-agent-sdk';

const client = await Hexagon.local();
const job = await client.track('counter', randomUUID());
console.log(job.id);
await job.emit('count', 'counter.ready', { rows: 2 });
await job.finish();
```

Open the job from another process with `await client.tracked(runId)`. Iterate over `job.watch(privateCachePath)` on that handle. Each replay includes the saved rows. Replace the displayed list or deduplicate by event ID.

For a hosted service, construct `new Hexagon(baseUrl, token)` on the backend. On the phone import `mobileTimeline` from `hexagon-agent-sdk/mobile` and fetch pages through an authenticated application endpoint. Keep the token on the backend.

The trusted workstation helper for Git delivery needs the matching Python SDK. Ordinary event tracking and mobile recovery do not require Python.

[Integration guide](https://github.com/NexusFox88/Hexagon/blob/main/docs/agent-sdk.md) · [Source](https://github.com/NexusFox88/Hexagon) · [Security](https://github.com/NexusFox88/Hexagon/security/policy)

### Interrupted tools and slow readers

Call `job.operation(id).recover(intent, lookup)` with a read-only receipt lookup.
An empty lookup returns an unknown outcome. Keep the original operation ID.
Use `job.replay(after)` for a finite catch-up from the last event saved by this reader.
See the [recovery guide](https://github.com/NexusFox88/Hexagon/blob/sdk-v0.6.0/docs/operation-recovery.md).


### Guard a write

Use a stable authorization ID for each action. Let the host check permission at the destination and store the original reply with the grant. On reentry only the receipt lookup runs.

```ts
const result = await job.effect("order_42", {
  intent: "revision_1", authorize: canSubmit, execute: placeOrder, lookup: readReceipt
});
if (result.outcome === "applied") console.log(result.reply);
```


Keep the same IDs after a timeout. Hold unknown outcomes for reconciliation. See [the callback contract and six examples](https://github.com/NexusFox88/Hexagon/blob/sdk-v0.6.0/docs/effect-recipes/README.md).
