# Credential delivery change

See [the current contract](../docs/secret-management.md). New Sessions default to `credential_mode: "provider_native"`; unsupported adapters reject it. Explicitly choose `"sandbox"` to allow the model key inside guest code. There is no reverse credential proxy or grant API. Non-empty protected HTTP `connections` bindings are retired; use tools. Examples below explicitly opt into guest model credential delivery; use `provider_native` only with a supporting Sandbox connector.

# Hexagon clients

For the complete user journey, start with [your first Session](../docs/product/en/start/first-session.md). The canonical method references are [Python](../docs/product/en/reference/python.md) and [TypeScript](../docs/product/en/reference/typescript.md); this file retains SDK packaging and local identity notes.

Both clients use the same authenticated HTTP API. A Session created in either language can be queried and continued in the other. The server owns execution; disconnecting a client does not cancel a Run.

Create sessions directly after configuring Sandbox and model connections in Console. `tools` optionally maps binding names to authorized Tool connection IDs; `env` / `variables` provide ordinary Sandbox environment values. No Agent resource is required. Ordinary model and Tool requests run inside Sandbox and do not require an inbound route to the control plane. Python uses a 90-second default request timeout to cover cold startup. For reusable versioned definitions, `agent_id` remains an alternative to `harness`; do not pass both.

## Execution and result contracts

Optional `output_schema` is shared by direct Sessions and saved Agent definitions.
Check both Run state and `output.validation.status`; a completed task can have an
invalid answer format. Preserve the same idempotency key after a lost response.
See [execution contracts](../docs/execution-result-contract.md) for bounded schemas,
identity separation, extraction provenance, scoped preflight evidence and recovery.

## Lost the reply to a Run submission?

Persist the Session ID, input, origin and a fresh idempotency key before calling `submit`. If the connection drops before the Run ID arrives, ask the control plane whether it has a receipt. The current source server supports this read with the published 0.5.0 clients.

```python
from urllib.parse import quote

receipt = client.request("GET", f"/sessions/{quote(session_id, safe='')}/submission",
                         headers={"Idempotency-Key": key})
run = client.run(receipt["id"])
```

```typescript
const receipt = await client.request("GET", "/sessions/" + encodeURIComponent(sessionId) + "/submission",
  undefined, { "Idempotency-Key": key });
const run = await client.run(receipt.id);
```

Only use this result after checking the caller owns the business task and the returned Session, Run, input and origin match the original request. Enforce those checks on your backend. The key identifies one submission within one tenant and Session. The receipt contains only `id` and `session_id`. Check Run state separately.

A missing receipt, an unavailable server or an older control plane without this route leaves the outcome unknown. Keep the original intent and inspect the Session. Do not create a replacement task on that evidence. Without a Session ID, investigate Session creation first.

## Local identity

Open the local Console to connect automatically. No owner-file copying, application-token creation or token environment variable is required. The browser receives a process-local session credential, never the owner token on disk. Only a same-origin page on an explicitly loopback-bound local server can bootstrap; hosted and network-bound deployments retain explicit authentication.

`Hexagon.local()` in Python and `await Hexagon.local()` in TypeScript discover a private descriptor in `HEXAGON_DATA_DIR`, the current project's `.local/control-plane`, or the user's `~/.hexagon/local.json` pointer. For multiple workspaces, use `data_directory=...` (Python) or `{dataDirectory: ...}` (TypeScript). The descriptor is written on service start, including custom ports; SDKs reject remote endpoints and credentials readable by other OS users. Local discovery reads credentials internally and does not create a remote account or new application token. `HEXAGON_LOCAL_DISCOVERY_FILE` selects an alternative discovery pointer.

For hosted or remote access, retain the explicit constructor: `Hexagon(base_url, token)` in Python or `new Hexagon(baseUrl, token)` in TypeScript. Local identity must never be used for a remote URL. Stop the local service to end its browser sessions; a restarted service creates a fresh browser credential and Console reconnects automatically.

## TypeScript

Build locally with `npm --prefix sdk/typescript run build`. Local `npm pack` automatically rebuilds the archive contents through `prepack`. Import from the built `sdk/typescript/dist/index.js`, or use the source with a TypeScript runner during development.

```ts
import { Hexagon } from './sdk/typescript/dist/index.js';

const client = await Hexagon.local();
const session = await client.createSession({
  harness: { id: 'pi', version: '1.5.2' },
  sandbox_connection_id: sandboxConnectionId,
  model_connection_id: modelConnectionId,
  credential_mode: 'sandbox',
});
await client.upload(session.id, [
  { path: 'hello.py', content_base64: Buffer.from('print("hello")\n').toString('base64') },
]);
const run = await client.submit(session.id, 'Inspect hello.py and explain it.', 'request-001');
let cursor = '0';
for await (const event of client.stream(run.id, cursor)) {
  if (event.id) cursor = event.id;
  console.log(event.type, event.data);
}
console.log((await client.run(run.id)).output);
```

Persist `cursor` in your application if it needs reconnection. Call `stream(run.id, cursor)` again after a transport failure; do not submit a new task to reconnect. An AbortSignal can be passed to `stream`. Explicitly call `cancel(run.id)` to request cancellation.

## Python

Install locally with `python3 -m pip install -e sdk/python`, or set `PYTHONPATH=sdk/python` during development. The client uses Python's standard library and requires Python 3.10 or later.

```python
import os
from hexagon import Hexagon

client = Hexagon.local()
session = client.create_session(
    harness={'id': 'pi', 'version': '1.5.2'},
    sandbox_connection_id=sandbox_connection_id,
    model_connection_id=model_connection_id,
    credential_mode='sandbox',
)
client.upload(session['id'], {'hello.py': b'print("hello")\n'})
run = client.submit(session['id'], 'Inspect hello.py and explain it.', 'request-001')
cursor = '0'
for event in client.stream(run['id'], cursor):
    cursor = event.get('id', cursor)
    print(event['type'], event['data'])
print(client.run(run['id'])['output'])
```

The clients also expose connection configuration/validation, Agent creation, paginated events, approval decisions, cancellation and Session close. No automatic replay of non-idempotent HTTP operations is performed. Reuse the original idempotency key and input when retrying a Run submission.

The [autonomous execution matrix](../testing/autonomous-execution-matrix.md) records current real cloud results by Sandbox, Harness and SDK. Historical Web and proxy journeys are not certification of the current execution topology. SDK protocol tests verify interoperability; installed-package tests verify distributed files. Method availability alone is not proof of a complete workflow.

## Downloading Run artifacts

Ask the agent to save deliverables in its Run artifact directory. The harness receives the exact directory (`artifacts/<run-id>/` within the workspace). The worker exports it after the harness exits and before the Run completes. Each Run has its own immutable export snapshot; later follow-ups cannot overwrite earlier downloads.

```ts
const { artifacts } = await client.artifacts(run.id);
for (const artifact of artifacts) {
  const bytes = await client.downloadArtifact(artifact.id); // Uint8Array
  // Use a caller-chosen destination rather than trusting a remote file path.
}
await client.close(session.id);
// artifacts() and downloadArtifact() remain available after close.
```

```python
artifacts = client.artifacts(run['id'])['artifacts']
for artifact in artifacts:
    data = client.download_artifact(artifact['id'])  # bytes
client.close(session['id'])
# Downloaded artifacts remain in control-plane storage after sandbox deletion.
```

Artifact metadata includes name, size, SHA-256, Session and Run IDs. Downloads require the same tenant authentication as Runs. Limits are currently 64 files, 4 MiB per file and 8 MiB per Run export; symbolic links and non-regular files are rejected. Exceeding export limits fails the Run visibly instead of silently dropping deliverables. Content is retained in PostgreSQL for the local MVP; sandbox cleanup does not delete it.

## Web previews

Start an HTTP service in the Session sandbox, then create a short-lived preview grant:

```ts
const preview = await client.createPreview(session.id, 3000, 600);
// Open preview.url in a browser. Its ticket is an access credential.
await client.revokePreview(preview.id);
```

```python
preview = client.create_preview(session['id'], port=3000, ttl_seconds=600)
# Open preview['url'] in a browser; do not publish the access ticket.
client.revoke_preview(preview['id'])
```

The default local preview listener is port 8788. Every grant has a distinct `<id>.localhost` origin, separate from Console; its entry ticket becomes a host-only HttpOnly cookie and is removed from the address bar. Provider traffic credentials stay on the server. Each request checks expiry, revocation and Session state. Closing the Session invalidates its grants. Supported app ports are 3000–8999 except Runtime management port 8765; lifetime is 30–3600 seconds.

Current preview support covers HTTP pages, assets and forms/API requests within that preview origin. WebSocket upgrades, upstream app cookies, arbitrary external redirects and external browser resources are not supported yet. These are explicit capability limits, not silently advertised as working. For hosted control planes, configure a dedicated preview domain with wildcard routing/TLS; do not colocate preview content with the Console origin.

## Register a custom Harness

TypeScript: `await client.registerHarness(package)`; Python: `client.register_harness(**package)`. Both call `POST /v1/harness-packages`. Registration is tenant-scoped and idempotent for identical content; a changed existing version is rejected. Use the returned id/version in the AgentDefinition. See [package format and runtime protocol](../docs/custom-harnesses.md).

## Uncertain Tool outcomes

The following broker reconciliation and per-call authorization methods apply only to Tools explicitly configured with `execution.location: "control_plane"`. Sandbox-local Tools do not wait for this broker or support interactive per-call authorization. Their events and durable results are imported on reconnect; an interrupted external write still requires investigation before retry.

Use `toolCalls(run)` / `tool_calls(run)` to inspect a remote operation whose outcome is unknown. After externally verifying it, use `resolveToolCall(run, call, resolution)` / `resolve_tool_call(run, call, **resolution)` to deliver the verified result to the original task without repeating the remote request. See [reconciliation protocol](../docs/tool-reconciliation.md) for request hashes, audit evidence, errors and limits.

When a Tool call is waiting for credentials, callers may refuse that invocation using `denyToolAuthorization(run, call, requestHash)` / `deny_tool_authorization(run, call, request_hash)`. Obtain its ID and request hash from `toolCalls` / `tool_calls`. The API is `POST /runs/:id/tool-calls/:call/deny-authorization` with `{ "request_hash": "..." }`. Console exposes the same operation in the waiting Run's Fleet details.

The original Harness receives an error result with code `tool_authorization_denied`; the Run can continue and explain the limitation. This does not cancel the Run, revoke a connection, or forbid a later distinct invocation. Retrying the same refusal returns its recorded result, including after Run termination, without restarting the Run. A mismatched hash, non-pending call, cancelled Run or in-flight broker operation is rejected. After an authentication failure, refusal prevents further requests; it does not undo an earlier request.

## Custom environment variables

Pass `env` to `createAgent` / `create_agent` for reusable defaults, and to `createSession` / `create_session` for per-Session overrides. Both use the same API fields on `POST /v1/agents` and `POST /v1/sessions`.

```ts
const agent = await client.createAgent({
  name: 'Research agent',
  harness: { id: 'pi', version: '1.5.2' },
  env: { APP_MODE: 'research' },
});
const session = await client.createSession({
  agent_id: agent.id,
  sandbox_connection_id: sandboxConnectionId,
  model_connection_id: modelConnectionId,
  credential_mode: 'sandbox',
  env: { APP_MODE: 'evaluation' },
});
// session.env_names contains APP_MODE; values are not returned.
```

```python
agent = client.create_agent(
    name='Research agent',
    harness={'id': 'pi', 'version': '1.5.2'},
    env={'APP_MODE': 'research'},
)
session = client.create_session(
    agent_id=agent['id'],
    sandbox_connection_id=sandbox_connection_id,
    model_connection_id=model_connection_id,
    credential_mode='sandbox',
    env={'APP_MODE': 'evaluation'},
)
```

The merged map is frozen at Session creation and used for Harness installation, every Run in that Session, and child processes launched by the agent. It is independent of the Sandbox vendor. Model and Sandbox connections still use their dedicated configuration; their credentials are not automatically copied into this map. Provider image builds, VM boot services and unrelated processes are outside its scope. Console exposes ordinary variables in Session initialization and API Playground; secret references use the separate credential configuration.

Values are encrypted in control-plane storage and omitted from create/get/list responses; `env_names` lists names only. No host environment is forwarded implicitly. Use string values, including empty strings; no shell expansion occurs. Maximum: 64 variables, 128-character identifier names, 16,384 string code units per value, 64 KiB UTF-8 JSON total. NUL is rejected. Platform prefixes `HEXAGON_`, `OPENCODE_`, `PI_` and names `PORT`, `NODE_OPTIONS`, `PYTHONPATH`, `PYTHONHOME`, `LD_PRELOAD`, `LD_LIBRARY_PATH` are reserved. An invalid map produces `invalid_request` before provisioning. To change the map, create a new Session. Injected secrets are readable by the agent; do not ask it to print them or export them as artifacts.


### Sandbox-local tools

Tool execution belongs to the Connection and is pinned by new Sessions. Select it explicitly when onboarding an authenticated tool:

```python
tool = client.create_connection(
    kind="tool", provider="exa", name="Search",
    credential=os.environ["EXA_API_KEY"], config={"operations": ["search"]},
    execution={"location": "sandbox", "credential_mode": "sandbox"},
)
```

```typescript
const tool = await client.createConnection({
  kind: "tool", provider: "exa", name: "Search",
  credential: process.env.EXA_API_KEY, config: {operations: ["search"]},
  execution: {location: "sandbox", credential_mode: "sandbox"},
});
```

Verify and enable the connection, then bind its ID in `createSession({tools: {search: tool.id}, ...})` / `create_session(tools={"search": tool["id"]}, ...)`. Guest credential delivery means guest code can read the credential. Native tool isolation is not currently integrated. Select `execution.location: "control_plane"` explicitly for enterprise-private tools and per-call approval; these require the control plane online. Existing connections retain that legacy execution location until explicitly migrated. See `docs/sandbox-execution.md`.
