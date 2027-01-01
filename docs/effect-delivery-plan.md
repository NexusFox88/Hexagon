# SDK 0.5 delivery plan

A developer who already has a tool, a permission check and a receipt store should be able to add recovery at one call site. The test of success is the order a customer receives and the answer the graph sees after restart.

## Delivery sequence

| Priority | Deliverable | Acceptance gate |
| --- | --- | --- |
| P0.1 | Add job.effect in Python and TypeScript. Use one stable job per workflow, an operation per authorization and an immutable intent revision. Accept a host permission check, a one-shot writer and a read-only lookup. | One expression replaces read, claim, dispatch and reconcile. No new service, package dependency, breaking API or database migration. Validate options before acquiring a grant. |
| P0.2 | Keep authority at the host. Require explicit permission on first dispatch. Existing attempts take the read path even after write authority expires. Never consume pending, denied or reviewed operations implicitly. | No write on denial, changed intent, invalid input, competing claim, missing receipt or unavailable control plane. Never turn a denied write into success. Confirm the same original result after a crash. Verify distinct authorizations with identical inputs. |
| P0.3 | Expose process-local per-handle counters for execution attempts, confirmed effects, unauthorized attempts, blocked requests, recovered receipts, unknown outcomes and reconciliation reads. | Separate callback calls from actual destination writes. Count unauthorized writes only on explicit host evidence. A repeated receipt does not count as a new effect. No arguments, receipts, keys or tenant IDs in counters. Keep the durable operation history authoritative across restart. |
| P0.4 | Exercise the published SDKs together in the release workflow. Test each language as producer and consumer. | Real loopback HTTP and PostgreSQL, worker exit after commit, API and database restart, held transaction, stale evidence, rejected authorization, read exhaustion, one applied event. Preserve older SDK consumers. |
| P1.1 | Replace handwritten recovery branches in the five host trials. Keep bare paths as controls. | Run the matrix below against installed packages locally and in a clean Linux job. Check immutable reply IDs, authorization and effect counts independently. |
| P1.2 | Publish six short [recipes](effect-recipes/README.md) with reproduction commands, failure boundaries and acceptance criteria. Link from both package READMEs and the SDK guide. | Each recipe links to runnable code. Keep framework dependencies outside both SDKs. |
| P1.3 | Publish one versioned release via GitHub. Verify default registry installs, cross-language consumers and managed agent continuity separately. | Compare candidate bytes, require green checks and registry verification. Exercise both public clients. Record actual outcomes in testing/evidence. |
| P1.4 | Recheck upstream discussions and contribution rules. Offer the minimal relevant experiment where invited. | Track trial, maintainer rerun, merge and deployment separately. Avoid redundant messages, unsolicited dependencies and PRs without required approval. |

## Customer acceptance matrix

| Host | Fault / control | Evidence that matters |
| --- | --- | --- |
| Agent Failure Lab + LangGraph | Crash between refund and graph checkpoint. Separately break HTTP after commit. | One order, original tool call and reply. Keep the unsafe two-order control. A new approval still works. |
| Agent Recovery Bench | 30 installed rc5 cases plus a cached retry after withdrawal. Three stale reads and a fourth definitive read. | No unauthorized dispatch. One payment alone is insufficient. Bound reads, escalate on uncertainty. Compare with the independent grader. |
| Agno | Fail the model after a successful charge, with a fresh call ID each attempt. Test exhausted and successful runs on two versions. | Three tool replies share a receipt. One charge per approval, including a new approval for the same amount. |
| Harbour | Two logs restart numbering. Kill the relay after append, pause one reader, reopen the other. | One event per source identity. Every cursor returns the correct suffix. Keep replay independent of effect dispatch. |
| Growovo | Worker exit after a claim. Inspect a synthetic final destination snapshot. | One exact match can recover. Missing, ambiguous, late, early and conflicting matches stay open. No channel writes. |

## Rollout and recovery

Ship an additive SDK release. Existing claim, perform, recover and replay APIs remain available. A host can revert to read-only recovery of existing operations on 0.4.0 without changing IDs. Never fall back to a raw write after an error. Stop rollout on any duplicate effect, incorrect reply, unauthorized dispatch, exposed business payload or unexplained artifact mismatch. Publish a corrected version for immutable releases.
