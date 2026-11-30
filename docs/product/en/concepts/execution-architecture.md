# Control plane, Runtime, Harness, and Sandbox

Hexagon separates durable task management from cloud process execution. This boundary helps locate failures and keeps Provider-specific operations out of application semantics.

> Version scope: [November 20, 2026 development snapshot](../changelog.md#documentation-snapshot--november-20-2026).

| Layer | Owns | Does not own |
| --- | --- | --- |
| Application / SDK | Business authorization, submission intent, presentation | Proof that a cloud process terminated |
| Control plane | Sessions/Runs, scheduling, cloud operations, credentials, events, artifacts | Agent reasoning steps |
| Sandbox connector | Provider creation, inspection, files, execution, private access, cleanup | Business Session/Run semantics |
| Runtime | Sandbox process supervision, Harness invocation, Tool bridge | Provider account administration |
| Harness | Agent logic, model interaction, tool selection, conversation format | Tenant and approval enforcement |

Console consumes the same control-plane API; it is not an independent execution backend. Closing it does not stop tasks.

```mermaid
sequenceDiagram
  participant App
  participant CP as Control plane
  participant DB as PostgreSQL
  participant Cloud as Sandbox / Runtime
  participant H as Harness
  App->>CP: Submit Run within Session
  CP->>DB: Atomically persist Run and event
  CP-->>App: Run ID
  CP->>Cloud: Prepare resources and invocation
  Cloud->>H: Start / continue Agent
  H-->>Cloud: Events, tool requests, result
  Cloud-->>CP: Execution observations and artifacts
  CP->>DB: Persist state, events, exported bytes
  CP-->>App: Query / stream observations
```

Authorization, approval, and unknown remote outcomes add waiting and reconciliation branches. This diagram does not assume every remote operation returns a response.

## Follow one project task across the boundaries

Suppose your backend asks an Agent to add a filter to an uploaded project, run its tests and export the changed files. Your backend owns the business request and its association with the user. The control plane owns the Session and Run records. The cloud Sandbox holds the working files and processes; Runtime supervises the Harness, which chooses how to perform the task.

```mermaid
flowchart LR
  A[Application backend and Console] -->|Session and Run API| C[Control plane]
  C -->|Durable records and exported artifacts| D[(PostgreSQL)]
  C -->|Provider connector: allocate inspect clean up| S[Cloud Sandbox]
  S --- R[Runtime, Harness and workspace]
  C <-->|Private Runtime API: invocation and observations| R
  R -->|Direct model request| M[Model upstream]
  R -->|Sandbox-local Tool adapter| T[External Tool service]
```

The arrows describe responsibility and data flow, not one listener or one network connection. The control plane initiates private Runtime access. Runtime does not call back to the management API. A Provider connector runs on the control-plane side; it is not an Agent process in the guest.

For this task, a successful model response is only one observation. The Harness must still finish execution; the worker interprets its output and captures exported artifacts before completing the Run. The current artifact implementation stores metadata and bytes in PostgreSQL. Unexported workspace files remain subject to the selected Sandbox's persistence behavior. Closing the Session cleans up cloud resources while retained Run records and exported artifacts remain queryable.

## Two deployment locations, the same execution boundary

### Local control plane

```mermaid
flowchart LR
  subgraph Local[Developer machine]
    A[Application backend or Console] --> C[Local control plane and PostgreSQL]
  end
  C -->|Provider API and private Runtime access| S[Cloud Sandbox with Runtime and Harness]
  S -->|Direct model and Tool calls| U[External services]
```

Local SDK discovery identifies the workspace endpoint automatically. The guest runs in the cloud and does not need an inbound route to the developer machine. Started autonomous invocations continue within the provider resource lifetime when the control plane stops; dispatch, reconciliation and result ingestion resume when it reconnects.

### Hosted control plane

```mermaid
flowchart LR
  A[Application backend or Console] -->|Explicit address and authentication| C[Hosted control plane and PostgreSQL]
  C -->|Provider API and private Runtime access| S[Cloud Sandbox with Runtime and Harness]
  S -->|Direct model and Tool calls| U[External services]
```

Hosted changes where the control plane and its durable services run. It does not move Harness execution into the API server. Your application backend still authorizes business users and protects its control-plane Token. Both deployments need a supported Sandbox/Harness/model combination; neither topology claims every catalog entry has passed the same real-cloud journey.

## Where resources and credentials belong

| Resource or authority | Owner / location | Consequence for this task |
| --- | --- | --- |
| Business user and request mapping | Your application backend | Check which user may read or continue this Session; tenant checks alone do not implement business-user permissions |
| Session, Run, lease, event cursor and resource-operation ledger | Control plane and PostgreSQL | Reconnect using the original IDs; do not infer cloud absence from a lost API response |
| Provider account credential and cloud resource ID | Control-plane credential store and connector/operation records | The guest does not receive the account credential; cleanup uses the original resource identity |
| Runtime process and Harness invocation | Runtime inside the Sandbox, coordinated by a persisted control-plane invocation | Runtime supervises processes; it does not administer the Provider account |
| Workspace and native conversation state | Sandbox / Harness according to the selected adapter | Continuity depends on the specific pause/restore contract; it is not a universal RAM guarantee |
| Exported artifact bytes and metadata | Control-plane PostgreSQL in the current implementation | A completed export can survive Sandbox cleanup; it is not a snapshot of every workspace file |
| Model credentials | Encrypted control-plane storage; explicit native injection or guest delivery | Native isolation is provider-specific; guest delivery exposes the key to task code |
| Tool OAuth or API credential | Pinned execution policy | Local tools receive explicitly permitted credentials; control-plane tools require an online broker |
| Runtime authentication token | Private execution channel | Protects control-plane access to Runtime; not a model credential |
| Ordinary user variables | Encrypted at rest, then delivered to the Harness environment | Agent code and child processes can read them; use protected connections for managed credential access |
| Preview ticket and OCI registry credential | Separate preview and image-preparation paths | A preview ticket grants access; registry auth may reach an authorized Provider builder, but is not ordinary Harness environment |

Model requests and ordinary Tool calls complete inside the Sandbox. Runtime persists events and results; the control plane retrieves them after reconnecting. Application authorization and operation selection are checked before delivery, but guest-held credentials cannot be instantly revoked through a disconnected control plane. Rotate or revoke them upstream.

Control-plane Tool execution is an explicit exception for private-network services or approval workflows. The worker pulls pending requests and delivers results over provider access. This path needs the control plane online and is not autonomous. In-flight human approval suspension is not a universal checkpoint guarantee. Pausing occurs at task boundaries; preservation depends on the chosen provider and Harness.

## Diagnose by ownership

For disconnected clients, recover observation of the original Run. For worker restarts, inspect durable execution recovery. Unreachable Runtime does not prove stopped processes. A lost deletion response requires inspecting the original resource operation. Model protocol failures require checking Harness/endpoint compatibility, not replacing Session IDs to hide the issue.

You should now be able to trace one task from the business request to cloud execution, identify which component holds each credential, and explain why client disconnection is not cancellation. Continue with [durable events and recovery](events-and-recovery.md), [trust boundaries](security-boundaries.md) or the [contributor code map](../contribute/codebase.md).

Sources: [architecture](../../../architecture.md), [execution worker](../../../../modules/execution/worker.ts), [Runtime supervisor](../../../../runtime/server.py), [Tool broker](../../../../modules/tools/broker.ts), [artifact storage](../../../../modules/artifacts/artifacts.ts).
