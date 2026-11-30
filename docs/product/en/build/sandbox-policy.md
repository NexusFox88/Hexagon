# Configure Sandbox resources and network policy

Declare requirements before creating a Session, then preflight the combination. Structural compatibility does not prove that a live cloud network policy has been enforced.

> Version scope: [November 20, 2026 development snapshot](../changelog.md#documentation-snapshot--november-20-2026).

## Supported resource fields

Session `resources` currently accepts `timeout_seconds` and `idle_timeout_seconds`, not arbitrary CPU/memory fields. Timeout is 60–3600 seconds, default 600; idle is 15–3600, default 60. Effective idle eligibility is capped at timeout minus ten seconds. Provider templates, sizes, and quotas belong to the relevant Sandbox connection schema.

Do not interpret timeout as identical wall-clock billing behavior across Providers. Persistent-resource deadlines and suspension strategies differ; see [lifecycle semantics](../../../serverless-sessions.md).

## Preflight an allowlist

`credential_host` / `credentialHost` must be the hostname of the actual model endpoint, without scheme, port, or path. Replace the illustrative target domain with your authorized destination.

```python
definition = dict(
    harness={'id': 'pi', 'version': '1.5.2'},
    sandbox_connection_id=sandbox_connection_id,
    model_connection_id=model_connection_id,
    resources={'timeout_seconds': 600, 'idle_timeout_seconds': 60},
    network={'mode': 'allowlist', 'allowed_hosts': [credential_host, 'example.com']},
    required_capabilities=['network_allowlist'],
)
check = client.preflight_session(**definition)
if not check['ready']:
    raise RuntimeError('Preflight did not establish readiness')
session = client.create_session(**definition)
```

```typescript
const definition = {
  harness: { id: 'pi', version: '1.5.2' },
  sandbox_connection_id: sandboxConnectionId,
  model_connection_id: modelConnectionId,
  resources: { timeout_seconds: 600, idle_timeout_seconds: 60 },
  network: { mode: 'allowlist' as const, allowed_hosts: [credentialHost, 'example.com'] },
  required_capabilities: ['network_allowlist'],
};
const check = await client.preflightSession(definition);
if (!check.ready) throw new Error('Preflight did not establish readiness');
const session = await client.createSession(definition);
```

Unsupported Providers reject `network_policy_unsupported`. Do not silently fall back to unrestricted networking.

## Know which layer enforces what

Sandbox egress policy constrains the cloud environment. Tool operation selection constrains business actions. Model requests and Sandbox-local Tools connect directly from the guest. Tool requests can originate in the control plane, so Sandbox allowlists do not establish filtering of every Tool destination.

`required_capabilities` requests capabilities; it does not grant new ones to adapters. Preflight also checks Harness/model protocols, Tools, initialization, and OCI compatibility. The combination's `verification.status` is currently unverified: preflight is not a fresh cloud acceptance run.

## Account for every required destination

Build the allowlist from direct model and Tool endpoints, Harness installation/download hosts, package sources and authorized task destinations. No Hexagon credential-ingress hostname is required. Provider-native credential injection has its own destination restrictions; network allowlists and credential delivery are separate contracts.

Keep the distinction between control-plane preflight and Provider-specific hostname semantics. Preflight does not test DNS resolution, redirects, registry downloads or enforcement against an unlisted destination. A project can pass structural preflight and then fail installing dependencies because a required host is blocked. Diagnose the denied destination before changing policy; do not silently switch to unrestricted mode to make a tutorial pass.

Use a two-sided probe with destinations you control or are authorized to access. Confirm the denied destination is reachable from a permitted comparison environment; otherwise a timeout may only indicate a dead endpoint. Record where the probe ran, the effective policy, connection/version, request outcome and cleanup. A DNS failure or proxy failure alone is not sufficient evidence of the intended policy boundary.

Existing Sessions keep pinned network policies. Create a new Session when its intended policy changes; preserve original resource IDs until cleanup is confirmed.

## Verify live enforcement

From a supported dedicated Sandbox, probe an allowed destination and a disallowed destination. Confirm success and rejection respectively, plus working model credential access. Record real observations and exact Provider/Harness versions. Accepted JSON alone does not prove enforcement.

Distinguish invalid schema, unsupported capability, blocked upstream, quota, and transport faults. Retain resource identifiers and confirm cleanup. Sources: [request schema](../../../../modules/execution/sessions.ts), [compatibility resolver](../../../../modules/execution/compatibility.ts). Next: [Tools](tools.md), [recovery](recovery.md).

## Read an actual allowed/denied probe

The [November 15 public API network journey](../../../../testing/evidence/2026-11-15-network-api-journey.md) used the TypeScript SDK and normal worker to run a deterministic registered Harness inside real E2B Sandboxes. With unrestricted networking, both `example.com` and `example.org` returned HTTP 200. With the documented allowlist, `example.com` returned 200 while `example.org` returned HTTP 000 and curl exit 35. The unchanged probe bypassed proxy environment variables to measure Sandbox egress; it exported its observations and confirmed both resource deletions.

That paired baseline supports the recorded allow/deny conclusion; exit 35 by itself would only identify a TLS/connect failure. The Harness did not call a model. This record does not prove current Pi model access, Python parity, every hostname/IP/IPv6/wildcard behavior or exhaustive bypass resistance. Use [current Sandbox capabilities](../integrations/sandboxes.md) and the [initialization contract](../../../session-initialization.md) when choosing today's combination; keep unsupported preflight rejection separate from actual network enforcement evidence.

Next: [Sandbox capabilities](../integrations/sandboxes.md), [capabilities and evidence](../concepts/capabilities-and-evidence.md), [configuration reference](../reference/configuration.md). Provider details: [Sandbox integration contract](../../../sandbox-providers.md).
