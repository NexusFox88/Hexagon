# Autonomous execution matrix revalidation

## Contract

Real cloud Sandbox, real MiniMax and Exa calls, actual control-plane process suspension after Runtime accepts the invocation, result retrieval after reconnect, idle pause and new-task wake, file and conversation retention, both SDKs. No reverse tunnel. Observer requests are read-only and do not dispatch Tools.

Historical proxy-era cloud records do not certify this contract. See [matrix scope](../autonomous-execution-matrix.md). Resource IDs and raw reports stay in `.local/autonomous-acceptance/`.

## Completed observations

- E2B / Pi 1.5.2 / TypeScript / MiniMax Messages: disconnected model/Tool execution, result retrieval, automatic pause/wake, file and conversation retention passed. Initial close returned deletion-unconfirmed; subsequent provider reconciliation confirmed the original resource destroyed and Session closed.
- E2B / Pi 1.5.2 / Python / MiniMax Chat Completions: the same journey passed; cleanup closed.

- E2B / Codex OCI / Python and TypeScript / MiniMax Responses: disconnected model/Tool execution, result retrieval, automatic pause/wake, independently checked file and native conversation retention passed; both Sessions closed.

- E2B / Hermes OCI / Python and TypeScript / MiniMax Chat Completions: the full autonomous and pause/wake journey passed; both Sessions closed.

- E2B / OpenClaw OCI / TypeScript Messages and Python Chat Completions: disconnected model/Tool execution, result retrieval, pause/wake, independent file and native conversation checks, restored shell execution passed; both Sessions closed.

## Defects found and repaired

- E2B / builtin OpenCode initially failed in both SDKs with `tool_runtime_node_required`. The shared Tool executor previously depended on the Harness supplying Node 22. Runtime now reuses a compatible Node or installs an official fixed-version binary with pinned SHA-256 verification. It does not change the Harness's own runtime. The repaired E2B/OpenCode journey subsequently passed in Python and TypeScript, including disconnection, pause/wake, file and native conversation retention and closed cleanup. Original failure reports remain private alongside reruns.
- Session model authorization incorrectly reported per-dispatch revocation. Direct/native model delivery now reports future-invocation scope. Old credential proxy grants are no longer updated by Session revocation.
- Cleanup acceptance now waits for reconciliation of the original resource after an uncertain close response; it does not retry remote creation or claim absence from an accepted deletion request.

## Commands actually executed

- `npm run check`: passed.
- `TEST_DATABASE_URL=... npx vitest run modules integrations testing --exclude '**/GTM/**' --exclude '**/source-language.test.ts'`: 103 files, 329 tests passed. The test database is local; these are deterministic tests, not cloud evidence.
- `python3 -m unittest discover -s runtime -p 'test_prepare_tool_node.py'`: 2 tests passed, including wrong-hash rejection and reuse without downloading.
- Full cloud matrix: in progress; do not infer results for unrecorded cells.

The initial source-language run failed on an ignored nested `GTM/SEO/first-use-checkout` and unescaped documentation tooling metadata. The gate now excludes the explicitly private GTM tree; multilingual JSON, generator literals and HTML example text use escapes/entities without changing decoded content. A subsequent source-language run passed. The Markdown link-parser Unicode fixtures also passed. Documentation code syntax check passed for 193 pages / 110 Python blocks / 110 TypeScript blocks; this does not execute those examples.

Browser review: real Console Harness detail in English and Chinese displays scoped historical evidence and dates. Modal body scrolls independently (observed scrollTop603), footer remains visible, Escape closes it. No claim of a new full Console journey from this focused review.

## Additional OCI image repair

E2B/OpenCode OCI initially failed with `tool_runtime_node_required`: its Alpine guest uses musl, whereas the first preparation helper selected a glibc Node binary. The helper now selects the official Node 22.23.4 x64-musl archive with its pinned SHA-256 (from nodejs.org SHASUMS256.txt), retaining rootless installation. Unsupported platforms fail explicitly. Three local helper tests passed. The repaired OCI OpenCode full journey passed on E2B in Python and TypeScript, with disconnected model/Tool completion, result retrieval, pause/wake, file and native session retention, and confirmed closed cleanup.

The acceptance observer also incorrectly waited for a missing Runtime invocation after the control plane had already recorded a terminal preparation failure. It now checks the durable Run status during launch observation and applies wall-clock deadlines, preserving the original error. Initial failed resources were confirmed closed before rerunning.

## Updated deterministic checks

`TEST_DATABASE_URL=... npx vitest run modules integrations testing --exclude '**/GTM/**'`: 104 files / 334 tests passed, including the source-language gate. `node tooling/check-product-doc-links.mjs`: 195 pages / 4133 local targets / 396 fragments passed after deleting the two obsolete access-server links. Both checks remain separate from cloud evidence.

Runtime suite: the first broad unittest command omitted the required Tool bundle environment and failed. After building the same shared bundle and supplying `HEXAGON_TEST_TOOL_BUNDLE`, 14 tests ran successfully (one environment-dependent skip). Both SDK reference generators now index 72 actual methods and the HTTP generator indexes 74 routes, after removing stale grant/ingress mappings.

## Additional provider and boundary audit

Modal/Pi completed the full autonomous, pause/wake and cleanup journey through both SDKs. The matrix now also includes the registered custom Python source and JSON-protocol OCI sample; this certifies only those pinned implementations, never arbitrary user code. Completed reports carry the Harness version and image digest copied from the immutable Session definition.

The real Tool onboarding review in English and Chinese exposed a second misleading credential hint inherited from the Sandbox provider editor. It claimed credentials never entered Sandbox even after guest delivery was selected. The integration editor now describes delivery according to the selected policy; the provider management credential hint stays separate. Browser recheck confirmed the corrected Chinese text. Both languages' credential delivery selection was operated with the keyboard; Escape closed the unsaved editor. This was a focused boundary review, not a claim of full Console acceptance.

Preflight previously inherited the adapter's approval capability for Sandbox-local Tools. It now removes that capability from the local execution policy. The public API regression verifies that requiring approval rejects this combination and that local preflight reports no control-plane dependency.

Scoped checks: Console localization and source-language tests passed (6 tests); public HTTP preflight regression passed. A first test invocation accidentally included an ignored nested GTM checkout and failed there; rerunning with the documented GTM exclusion passed the actual product tests.

Retired protected-HTTP cleanup: removed its connection adapter and unused exact-path authorization implementation. The surviving MCP endpoint validator now lives with MCP. Existing protected-HTTP records remain readable, disableable and deletable, but validation, re-enabling and credential/configuration replacement reject with the retirement error. Public SDK interoperability regression passed, including these historical-record operations.

After the final protected-HTTP adapter removal and effective approval-capability fix, `npm run check` passed. The full deterministic suite reran with `TEST_DATABASE_URL=... npx vitest run modules integrations testing --exclude '**/GTM/**'`: 104 files / 334 tests passed in 38.14 seconds. MCP transport regression separately passed 6 tests. Product documentation local links passed for 195 pages / 4101 targets / 396 fragments.

E2B/custom.applications source package passed both real SDK journeys, including disconnected Tool/model completion, file and native conversation retention, automatic pause/wake and closed cleanup.

## E2B pause convergence defect

E2B/custom OCI Python initially passed TypeScript, while Python completed disconnected model/Tool execution but remained `pausing` until acceptance timed out. A separate provider `getInfo` inspection reported the original resource still `running`; failed resources were confirmed closed. The exact initiating transport/race is not established. E2B SDK attachment also resumes a paused Sandbox, so independent file inspection may race a short idle threshold; do not infer provider snapshot loss from this result.

The lifecycle previously performed inspection only after an uncertain pause. It now permits a provider-specific `reconcilePause` contract. E2B inspects the exact resource, does nothing if already paused or absent, and uses its idempotent pause only when observed running. Inspection errors do not authorize a retry. Other providers keep their existing no-replay behavior unless they implement this contract. The official [E2B SDK source](https://github.com/e2b-dev/E2B/blob/main/packages/js-sdk/src/sandbox/index.ts) documents that pausing an already paused Sandbox returns false. No new resource is allocated by this reconciliation.

Two scoped regression tests and the TypeScript check passed. The repaired E2B/custom OCI Python journey then passed through both SDKs: disconnected execution, result retrieval, pause/wake, file and native conversation retention, with both resources confirmed closed. The original failed report is retained in private evidence.

A further focused browser review exercised Playground selection rerenders, REST request display and Python/TypeScript tabs in English and Chinese after removing obsolete credential-ingress state plumbing. No cloud request was sent from this browser review. The shared Tool adapters now redact credential echoes before result wrapping; the HTTP regression covers JSON-escaped and URL-encoded values plus empty credentials. The HTTP, SaaS expansion and MCP suites passed 16 tests.

The broader Tool/broker/adapter and source-language regression passed 13 files / 45 tests after the shared result-redaction change; TypeScript checking passed.

Modal/built-in OpenCode passed both SDK autonomous journeys, including pause/wake, independent file/native conversation checks and confirmed closed cleanup.

Removed retired protected-HTTP probe code from the legacy Web runner. That runner now explicitly selects online control-plane Tools for its approval fixture and explicit guest model delivery in both SDKs; this cleanup was type/syntax checked, not newly cloud-certified by the autonomous matrix. Removed obsolete credential-access health/CLI/support fields. Support projection and deployment-mode tests passed. Shared result redaction operates on string values/keys, preserving JSON primitives and the original response; the expanded focused suite passed 18 tests.

After the complete Tool redaction and legacy health/probe cleanup, the full deterministic suite passed **106 files / 338 tests** in 40.44 seconds (`TEST_DATABASE_URL=... npx vitest run modules integrations testing --exclude '**/GTM/**'`). TypeScript checking passed. These results do not certify pending real-cloud rows.

## Stronger no-observer acceptance

The first passes below/above suspended the control plane but independently polled Runtime read-only. Such reads may wake or keep alive provider-managed standby. The runner now sends no observer traffic for 120 seconds, then requires a durable Harness completion timestamp before reattachment. The final public matrix treats earlier passes as `quiet_window_unverified` until rerun, preserving their original journals. This distinguishes ordinary control-plane independence from independence of all management observation. Runtime event pagination is read after the quiet window so verbose Harness logs cannot hide the completion event.

## Blaxel native active-Run lifetime

A real isolated provider probe ran a 35-second process with 75 seconds of no observer requests. Without native `keepAlive`, it did not complete before observation; with `keepAlive`, it did. The test-owned Sandbox was confirmed closed. Private evidence retains exact resource identity, timestamps and both attempts. This probe establishes a native lifecycle difference, not a full SDK acceptance pass.

The connector now starts a bounded, deterministic Run-scoped native guard before Runtime submission. It reads local state only, releases at completion, and has a provider-enforced timeout. Lost creation responses reconcile the exact process name; a local lock fences duplicate guards without replaying the Harness. Long setup commands also use the asynchronous process API, since the provider caps synchronous waiting at 60 seconds. The persistent Runtime remains eligible for standby outside active Runs. Source: [Blaxel process documentation](https://docs.blaxel.ai/Sandboxes/Processes).

Native guard/connector and Worker tests passed (19 tests), followed by 9 Worker tests with the additional launch-order assertion. `npm run check` passed. The service was restarted before the real Blaxel dual-SDK run; pending cloud outcomes are not counted as passes. Modal/Hermes passed both full SDK journeys using the stronger quiet-window observer, including pause/wake and closed cleanup.

## Actual process disconnection criterion

SIGSTOP prevents application polling but does not close existing TCP/SSH connections. The final runner therefore verifies the managed service process group, terminates it after invocation acceptance, leaves a 120-second no-observer window, and restarts the service in a finally block. The observer runs outside that process group. Prior polling and SIGSTOP records remain narrower evidence, labeled `process_disconnect_unverified` until rerun. This criterion is not a claim that the new rows have already passed. It tests actual management-process and owned-transport loss, without changing the host firewall or unrelated processes.

The first real `process-offline-v1` journey passed for **Blaxel/Pi/TypeScript**: the managed control-plane process group exited (management listener absent), model/Exa completed before observer reattachment, the service restarted, the original result was imported, file/conversation continuation passed, and cleanup was confirmed closed. Python and other combinations remain separately pending. The matrix now distinguishes Session pause/wake from provider-managed compute suspension, which is not directly confirmed by Session state or idle time.

Final focused Blaxel/Worker/source-language suite: 4 files / 20 tests passed. Product document contract, links and example syntax checks passed after the contract updates. SDK README examples now opt explicitly into guest model credential delivery and scope broker authorization/reconciliation to online control-plane Tools; obsolete automatic credential-channel wording was removed.

## Resumed complete matrix

The previous Blaxel/Pi Python runner ended before recording cleanup. A read-only reconciliation found its Session closed and original delete operation completed; the private report was updated with a reconciliation timestamp, without issuing a new delete. Both Blaxel/Pi SDK journeys now satisfy the actual process-disconnection criterion and confirmed cleanup.

The previously configured local outbound proxy was unavailable. Direct connectivity to the provider endpoint succeeded; the control plane and matrix runner were restarted with only the inherited proxy variables removed, without changing saved credentials or provider configuration. The complete serial matrix resumed under `process-offline-v1`. E2B/Pi/TypeScript completed the full journey and cleanup; other rows are independently tracked.

Resumed local regression: 3 files / 6 tests passed (Sandbox-local Tool execution/deduplication, Blaxel native guard, source-language boundary). A preliminary direct Python test invocation was denied a local listening socket by the execution sandbox; the proper packaged test with its generated Tool bundle passed with local networking enabled. TypeScript checking passed. No commit or deployment was performed.

### E2B/OpenCode independent-inspection timing

The TypeScript disconnected execution and result import passed, but the separate SDK filesystem read timed out before recording its baseline. Lifecycle evidence shows Run completion at 14:23:08 UTC, pause starting at 14:23:28 and pause completion at 14:23:29. The read overlapped that automatic pause window. Its exact transport failure is not attributed solely to the race; the failed attempt and closed cleanup remain recorded. Independent inspection uses a separate E2B attachment, which can itself resume compute, so it must not be treated as a passive observation of provider state.

For journeys requiring independent provider filesystem inspection, the acceptance fixture now uses the product's normal 60-second idle interval instead of the aggressive 15-second interval. Pi retains the 15-second path because it verifies native read events without a separate provider attachment. No product lifecycle logic or pause/wake assertion was weakened. Both SDK journeys still must naturally reach paused state and wake only on the next submitted task. A rerun is required before the failed OpenCode row can pass.

### Codex completion-time diagnostic

E2B/Codex TypeScript returned a successful native exit and successful real Tool call, but failed the pre-reattachment timestamp condition. It is retained as failed, with confirmed cleanup; success after attachment alone is insufficient. The old observer did not retain the exit timestamp, so this attempt cannot distinguish a late completion from host/guest clock offset.

Runtime GET Run state now includes a transient `observed_at` clock reading (not persisted into Run state). The observer retains both remote exit and observation times and requires their difference to exceed the entire observation-request duration plus a two-second margin. This compares timestamps from the same guest clock and still rejects a task that completed only after reattachment. The local HTTP regression passed and confirmed that observation time is not written into durable state. This diagnostic improvement does not retroactively turn the failed cloud attempt into a pass; it will be rerun.

E2B/OpenCode TypeScript rerun passed the full journey with the normal 60-second idle threshold and confirmed cleanup. Guest-clock evidence puts Harness completion about 81.9 seconds before observation, while the entire observation request took about 2.2 seconds. This independently establishes completion before reattachment. The Python rerun remains separately in progress at this checkpoint. Direct networking was retained: the existing proxy application displayed an active core, but its configured proxy port was not observed listening; no node, system proxy, or credential settings were changed.

The observer now permits bounded read-only reattachment retries after transient provider transport failure while retaining the first observation timestamp as the boundary. A task completing after that first attempt still fails the autonomous completion check. No resource creation or model/Tool operation is replayed by this retry.

### Independent filesystem inspection recovery

The latest OpenCode Python attempt completed its disconnected model/Tool phase before reattachment (guest completion age about 77.6 seconds), but its independent provider filesystem read failed with `fetch failed`. Cleanup was confirmed closed. The failed attempt is retained; it is not a full-journey pass.

The independent acceptance inspection now acquires the same tenant/Session advisory lock as lifecycle operations, checks that the Session is open, and retries only the read using a fresh connector, at most three times. This prevents an inspection from racing a pause/checkpoint; it neither replays the agent task nor changes the product idle threshold. The runner supports an explicit single-SDK retry while preserving the other SDK's original evidence and archiving prior attempts.

`npm run check` passed. The initially unscoped focused test command also collected an independent nested checkout under GTM and failed its separate source-language test. Re-running with `--exclude 'GTM/**'` passed all three intended files / six tests. No files in that nested checkout were changed. A fresh Python cloud retry is running; initialization currently reports an E2B timeout and is reconciling the already-created resource, so no new pass is claimed.

The targeted E2B/OpenCode Python retry passed the full journey and confirmed closed cleanup. The initial Runtime preparation timeout recovered on the original resource without a second creation. Disconnected completion age was about 81.9 seconds versus a 3.5-second observation request; independent filesystem verification, native conversation reuse, natural pause and automatic wake all passed. Together with the retained TypeScript pass, E2B/OpenCode now has both SDK journeys under the actual process-disconnection criterion. E2B/Codex dual-SDK revalidation has started separately.

Full verification after the inspection changes: `TEST_DATABASE_URL=... npm run verify` passed TypeScript checking and **113 test files / 353 tests**, with no skipped tests (41.63 seconds). Database setup used its temporary isolated schema. The earlier non-database run passed 283 tests and skipped 70; it is not counted as the full gate. Default Vitest collection now excludes GTM's independent checkouts. This deterministic result does not substitute for pending real-cloud rows.

### Codex native integer-argument incompatibility

The E2B/Codex TypeScript rerun failed the 120-second completion criterion and closed its resource. Local imported events show Codex rejecting MiniMax-generated floating-point JSON arguments such as `30000.0` for integer terminal fields, including numeric terminal session IDs. Codex continued trying tools while the control plane was absent and eventually reached the external Tool, but this attempt does not establish completion before reattachment. It is retained as failed.

The [MiniMax native Codex setup](https://platform.minimax.io/docs/m-plan/codex) documents a model capability catalog for its current model. That documentation alone does not establish that adding metadata fixes the tested MiniMax-M3 numeric argument issue. No response-normalizing proxy or guessed model profile was introduced. A longer 300-second zero-observer interval is configured for subsequent Codex attempts to distinguish slow native self-recovery from a control-plane execution dependency. This changes the observation duration, not the success predicate: completion must still predate the first reattachment, all file/conversation checks and cleanup must pass. It is not a fix or a pass for the upstream argument compatibility issue.

Codex Python completed the full E2B journey and cleanup: native file/conversation retention, pause/wake and result import passed. Its completion age (193.09 seconds) exceeded the entire first reattachment interval (114.31 seconds), satisfying the pre-attachment boundary despite provider transport delay. TypeScript is independently rerunning with the longer quiet window; it is not yet passed.

A read-only cleanup audit covered all 46 Session IDs in current autonomous journals and archived attempts at this checkpoint: 45 were closed, one was the active TypeScript retry. The closed Sessions had 53 completed delete operations, including superseded resources. Exact identifiers and states are retained privately in `cleanup-audit.json`. This audit does not include or resolve the older provider-support cases previously deferred by the user.

E2B/Codex TypeScript passed its targeted rerun with a 300-second no-observer window, successful file/native-session restoration, automatic pause/wake, and confirmed closed cleanup. Completion preceded observation by about 258.6 seconds. The prior 120-second failure remains archived and the native integer-argument limitation remains documented; this pass is scoped to the actual invocation and is not a guarantee against upstream malformed tool arguments. Both E2B/Codex SDK journeys now pass the autonomous contract.

The paused coordinator and its not-yet-submitted Hermes child were stopped by verified process IDs, then the full matrix was restarted to load the repaired inspection code. Already completed strict dual-SDK combinations are reused; remaining combinations continue serially. No commit or publication was made.
