# Execution contracts and complete business journeys

Status: implementation and scoped acceptance complete; no commit or publication performed.

## Scope and audit

Reuse Sessions, Runs, immutable Agent revisions, tenant authentication, Runtime journals,
connection adapters, event cursors and both SDKs. Do not add a gateway, message bus,
identity authority, mandatory Agent registration or Sandbox-to-control-plane callbacks.
Existing structural compatibility is not real-cloud verification. Historical proxy-based
acceptance is not evidence for the autonomous execution contract.

## Ordered work

1. Capability contract: expose ownership, online dependencies and recovery boundaries.
   Keep structural compatibility distinct from exact, dated real-cloud evidence.
2. Result contract: optional bounded JSON Schema, shared Harness guidance, deterministic
   validation, original text and artifacts preserved. Invalid output never replays a task.
   Unknown usage remains unknown. Persist results through the existing completion transaction.
3. Agent definitions: retain immutable revisions, explicitly reject ambiguous overrides,
   preserve effective initialization through SDK code generation and Playground reuse.
4. Identity: persona remains instructions, not permission; authenticated principal and
   execution IDs remain server-owned. Origin metadata is caller-supplied correlation only.
5. Delivery: idempotent submission, durable cursor replay and repeatable result retrieval;
   disclose Sandbox retention bounds before control-plane import. No mandatory webhook.

## Acceptance gates

- Deterministic checks cover invalid schema, preserved invalid output, tenant isolation,
  idempotent submission, revision immutability, lost-response recovery and cursor replay.
- Python and TypeScript use the same HTTP contract, including new initialization fields.
- Console exposes configuration, effective initialization, capabilities and result validation
  in English and Chinese; inspect real browser behavior, not only DOM/static tests.
- Real cloud: submit through each SDK, wait for remote invocation acceptance, terminate
  the control plane, allow model and Tool calls to finish without it, restart, fetch results,
  verify identity/configuration/result and replay consistency, then close and reconcile resources.
- Record provider/Harness/model protocol/SDK and actual outcomes. Never infer matrix-wide
  verification from a single passing combination. Unverified and failed rows remain explicit.
- Existing unknown resources are reconciled by exact identity; no blind create or write retry.

## Completion tracking

Implementation and four scoped cloud journeys are complete. Python and TypeScript
passed E2B/Pi and Vercel/OpenCode with MiniMax-M3, both model protocols and Exa.
Console configuration-to-result, localization, reuse and cleanup were exercised in a real browser.
Other combinations remain explicitly unverified for the new result contract.
No commit or publication has been performed.

| Ordered concern | Reused implementation | Gap repaired |
| --- | --- | --- |
| Capability contracts | Existing preflight and adapter declarations | Ownership, explicit online dependencies, retention limits, exact fingerprint and scoped observations |
| Result contract | Existing atomic Run completion and artifact persistence | Bounded output schema, original text, deterministic extraction provenance, validation distinct from execution |
| Agent definitions | Existing immutable revisions and optimistic update checks | Output schema participates in definition, override rejection, canonical initialization identity, Console reuse and SDK generation |
| Identity | Existing authenticated tenant/principal and Run execution identity | Shared schema guidance keeps persona separate; regression checks reject forged principal fields |
| Delivery | Existing idempotent submission, persistent events and cursors | SDK missing-key rejection, recovery journey checks, generated programs report invalid output without resubmission |

Existing Agent revision and tenant-boundary tests remain authoritative deterministic
checks. These were reused instead of adding a second registry or identity service.

## Initial implementation checkpoint

- Added bounded optional output schema to the existing initialization compiler and Run completion.
- Preserved invalid output without rerunning tasks; unknown usage is explicit.
- Added capability ownership, online Tool dependency and retention boundaries to preflight.
- Reused saved Agent revisions and server-owned execution identity without new storage/services.
- Added Console schema editor, compatibility inspection, result validation and SDK reuse projection.
- Database-backed verification: 114 files / 359 tests passed before subsequent UI/evidence refinements.
- Fresh E2B/Pi dual-SDK disconnected cloud journey started; not yet a pass.

## Delivery

- Final deterministic gate: 115 files / 364 tests; installed packages: 4 files / 7 tests.
- Both SDKs passed each of the two tested provider/Harness combinations with actual
  control-plane process termination, not merely a client disconnect.
- Ten Sessions across all attempts and GUI acceptance closed; 20 resource operations completed.
- [Evidence and limits](../../testing/evidence/2026-11-29-execution-contracts.md)
- [Result and recovery contract](../execution-result-contract.md)
- [Scoped matrix](../../testing/execution-contract-results.json)
