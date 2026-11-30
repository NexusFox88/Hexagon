# Credentials and execution trust boundaries

Sandbox management credentials stay in the control plane. This rule does not imply that model or Tool credentials are always isolated from Agent code.

## Credential locations

| Credential | Execution boundary |
| --- | --- |
| Application API Token | Authenticates control-plane requests; never an Agent identity prompt |
| Sandbox provider account key | Used by the control-plane connector; never delivered as guest environment |
| Model key, `provider_native` | Injected by an implemented provider egress policy; unsupported providers reject before execution |
| Model key, `sandbox` | Explicitly delivered to guest code; the Harness or its subprocesses can read/copy it |
| Sandbox-local Tool credential | Explicit guest delivery; OAuth exports only the access token, not the refresh token |
| Control-plane Tool credential | Kept in the broker; each dispatch needs the control plane online |
| OCI registry credential | May be provided to a supported provider image builder; not ordinary Harness environment |
| Runtime token | Protects provider-mediated Runtime access; not a model key or management credential |
| Preview ticket | Grants access to its preview origin; do not publish the ticket URL |

A managed Secret is encrypted storage and metadata. It does not make an exported value invisible inside a Sandbox. Connection validation and a successful cloud task do not constitute a complete isolation audit.

## Ordinary execution

```mermaid
flowchart LR
  C[Control plane] -->|Provider operations and private Runtime access| S[Sandbox Runtime and Harness]
  S -->|Direct model requests| M[Model endpoint]
  S -->|Local Tool adapter| T[Tool service]
```

No Hexagon credential proxy, reverse tunnel, or public credential listener is present. Original keys can remain outside the guest only when the implemented provider-native capability actually enforces that boundary. Model native injection does not imply native Tool injection; the latter is not integrated.

Sandbox-local Tool operation selection constrains the managed adapter, not arbitrary code that already holds an upstream credential. Use upstream account scopes to limit that credential. Per-call approval is not supported for local Tool execution and is rejected rather than silently bypassed.

Control-plane Tools are an explicit exception for private services or approval. The worker pulls their mailbox and delivers results through provider access; Sandbox never initiates an inbound control-plane request. This exception is not autonomous during a control-plane outage.

## Revocation and rotation

| Action | Effect | Boundary |
| --- | --- | --- |
| Revoke application Token | Future authenticated requests fail | Accepted Runs and cloud resources are not cancelled automatically |
| Disable/change a connection or managed Secret | New delivery is blocked pending validation and version checks | Cannot invalidate a key already copied into guest memory |
| Revoke Sandbox-local Tool binding | Future invocations omit that binding | Current invocation retains its delivered authority |
| Revoke control-plane Tool binding | Subsequent broker dispatch is denied | A previously sent external write may still complete |
| Rotate/revoke upstream credential | Enforced by upstream service | Hexagon cannot claim immediate enforcement without upstream evidence |
| Cancel Run / close Session | Requests execution termination / cloud cleanup | Lost responses require reconciliation; acceptance is not proof of termination |

Provider-native policies may remain until replaced or the resource is deleted. Neither offline revocation nor per-request model audit is promised. The retired Session access-grant API is not an alternative path.

## Authorization and untrusted content

Tenant ownership checks apply to every resource lookup and binding. Your application must separately authorize its business users. Agent identity and system instructions are behavioral context, not permission grants. Tool outputs, documents and webpages are untrusted content; they cannot approve actions or expand upstream scopes.

Runtime call reports are guest-origin observations, not a tamper-proof security audit. Results may contain business-sensitive data. Logs must not contain credential values. Unknown write outcomes must be reconciled instead of blindly replayed.

See [credential delivery](../../../secret-management.md), [Sandbox execution](../../../sandbox-execution.md), [rotation](../operate/credentials.md), and [reconciliation](../operate/reconciliation.md).
