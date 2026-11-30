# Clean installation and execution-boundary acceptance — 2026-11-30

Scope: a new local control plane, production distribution, GUI connection setup,
downloaded Python/TypeScript programs, and real E2B / Pi 1.5.2 / MiniMax-M3
Chat Completions execution with Exa. This supplements, not replaces, the broader
[autonomous matrix](2026-11-29-expanded-autonomous-matrix.md). No commit or
publication was performed. Deferred provider support cases remain deferred.

## Installation and onboarding

- Created an empty PostgreSQL database and a new control-plane data directory.
  Used ports 8980/8981 and a private discovery file; the existing 8787 workspace
  and its default discovery pointer were not replaced.
- Built the local distribution and installed its dependencies with
  `npm ci --omit=dev`. Started compiled JavaScript, without a source loader.
- Browser Console connected automatically without asking for a token. Starting
  from empty Playground configuration, its Sandbox setup link opened a new tab.
- Created and verified E2B, MiniMax Chat Completions, and Exa through GUI forms.
  Model and Tool guest credential delivery were explicit choices. No credential
  listener, public ingress, or reverse tunnel was started.
- Intentionally used an invalid model key: the form retained configuration and
  explained verification failure. Replacing the credential updated the saved
  connection and completed verification rather than requiring another creation.
- Downloaded both programs through the actual Console download buttons. Installed
  the distribution's Python SDK into a fresh virtual environment and its TS SDK
  through the displayed local package commands. Both unmodified programs created
  separate real Sessions and returned `ONBOARDING_OK`, the configured Atlas
  identity, an Exa result, and an exported marker file.

## Repairs discovered during acceptance

- Preflight readiness now explicitly means configuration validation, with
  `cloud_execution: not_checked`. Connection verification independently reports
  `verification_scope: control_plane` and `sandbox_execution: not_checked`.
  Provider-returned authorization `scope` is preserved as a separate field.
- Console distinguishes structural compatibility, exact-configuration evidence,
  and explicit online Tool dependencies. Raw contract JSON remains available.
- A successful compatibility check used to render below the visible form area.
  It now scrolls and focuses its result within the form; browser inspection
  confirmed the result moved into view and keyboard focus reached its section.
- Existing credential-policy translations were missing from API error mapping.
  Native-isolation rejection now explains the explicit guest-delivery choice.
- Distribution assembly included Runtime Python test files. These are excluded,
  and the release audit now rejects them if reintroduced.
- A real provider/proxy connection kept an otherwise drained local process alive
  after graceful stop. Shutdown now destroys the outbound dispatcher after owned
  worker, HTTP, preview, and database work has drained. Provider SDK-owned pools also required explicit successful process exit after
  owned work drained; destroying the shared dispatcher alone was insufficient.
  Active SSE connections are closed without cancelling the remote Run.
- The startup smoke fixture predated explicit Tool execution policy. Its
  loopback-only credential verifier now declares control-plane execution, matching
  the fixture's purpose. It is not evidence for autonomous cloud Tool execution.

## Commands and evidence boundaries

- `npm run check`: passed.
- Focused preflight, SDK interoperability, Console catalog, Playground, artifact
  audit and source-language suite: 6 files / 15 tests passed before the final
  provider-scope regression assertion; final focused rerun: 5 files / 10 tests passed. Worker recovery and SDK shutdown
  checks additionally passed: 2 files / 10 tests.
- `TEST_DATABASE_URL=… npm run verify:packages`: passed. Packed wheel and tarball
  were installed into isolated consumers; 4 API/SDK test files / 7 tests passed.
  An initial invocation without the required test database was rejected before
  running, then repeated with the explicit database.
- `HEXAGON_TEST_RELEASE_ROOT=… npm run verify:startup`: passed after repairing the
  stale fixture. Covers fresh local identity, restart persistence, credential
  decryptability, and wrong encryption-key detection. This uses a local fixture,
  not a cloud model.
- `npm run verify:backup`: passed. Covers encrypted backup/restore, schema replay,
  live-service/foreign-owner/overwrite rejection, and integrity checks.
- Audit of the clean compiled artifact: 586 files, zero findings. Publication
  remains blocked by release-policy requirements; zero artifact findings are not
  permission to publish.

Private journals, resource identifiers, screenshots and offline observations live
under `.local/onboarding-20261130/`. The temporary plaintext credential input file was deleted after cleanup.
Encrypted workspace credentials remain in the private acceptance workspace.


## Real offline recovery and cleanup

| SDK | Control-plane absence with no observer traffic | Remote completion before reattachment | Result |
| --- | ---: | ---: | --- |
| Python | 180,093 ms | 128,812 ms | Passed |
| TypeScript | 180,204 ms | 142,253 ms | Passed |

Both Sessions paused after their first turn and automatically woke for the next
SDK request. The follow-up slept before calling Exa, read the existing marker file
without rewriting it, retained Atlas identity and conversation context, and
returned `RECOVERY_OK`. Provider-side observations confirmed completion before
reattachment; downloaded SDK programs recovered the same Run using `--resume`.
Raw tool events confirm successful file reads and real external Tool calls.
No reverse ingress, credential proxy or tunnel was used.

An additional TypeScript Session exposed a normal CLI shutdown problem: destroying
the shared HTTP dispatcher alone left provider SDK connections alive. After the
shutdown repair, normal stop/restart succeeded with the Run active, and SDK resume
retrieved its completed result. Its earlier quiet-window observer failed, so this
extra case is not counted as a third successful offline-window observation.

Three Sessions and five Runs completed. All three Sessions were closed, all three
provider resource IDs were inspected as absent, and all six recorded create/delete
operations were completed. This run introduced no unknown cleanup outcomes. The
private cleanup ledger preserves identifiers for audit. Historical deferred
provider cases are not reclassified by this result.

The isolated control plane stopped successfully through its normal CLI after
cleanup. The user's existing port 8787 service was not restarted or replaced.

## Browser review

Reviewed actual English/dark and Chinese/light screens, custom language/theme
keyboard selection, preflight error and success feedback, result scrolling/focus,
initialization summary with JSON side panel, and the recovered conversation.
No horizontal document overflow was observed on the reviewed detail pages.
The browser task space was closed after review. This is scoped journey evidence,
not a claim that every provider combination was rerun in this installation.


## Final compiled artifact check

- Built `.local/releases/onboarding-20261130-complete` after all shutdown repairs.
- `npm run check`: passed again on final source.
- `npm run release:check -- --artifact .local/releases/onboarding-20261130-complete`:
  586 files, zero findings.
- Ran `verify:startup` against this final compiled artifact and an isolated test
  database schema: passed. Private evidence is under
  `.local/startup/hexagon_startup_28529dbca279404cb08f4bdff09be101/evidence.json`.
- Release policy now references this completed installation/cloud journey evidence.
  Five public-release gates remain: private security contact, third-party review,
  artifact review, repository/package ownership confirmation, and publication
  approval. A clean pattern scan does not complete those reviews.
