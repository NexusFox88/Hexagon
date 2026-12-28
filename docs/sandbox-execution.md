# Sandbox execution is the default data plane

## Architectural rule

Ordinary Agent execution closes its model/tool loop inside the selected Sandbox. On a local control plane, [BoxLite](boxlite.md) can run the same Runtime and Pi in a Linux microVM on the host. The control plane configures, schedules and manages resources; it is not a mandatory hop for every model or ordinary tool request. Losing the control plane must not stop an already started, noninteractive computation within the provider's resource lifetime. Observability is asynchronous: Runtime persists events/results and the control plane fetches them when connected.

This does not promise execution after provider expiry, destruction of the only workspace, arbitrary process loss, or indefinite offline storage. Provider lifecycle limits remain authoritative.

## Tool execution contract

Each Tool Connection has `execution`:

```json
{"location":"sandbox","credential_mode":"sandbox"}
```

New tool connections default to `location: sandbox` and `credential_mode: provider_native`. This safe default does not authorize exporting credentials. Anonymous remote MCP can run without credentials. Authenticated tools currently require explicit `credential_mode: sandbox`; provider-native tool credential injection is not integrated and is rejected at Session preflight. Model native injection is a separate capability and does not imply native Tool isolation.

The shared SaaS, HTTP JSON and remote MCP adapter code is bundled into the Sandbox Runtime. It requires Node.js 22.19 or newer. The Worker reuses a compatible guest Node or prepares a private Node 22.23.4 executable from the official archive, verified against a pinned SHA-256, before starting the invocation. It selects the official x64 musl build on Alpine instead of a glibc executable; unknown platforms fail explicitly. This does not replace the Harness runtime. A restricted image/network that cannot supply this runtime fails before execution; no control-plane fallback is used. Harnesses keep using their existing local tool bridge; it calls the Runtime on Sandbox localhost. The Runtime validates operations/arguments using the shared adapters, executes the request, persists the result and returns it locally. It does not poll or call the control plane. The control-plane Worker does not fetch broker mailboxes for invocations containing only Sandbox tools.

Guest delivery exposes the tool credential to guest code. It does not provide per-operation isolation from untrusted guest code; upstream account scopes remain essential. OAuth exports only the access token, never its refresh token. Expired authorization blocks a new invocation; there is no reverse token-refresh callback. A token expiring during execution produces a tool error and requires subsequent authorization/recovery.

Existing connections migrate to `location: control_plane` and keep their existing credential boundary. Existing Sessions retain pinned execution policy. Moving a connection requires an explicit update and revalidation; create a new Session for the new policy. No old credential is silently exported.

## Explicit control-plane exception

```json
{"location":"control_plane","credential_mode":"provider_native"}
```

Use for enterprise-private endpoints, control-plane-only credentials, or per-call approval. This uses the existing Worker-initiated mailbox and ToolBroker. It requires an online control plane but no reverse network ingress. In this location the credential mode does not assert provider-native isolation; credentials remain in control-plane execution.

Sandbox tools requiring per-call approval are rejected before execution. We do not silently remove approval or route the call back to the control plane. Long human waits do not yet support arbitrary mid-call suspension/recreation across Harness/Provider combinations; broker mode retains its current active execution dependency.

## Lifecycle contract

Session history and pending work are durable control-plane state. Sandbox compute is separate. Existing automatic pause/wake operates at task boundaries; its metadata explicitly reports `task_boundary_only: true` and `in_flight_suspend: false`. A short model/tool network wait remains active computation. Provider pause support alone does not certify suspension of an arbitrary in-flight Harness call.

Control-plane-managed idle pause runs only while the control plane is online. An offline control plane cannot promise immediate compute release after the remote task finishes; provider-native standby and resource expiry still apply. Reconnect before provider expiry/destruction to import results that exist only in Runtime. Durable control-plane retention begins after import, not at remote completion. This matrix verifies disconnection within the allocated resource lifetime, not unlimited offline retention.

Memory-preserving pause and filesystem checkpoint/recreation are distinct. Do not release an in-flight workspace until the pending call and its supported continuation are durable. This change does not implement a generic workflow engine or advertise universal mid-call recovery.

## Security, revocation and observability

Bindings are tenant checked, pinned at Session creation and rechecked before a new invocation. Disabled/changed connections and disabled managed secrets cannot be exported to new invocations. Revoking a Sandbox tool binding prevents future invocation delivery, but cannot revoke a credential already in guest memory. Rotate/revoke at the upstream service for that boundary. Control-plane exceptions still validate before dispatch; already sent external side effects cannot be retracted.

Local tool call IDs and results are persisted in Runtime. Repeated reads of the same call do not redispatch it. An executing call surviving a supervisor crash is not automatically replayed. Unknown external outcomes are reported, not blindly retried. A returned error does not establish that an external write did not happen.

Runtime emits local tool start/completion events. Completed calls are imported into the existing tool usage projection on reconnect. These are guest-origin reports, not a tamper-proof external audit. Arguments are not added to the imported usage projection. Results can contain sensitive business data and are part of Agent context.

## Acceptance

- Real Python and TypeScript calls using cloud Sandboxes and real model/tool endpoints.
- Terminate the managed control-plane process group after invocation launch; make no observer requests for 120 seconds and require durable Tool completion and Harness exit before reattachment. Restart the control plane afterward.
- Restore control plane and retrieve the same result and tool history without replaying the tool.
- Existing control-plane connections retain their credentials and authorization checks.
- Guest delivery requires explicit configuration; unsupported native Tool isolation and per-call approval reject before execution.
- Deterministic local Runtime/HTTP test proves tool completion and deduplication without any broker consumer.
- All cloud resource IDs and cleanup outcomes stay in private evidence. No unexecuted combination is marked verified.
