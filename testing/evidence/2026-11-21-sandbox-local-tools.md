# Sandbox-local tool execution — 2026-11-21

## Implemented boundary

Ordinary tool execution is no longer a mandatory control-plane hop. New Tool Connections default to Sandbox execution with no implicit permission to export credentials. Existing connections migrate to explicit control-plane execution. Authenticated Sandbox tools require explicit guest credential delivery; unsupported provider-native tool isolation and per-call approval reject before execution. The SaaS/HTTP/MCP adapters are reused in a bundled local executor, not reimplemented per Harness.

Runtime persists local call state/result, deduplicates the same call ID and never offers local calls to the broker. Worker skips mailbox polling for all-local invocations. Events/results are fetched asynchronously and local completed calls enter the existing usage projection. Sandbox-local execution requires Node.js >=22, checked before invocation. Session lifecycle metadata explicitly limits current pause/wake claims to task boundaries.

## Executed checks

- `npm run check`: passed.
- `TEST_DATABASE_URL=postgres://hexagon@127.0.0.1:55432/hexagon npx vitest run modules integrations testing --exclude '**/GTM/**' --exclude '**/source-language.test.ts'`: **102 files, 327 tests passed**.
- Included real local Runtime subprocess + bundled Node executor + authenticated HTTP fixture, without any control-plane mailbox consumer; repeated call IDs caused one external request.
- Included database policy tests for new default, explicit guest consent, explicit enterprise exception and revalidation after changing execution location.
- Source-language check was separately run and failed on existing repository content (including nested checkout source). It is not represented as passing. This task's Chinese catalog additions use escaped Unicode.
- `git diff --check` for product/runtime/SDK/test/tooling paths passed. Other pre-existing documentation whitespace is outside this statement.

## Real cloud evidence

Vercel Sandbox + Pi 1.5.2 + existing MiniMax connections; authenticated Exa search executes inside Sandbox with explicit guest delivery of the Exa credential. The model credential uses the separately verified provider-native mode.

| Journey | Outcome |
| --- | --- |
| TypeScript, OpenAI-compatible MiniMax, local Exa | Completed with real search result |
| Suspend the local control-plane process after confirming Runtime is running | Runtime executed Exa and exited successfully while the control plane remained stopped |
| Resume control plane | Same Run completed; result and local tool events were imported without redispatching the completed call |
| Python, Anthropic-compatible MiniMax, local Exa | Completed with real search result |
| Python pause/new-message automatic wake | Paused, resumed, recovered marker file and conversation marker, executed Exa again, completed |
| Cleanup | All three test Sessions closed (two TypeScript attempts and one Python Session) |

The first offline-test attempt suspended too early: Run state had advanced but Runtime invocation was not yet submitted. Its read returned 404; it is not counted as offline success. After resuming, that initial Run completed online and was closed. The corrected test waits for the remote invocation to be running before SIGSTOP, observes tool start/completion and successful remote exit during suspension, then SIGCONT and result retrieval. No tunnel or reverse callback was used.

Four Exa calls across these Runs appear in connection usage history as completed. Private Run/Session/resource IDs and exact results are in `.local/sandbox-tools/`; no credential values are in this report.

A separate anonymous DeepWiki MCP registration attempt failed control-plane network verification (`fetch failed`), before cloud execution. Its temporary Connection was deleted. No successful real cloud MCP claim is made here; MCP uses the shared tested adapter, with deterministic transport coverage. This is not a full SaaS × Sandbox × Harness cloud matrix.

## Console

Actual ego-browser review in Chinese and English: tool onboarding exposes execution location and credential delivery; switching to control-plane mode hides guest delivery and displays the online dependency. Home/End/Enter keyboard changes were exercised. A reused label incorrectly said model credential delivery; it was corrected to tool credential delivery. Tool lists show execution location and Session security explains that guest credential revocation applies to future delivery, not a key already copied into guest memory. No production account was changed through the browser review.

## Remaining explicit limits

- Native isolation for generic tools is not integrated; no fallback silently exports credentials.
- Per-call approval requires the explicit control-plane exception. Universal mid-call suspension/recreation remains unsupported and is not advertised.
- OAuth refresh tokens remain in the control plane; expired tokens require subsequent authorization. No reverse refresh callback exists.
- Upstream key rotation is needed to invalidate copies already delivered to guest memory.
- Provider expiry/deletion and loss of unexported Runtime storage can still lose execution/results. Offline control-plane tolerance is within the provisioned resource lifetime.
- Local tool events are guest-origin reports, not tamper-proof independent audits.

No git commit or publication was performed.
