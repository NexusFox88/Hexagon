# Credential delivery without reverse ingress

This contract replaces the former `external-v1` credential proxy architecture. Hexagon does not run a credential HTTP proxy, open a public tunnel, or require a cloud Sandbox to connect to the control plane. Historical proxy acceptance reports do not certify this contract.

## Ownership and request direction

The control plane creates and manages cloud resources, sends invocations to the Sandbox Runtime and polls its events, tool mailbox and results. The harness connects directly to the configured model endpoint. New SaaS/MCP/HTTP tools execute inside Sandbox under the explicit [tool execution policy](sandbox-execution.md). Existing connections and explicitly selected enterprise exceptions use the control-plane initiated mailbox. There is no Sandbox callback to the control plane.

Explicit enterprise tool brokerage, approval decisions, control-plane enforced resource expiry and result collection still require an online control plane. Ordinary Sandbox-local tools do not. Removing reverse ingress does not promise fully offline orchestration. An already running pure model/local-tool computation does not depend on a local credential forwarding service.

## BoxLite local preview

BoxLite does not need a provider secret. A local, authenticated user explicitly chooses `sandbox` mode for the model key. The agent and other code in the guest can read the key and can make outbound requests. Use a limited key and trusted code. The controller never selects this mode as an automatic fallback. The default native-isolation request fails before allocating a VM. The [local launcher](boxlite.md) uses a private workspace and does not import credentials from other developer tools.

## Explicit model credential mode

Both Session and reusable Agent definitions accept `credential_mode`:

| Mode | Guest visibility | Behavior |
| --- | --- | --- |
| `provider_native` (default) | Upstream model key stays outside the guest | Requires an implemented provider-native egress injection adapter. Unsupported combinations fail before allocation. |
| `sandbox` | Harness and guest code can read the model key | Explicit consent to deliver the key in the encrypted-at-rest invocation, then to the harness process. It is not credential isolation. |

There is no automatic fallback between these modes. Sandbox **account management** credentials always remain in the control plane. Managed Secret encryption and write-only APIs protect storage; they do not imply guest isolation.

Vercel now targets the real upstream HTTPS domain and exact model request path/method using its network policy header transformation. No delegated Hexagon token or proxy endpoint is used. E2B has a vendor native secret facility, but this adapter has not integrated it; native mode must be rejected until implemented and verified. Other adapters likewise must not advertise native isolation merely because they support environment variables or a vault.

Provider-native policies may remain active until they are replaced or the resource is deleted. This implementation does not promise per-Run immediate revocation, model-request audit, or revocation while the control plane is offline. A native policy update with an uncertain response blocks invocation submission and is retried as an identical policy replacement, never by allocating replacement compute or downgrading credential delivery. The policy is reapplied before every invocation, including recovery/wake.

Guest delivery cannot retract credentials copied by arbitrary guest code. Disabling/rotating a Hexagon connection blocks future invocations but does not invalidate the old upstream credential; revoke it at the upstream provider. Closing a Session destroys managed compute through reconciled cleanup, not any copies outside that compute.

## APIs and migration

Python: `api.create_session(harness=..., sandbox_connection_id=..., model_connection_id=..., credential_mode="sandbox")`.
TypeScript: `api.createSession({harness, sandbox_connection_id, model_connection_id, credential_mode: "sandbox"})`.
Preflight uses the same mode and reports `raw_secret_in_sandbox` truthfully. Console exposes the same choice and warns about guest visibility.

New definitions use `credential_boundary: "direct-v1"`. Old `external-v1` Sessions and persisted invocations cannot resume under a silently changed security contract. Create a new Session with explicit credential delivery; old outputs, events, initialization and cleanup remain available.

Generic protected HTTP proxy bindings (`connections`) are retired: non-empty new bindings are rejected. Use application/MCP/HTTP Tool connections with explicit Sandbox-local or control-plane execution instead. The `/sessions/:id/access` and `/access/:id` grant APIs and SDK methods are removed. Historical database grant records are retained for history, not accepted by any listener.

Local and hosted startup no longer need `HEXAGON_ACCESS_URL`, an ingress port, cloudflared, or a public credential listener. Saved legacy ingress settings are ignored on read and omitted on subsequent saves. Network settings only configure control-plane outbound connectivity.

## Verification boundary

See `testing/evidence/2026-11-21-direct-credentials.md` for actual commands and cloud verification status. Prior proxy-based matrices are historical only; a provider catalog is not new native-isolation evidence.
