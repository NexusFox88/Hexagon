# Direct credential delivery migration — 2026-11-21

## Scope and resulting contract

Removed mandatory Sandbox-to-control-plane credential callbacks, HTTP listener, Cloudflare/localhost tunnel tooling, startup/session credential readiness dependency and public grant APIs. Preserved control-plane initiated Runtime/mailbox/result polling, tenant checks, encrypted credential storage and ToolBroker authorization.

Models use real upstream endpoints. `credential_mode` is explicit: `provider_native` (default; reject unsupported providers) or `sandbox` (original model key is visible to guest code). Vercel native egress injects the upstream header; it does not inject a Hexagon delegation token. No automatic fallback. Old proxy Sessions cannot silently resume with a weaker boundary. Generic protected HTTP bindings are retired; HTTP tools remain available through the control-plane initiated mailbox.

## Executed verification

- `npm run check`: passed.
- `TEST_DATABASE_URL=postgres://hexagon@127.0.0.1:55432/hexagon npx vitest run modules integrations testing --exclude '**/GTM/**' --exclude '**/source-language.test.ts'`: **100 files / 324 tests passed**. Includes isolated-schema database integration, tenant boundaries, both SDKs, authorization, lifecycle and recovery simulations. These deterministic tests are not cloud evidence.
- Mandatory source-language check was run and failed on existing repository content, including nested `GTM/SEO/first-use-checkout` and other existing non-documentation Unicode source. It is not recorded as passed. Nested checkout discovery also prevents treating unqualified `npm test` as green.
- Local service restarted and healthy. Credential health reports `not_required`; no listener on port 8789. No tunnel was opened for these runs.

## Real cloud acceptance

Vercel cloud Sandbox, Pi 1.5.2, existing MiniMax model connections:

| SDK | Model protocol | Delivery | Outcome | Cleanup |
| --- | --- | --- | --- | --- |
| TypeScript | OpenAI Chat Completions compatible | sandbox | Completed, DIRECT_CREDENTIALS_OK | Closed |
| Python | Anthropic compatible | sandbox | Completed, DIRECT_CREDENTIALS_OK | Closed |
| TypeScript | OpenAI Chat Completions compatible | provider_native | Completed, DIRECT_CREDENTIALS_OK | Closed |
| Python | Anthropic compatible | provider_native | Completed, DIRECT_CREDENTIALS_OK | Closed |

Additional native-mode Vercel journey: original-key scan checked 220 sources (process environment/command lines and bounded Runtime files); no original model key found. Pause reached `paused`; a new task woke the same provider resource, preserved a marker file and retained the ORBIT_DIRECT conversation fact. Session closed afterward. This scoped scan is not proof against every adversarial extraction technique.

Private resource IDs, Run IDs and exact outputs are retained under `.local/direct-credentials/` (not committed). All five test Sessions report cleanup `closed`.

## Actual Console review

Used ego-browser against the restarted local service. Verified Chinese and English network settings contain only outbound proxy configuration, with no credential ingress or recovery action. Verified credential-mode selection through mouse and Home/End + Enter keyboard interaction and the guest-key warning. Protected HTTP navigation is removed. Browser task space was closed after review.

## Limits

Only Vercel native isolation is integrated and cloud-verified in this change. E2B native integration and other provider-native implementations are not claimed; unsupported mode is rejected. This is not a full Sandbox × Harness matrix rerun. No Responses protocol cloud acceptance was performed here. ToolBroker and lifecycle/result collection still require the control plane online, using outbound management/polling rather than reverse callbacks. Immediate revocation of a key already delivered to guest memory is not promised; rotate it at the upstream provider. Historical proxy evidence does not certify the direct architecture.

No git commit or publication was performed.
