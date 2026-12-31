# Recovering a write after a lost response

Verified 2026-12-31 with Python 3.12, the released Hexagon SDK 0.3.0 wheel, a local control plane and PostgreSQL. The [reproduction](../../examples/integrations/strands/README.md) exercises application code. The results below do not establish upstream adoption.

## Local failure injection

- `python replay.py --baseline` created two SQLite rows. `python replay.py` created two in the baseline and one with the operation guard. Strands 1.71.0 used SnapshotSessionManager, local file storage and a recorded model turn. A process exited with status 71 after the insert had committed. A separate worker resumed the saved after_model checkpoint. The guarded tool result contained the original ticket ID and the agent reached end_turn.
- `python verify.py` passed three cases. The fixture rejected absent, ambiguous, wrong-run, wrong-step, wrong-revision, wrong-generation and empty receipts. Changing intent did not dispatch again. The holder of a matching receipt could recover the previous result.
- A separate fault injection killed the control plane and stopped PostgreSQL in immediate mode after a lost reply. The operation remained active after restart. The retry did not enter the write callback. Reconciliation returned the original ID.
- `PRAISONAI_TELEMETRY_DISABLED=true python workflow.py` ran with PraisonAI 1.13.0. A deterministic timeout produced four in-memory ticket writes with the stock callable step. The guarded path produced one, surfaced a failed workflow until reconciliation and returned the same ticket on restart.

## Cloud acceptance

The private harness used separate sessions with Pi 1.5.2 on E2B, a configured model connection and five synthetic CSV rows. The two approved amounts were 2,400 and 875 cents. The first row appeared twice. A pending return and a denied return were excluded.

- Strands called [returns_tool](../../examples/integrations/strands/returns_task.py). The test wrapper exited with code 71 immediately after the server accepted the first submission. Resuming the original checkpoint submitted the same key a second time. Both IDs matched and the session contained one run. The orchestrating model turn was recorded. The delegated job ran with a real model in the cloud sandbox.
- A separate PraisonAI AgentFlow test ran against bf05b2a and the 1.13.0 distribution. Three processes each lost the first receipt and retried once, including after completion. All six submissions mapped to one run. The final offline checks also rejected a destination returning two different IDs and an unavailable destination.
- For each session, structured output passed schema validation. Downloaded `approved-total.json` contained the same integer, 3275. Both session closures and both provider delete operations completed. Resource identifiers and connection information remain in private test records.

## Scope

These tests cover one authorized request at a time. The destination either enforces a stable request key or stores the operation generation with a committed receipt. A missing receipt is inconclusive. Neither an application timeout nor an operation record alone establishes whether a remote mutation ran.
