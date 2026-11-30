# Execution contracts: audit, repairs and acceptance

Date: 2026-11-29. No commit or publication authorized or performed.

## Scope

Reuse existing Run/Session storage, immutable Agent revisions, authentication,
idempotency and event cursors. Add explicit capability/retention boundaries,
optional structured output and matching Console/SDK configuration. No new daemon,
proxy, webhook requirement or Sandbox-to-control-plane connection.

## Failures retained

1. E2B/Pi initial TypeScript and Python cloud attempts completed model and Sandbox-local
   Tool work with the control-plane process terminated, but final answers contained prose
   before JSON. Output validation correctly returned invalid, preserving the text and
   performing no automatic task replay. Both resources closed. Shared final-output
   guidance was strengthened on both initial and subsequent turns.
2. A follow-up TypeScript acceptance attempt produced valid JSON, but the test incorrectly
   expected the public Run response to contain the private submission idempotency key.
   The SDK serialized an undefined key, creating an additional test Run. Both executions
   used only search and the test workspace file; both completed and the resource closed.
   The test now retains its submitted key. Python and TypeScript now reject missing,
   blank, non-string or overlong keys before HTTP. This attempt is not a journey pass.
3. Audit found initialization digests depended on JSON key order. Canonical hashing now
   survives JSONB key reordering, with an explicit algorithm identifier. Historical
   initialization snapshots are retained unchanged.
4. Strict whole-answer JSON validation was insufficient for MiniMax replies containing
   prose or Markdown fences. Contract v2 deterministically extracts only a complete final
   JSON block, validates it without coercion and records the source. Raw text stays intact;
   callers can require whole_response. No LLM repair call or automatic task replay exists.
5. Browser acceptance found compatibility checks required a task prompt and offline
   language changes could clear direct-Session forms. Preflight now validates only the
   definition; offline cached drafts remain editable with an explicit stale-data notice.
   Generated Python/TS programs exit 2 for invalid output, preserving their original journal.

## Deterministic and installed-package checks

- Initial database-backed full verification: 114 files / 359 tests passed.
- Follow-up full verification: 114 files / 360 tests passed.
- Installed Python wheel and TypeScript tarball gate: 4 files / 7 tests passed.
- Dedicated key validation, canonical initialization and native Harness configuration
  checks passed; final full gate is recorded after completion below.
- These checks are not real provider execution evidence.

## Real cloud

Fresh result-contract journeys use `tooling/cloud-serverless.ts --autonomous --result-contract`.
They kill the managed control-plane process group after remote invocation acceptance,
leave a 120-second quiet window with no Sandbox observer requests, and require remote
completion before reattachment. Restart then imports results, verifies schema/identity,
repeats result retrieval and submission by the original key, checks event replay,
pauses/wakes the workspace and verifies file bytes plus native conversation continuation.

Private attempt journals, resource IDs and logs remain in `.local/autonomous-acceptance/`
and `.local/execution-contract-*.log`. The final four scoped journeys passed; no matrix-wide
pass is claimed. Previously deferred old resource outcomes are not relabeled as cleaned.

## Console

Actual browser observations include English invalid-JSON feedback and corrected input,
Chinese schema configuration and live compatibility preflight, structured-result display
from a real cloud Run, effective initialization JSON, and generated Python/TypeScript
code retaining output_schema. English/light and Chinese/dark UI were visually reviewed.
Keyboard Tab reaches the send action from preflight; only the form panel scrolls, while
actions stay visible. During actual process shutdown, switching Chinese to English
retained identity and schema and showed stale data. A real GUI-created Vercel/Pi Session
returned the configured identity in valid JSON; UI close was confirmed closed through
the API. This GUI journey had no Tool and is not claimed as a disconnected journey.

## Browser follow-up

The actual E2B/Pi Python result displays final-JSON extraction provenance. Reusing its
initialization and checking compatibility with an empty task returns the matching scoped
`observed` record. Editing the task clears the old assessment. The independently created
GUI Session retained its initialization and result after confirmed closure. Browser task
was finished after these checks; no browser-created resource was left open.

## Final real-cloud outcomes

| Sandbox | Harness | SDK | MiniMax-M3 protocol | Offline execution, recovery, pause/wake, files/conversation | Cleanup |
| --- | --- | --- | --- | --- | --- |
| E2B | Pi 1.5.2 | TypeScript | Anthropic-compatible | Passed | Closed |
| E2B | Pi 1.5.2 | Python | OpenAI-compatible | Passed | Closed |
| Vercel | OpenCode 1.2.27 | TypeScript | Anthropic-compatible | Passed | Closed |
| Vercel | OpenCode 1.2.27 | Python | OpenAI-compatible | Passed | Closed |

All four used a real Sandbox-local Exa search. Each stopped the managed control-plane
process group and had at least 120 seconds without observer requests to the Sandbox.
Remote completion preceded reattachment. Results were then imported and retrieved,
the original submission key returned the same Run, and cursor replay excluded prior
events. The second turn read the actual existing file and recalled the distinct first-turn
conversation marker. OpenCode additionally retained the same native session ID.
Both first and resumed answers passed output validation. Python responses exercised
JSON fence/suffix extraction; TypeScript responses parsed as whole-response JSON.

See [machine-readable current contract results](../execution-contract-results.json).
The remaining 172 historical matrix cells are explicitly not reverified for this contract;
their previous status is retained, including declared unsupported OCI combinations.
No arbitrary Harness, schema, prompt or provider billing guarantee follows from these tests.

## Final verification commands

- `TEST_DATABASE_URL=postgres://hexagon@127.0.0.1:55432/hexagon npm run verify`:
  115 test files, 364 tests passed; final log `.local/execution-contract-delivery-verify.log`.
- `TEST_DATABASE_URL=postgres://hexagon@127.0.0.1:55432/hexagon npm run verify:packages`:
  installed Python wheel and TypeScript tarball, 4 files / 7 tests passed;
  `.local/execution-contract-v2-packages.log`. This is separate from real cloud execution.
- `node --import tsx tooling/cloud-serverless.ts e2b pi --autonomous --result-contract`:
  both SDK journeys passed, exit 0. Inherited HTTP proxy variables were removed.
- `node --import tsx tooling/cloud-serverless.ts vercel opencode --autonomous --result-contract`:
  both SDK journeys passed, exit 0; same clean network environment.
- `python3 tooling/check-product-docs.py`: passed, no inventory/link/fence errors.
- Final `npx tsc --noEmit`: passed after installing all four scoped observations.

## Resource accounting

The private audit includes successful journeys, prior failed attempts and the GUI-created
Session: 10 of 10 Sessions closed, 20 resource operations completed. Exact provider IDs
remain in `.local/execution-contract-cleanup.json` for reconciliation. Three pre-existing
cancelling Runs associated with previously deferred provider issues were not part of this
work and are not counted as cleaned. No support request, commit or publication occurred.

After the final managed service restart, fresh preflight through the shared Console
initialization projector matched all four recorded fingerprints and returned `observed`.
Compatibility and source-language tests passed again (2 files / 6 tests). The service
was left running locally with the new code and evidence loaded. Repository-wide
`git diff --check` still reports pre-existing whitespace in unrelated product docs;
the scoped implementation diff check passed.
