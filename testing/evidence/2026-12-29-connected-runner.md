# Connected Runner and Action Ledger acceptance

2026-12-29 · [Implementation under test](https://github.com/NexusFox88/Hexagon/tree/0f3041a) · [Product plan](../../docs/plans/2026-12-29-external-runs.md) · [Try the runner](../../docs/connected-runner.md)

## Native execution

[Windows Server 2025](https://github.com/NexusFox88/Hexagon/actions/runs/52424013526/job/162166840068) and [Ubuntu 24.04](https://github.com/NexusFox88/Hexagon/actions/runs/52424013526/job/162166840351) passed the same seven-run journey. These were GitHub-hosted virtual machines. Each job used its native process APIs, a real local PostgreSQL instance on loopback, the HTTP server, an installed Python SDK, the compiled TypeScript SDK and a temporary Git repository. No device, database or provider credentials were provisioned by a user.

| Scenario | Windows | Linux |
| --- | --- | --- |
| [DevPilot INR 500 repair](https://github.com/itsmeavanish/Neo--DevPilot-Agent/blob/aecb25dd44221dd1df0abdf38ee41ca1ca1864bb/tests/fixture_repo.py) | 1 failed, 2 passed before. 3 passed, 0 skipped after | Same |
| Stale patch after approval | A fresh review was required. Old approval refused | Same |
| Viewer closed while work continued | All nine events recovered, one success | Same |
| Original dirty file and isolated checkout | File bytes preserved, checkout removed | Same |
| Lost receipt, ledger reopen and duplicate dispatch | Exactly one write for that action | Same |
| Missing start response | Unknown outcome blocked another action | Same |
| Process exited after a write and before receipt persistence | Open intent survived. No duplicate write | Same |
| Workspace swapped for a directory link | Junction refused | Symlink refused |
| Injected heartbeat and receipt loss | Tree stopped, failed receipt reconciled | Same |
| Live cancellation of parent and child | 0.766 s | 0.336 s |
| Revoke device and try another poll | Refused | Refused |
| Cross-language read and idempotent dispatch | TypeScript checked all seven runs | Same |

Cancellation timings measure one sample per hosted job, from the API cancellation request to process and state checks. Both PID checks were positive before cancellation and negative afterward. No latency percentile is inferred.

The [initial provisioning attempt](https://github.com/NexusFox88/Hexagon/actions/runs/52423228021) failed before the test. The next run used a private socket path on Linux and explicitly scoped access for the Windows account in its disposable directory. [Both four-run jobs passed](https://github.com/NexusFox88/Hexagon/actions/runs/52423406425). The seven-run results above add a crash after a real effect, a directory substitution and network-loss handling.

## How to reproduce

[Workflow](../../.github/workflows/connected-runner.yml) · [Database and fixture setup](../runner-ci.py) · [Python business journey](../runner-native.py) · [TypeScript cross-check](../runner-native.ts) · [Permissions and concurrency tests](../connected-runners.test.ts)

For local reproduction, set `TEST_DATABASE_URL` to an isolated PostgreSQL database whose owner can create schemas. Put the pinned file above in a directory named by `HEXAGON_DEVPILOT_FIXTURE` as `fixture_repo.py`. Install dependencies with `npm ci` and provide Python 3.12 with pytest. The test verifies the upstream hash before using the fixture.

```sh
node --import tsx testing/runner-native.ts
npm test -- testing/connected-runners.test.ts testing/external-runs.test.ts
```

On the development host the seven-run journey also passed. `npm run verify` passed 407 tests across 123 files with the two pinned upstream files present. `npm run verify:packages` passed 24 tests across seven files. These include overlapping checks. `npm run verify:backup` passed the existing backup and restore gate. A compiled distribution passed startup, restart, a production-only offline dependency installation, the cross-SDK batch example and the [paired device example](../../examples/external-runs/paired_job.py). The artifact check scanned 615 files with zero findings. [GitHub Verify](https://github.com/NexusFox88/Hexagon/actions/runs/52424013713) and [public identity](https://github.com/NexusFox88/Hexagon/actions/runs/52424013667) passed on the tested revision. Local logs are in `.local/runner-1229/`.

## Scope and remaining work

The tests used the actual upstream business fixture and its known fix. The authorized operator supplied the patch. The tests made scripted owner decisions, injected failures and invoked the real CLI and task processes. The previous [parser and replay test](2026-12-29-external-runs.md) is separate. This run did not use an Android phone, physical Windows laptop, independent user, WAN connection, live DevPilot deployment, model inference or a cloud sandbox. It verifies execution on the two operating systems. It does not establish a customer adoption or a full ReAct / Claude Code pilot.

The ledger stops replay when an outcome is unknown. The owner must verify external side effects independently. A trusted device reports stop status. Hardware attestation and guarantees for detached remote work are outside this result. Automatic merge, commit, push, undo, repair loops, Console management, automatic retention and physical-device testing remain open. The GitHub source preview is separate from the v0.1.1 installer and public package registries.
