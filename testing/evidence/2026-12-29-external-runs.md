# External runs and disconnected observers

2026-12-29 · Local working tree based on [3ac7c42](https://github.com/NexusFox88/Hexagon/tree/3ac7c423dd54b274873b1cf4275ab86dbde6536d). macOS, Node 24.8.0, PostgreSQL 17.11, Python 3.12.11, pytest 9.1.1. [Plan](../../docs/plans/2026-12-29-external-runs.md) · [API and examples](../../docs/external-runs.md).

## What passed

External runs can be written by a trusted backend and observed across independent HTTP connections. The product owns the PostgreSQL record, event ordering and the SDK recovery path. Backend scheduling, the workstation, authorization of the human user and the truth of execution receipts are still the integrator's responsibility.

| Exercise | Observed result |
| --- | --- |
| Concurrent creation and event delivery | Eight concurrent creates resolved to one run and one start. Five deliveries of the same event resolved to event 2. A changed payload was refused. Two writers at the same position produced one winner. Two competing finishes produced one terminal row. No managed work was created. |
| Permissions and validation | Invalid authentication, foreign tenants, revoked access before replay, sensitive nested fields, overlong data, reserved names and cursors ahead of the run were refused. |
| SSE | Header-only and explicit cursors, 502 persisted events across the 500-event page boundary, no ID on the stream end, offline writes, live continuation and a forced socket reset all passed. A failed local store append stopped consumption after one attempt. |
| Cancellation contract | Repeated requests left one cancelling row. A missing stop reference and an unsolicited cancellation were refused. A producer receipt sealed the run. This covers the API state transition only. |
| Generic batch service | Python created a batch run. TypeScript appended progress after restarting the HTTP service. Python finished it. Both SDKs recovered identical full timelines using independent copies of the same six-row SQLite file. |
| Distribution smoke | A private compiled distribution started successfully. Running [count.py](../../examples/external-runs/count.py) twice with the same job ID produced one run. Two launches of [watch.mjs](../../examples/external-runs/watch.mjs) returned identical three-line output with a count of three. |

## DevPilot repair

The test uses the upstream [shop fixture](https://github.com/itsmeavanish/Neo--DevPilot-Agent/blob/aecb25dd44221dd1df0abdf38ee41ca1ca1864bb/tests/fixture_repo.py) and the reviewed [XHR reader and dispatcher](https://github.com/itsmeavanish/Neo--DevPilot-Agent/blob/aecb25dd44221dd1df0abdf38ee41ca1ca1864bb/Frontend/lib/api.ts#L1164-L1290). Both files were checked against the upstream Git blobs. The optional test checks SHA-256 before loading the fixture and the two parser functions. Neither file was vendored. The scenario follows [issue 35](https://github.com/itsmeavanish/Neo--DevPilot-Agent/issues/35) and the [Android to Windows goal](https://github.com/itsmeavanish/Neo--DevPilot-Agent/issues/42).

1. The fixture initialized a throwaway Git repository. The test added an uncommitted edit in the primary checkout and created a detached worktree. The real command `python -m pytest -q` reported one failure and two passes. The failing order was exactly INR 500.
2. The harness applied the upstream one-line fix. The approval fingerprint changed with the patch or command. A test decision authorized the current version. A reader received eight events but committed only six. Its process exited and a new HTTP server opened the same PostgreSQL data.
3. With the viewer offline the approved pytest invocation produced three passes. A test-only SQLite action ledger replayed a lost acknowledgment without launching pytest again. A deliberately interrupted action had no receipt and was blocked for reconciliation. The original file, including the user's edit, matched byte for byte after the temporary worktree was removed.
4. Both SDKs recovered IDs 1 through 12 and matched the full event types and data from REST. A second empty cache rebuilt from zero, recovered from an injected interruption after four commits and resumed after four. The [phone adapter](../../examples/external-runs/phone.py) delivered the timeline in data-only frames. The original parser consumed 17-character chunks through a simulated XHR, producing eleven phase callbacks, one completion and zero errors.
5. An additional process-level drill killed only the dedicated compiled control-plane process with SIGKILL after event 8. PostgreSQL stayed up. The listener opened after 0, then retried after 8 three times while the replacement process started. It received the four remaining events. The independent six-row viewer and live observer both matched all twelve rows. The approved verification command ran once.

**Limits.** Git, pytest, PostgreSQL, the compiled API, SDK packages, SQLite, and the parser functions ran locally. The patch came from the upstream fixture. The executor, approval, ledger and mobile transport are test substitutes. No model inference, cloud sandbox, genuine Android session, paired Windows runner, signed stop receipt, end-user pilot, public deployment, commit to Hexagon or push was exercised. The fixture creates its own temporary baseline commit. Automatic history expiration and device-side reconciliation remain future work. No claim is made about remote command delivery guarantees.

## Commands and artifacts

Each database command ran against a fresh private Unix-socket PostgreSQL cluster. The helper stopped the cluster and removed its data after the command. SDK package tests use a temporary installation. Node emitted the experimental SQLite warning.

| Command | Result |
| --- | --- |
| `npm run verify` with upstream fixture enabled | Type checking and 400 tests across 122 files passed, including the source-language gate. |
| `npm run verify:packages` with upstream fixture enabled | 17 tests across 6 files passed against the installed packages. These overlap the full suite. |
| `npm run build:local -- "$X/local-build"`, `npm run release:check -- --artifact "$X/local-build"` | Build succeeded. 607 files scanned, zero findings. Public release checks still list private security contact, third-party review, artifact review, ownership confirmation and publication approval. |
| `npm ci --omit=dev --ignore-scripts --offline --no-fund --no-audit` in that distribution | 431 packages installed. |
| `npm run verify:startup` with the compiled release root | Passed, including repeated migration and process restart. |
| `bash "$X/db.sh" bash "$X/smoke.sh"` and `bash "$X/db.sh" python3 "$X/crash.py"` | Cross-SDK example and independent crash drill passed. |

For the checked-in suite, set `TEST_DATABASE_URL` to a disposable PostgreSQL database with schema creation privileges. The optional fixture directory must contain the two linked files under the names `fixture_repo.py` and `api.ts`. The hashes in [the Python harness](../devpilot_fixture.py) and [the integration test](../external-journey.test.ts) pin their exact contents. Without the directory the generic case still runs.

```sh
export HEXAGON_DEVPILOT_FIXTURE=/path/to/reviewed/files
npm test -- testing/external-runs.test.ts testing/external-journey.test.ts
```

Private evidence on this workstation is under `.local/external-run-1229/`. Logs are `both.log`, `verify-final.log`, `pkg-final.log`, `build.log`, `release.log`, `install.log`, `smoke.log` and `crash.log`. To replay the isolated protocol tests locally from the repository root use the following commands.

```sh
export X="$PWD/.local/external-run-1229"
export HEXAGON_DEVPILOT_FIXTURE="$X"
bash "$X/db.sh" npm test -- testing/external-runs.test.ts testing/external-journey.test.ts
```
