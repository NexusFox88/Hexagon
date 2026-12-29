# Hexagon for Node.js and React Native

Give an existing agent a durable task history. A worker can write events in Python and a separate Node.js process can replay them from a saved run ID.

```sh
npm install hexagon-agent-sdk
```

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
