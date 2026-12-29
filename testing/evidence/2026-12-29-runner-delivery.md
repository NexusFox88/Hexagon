# Review and deliver a change on a connected workstation

2026-12-29 · [Implementation](https://github.com/NexusFox88/Hexagon/tree/768c5d8efdb841ba2149e13b212d96adf9c841c8) · [Run it yourself](../../docs/connected-runner.md#review-a-change-in-the-console) · [Earlier device and ledger tests](2026-12-29-connected-runner.md)

## Native results

[Windows Server 2025](https://github.com/NexusFox88/Hexagon/actions/runs/52430863863/job/162189713867) and [Ubuntu 24.04](https://github.com/NexusFox88/Hexagon/actions/runs/52430863863/job/162189714271) ran the same Python device code, compiled TypeScript client, PostgreSQL control plane, Git and pytest. Both were GitHub-hosted native VMs. The [upstream DevPilot fixture](https://github.com/itsmeavanish/Neo--DevPilot-Agent/blob/aecb25dd44221dd1df0abdf38ee41ca1ca1864bb/tests/fixture_repo.py) is pinned and verified by [the fixture loader](../devpilot_fixture.py).

| Check | Windows | Linux |
| --- | --- | --- |
| INR 500 free shipping, edits preserved, changed approval invalidated | 3/3 tests, 9 recovered events | 3/3 tests, 9 recovered events |
| Lost receipt, SQLite reopen and duplicate dispatch | One write | One write |
| Unconfirmed start or missing receipt after a process exit | Blocked | Blocked |
| Replaced workspace junction or symlink, device revocation | Refused | Refused |
| Stop request to parent and child termination in this run | 0.812 s | 0.312 s |
| Reject, skip, patch only, opt-in Git binary diff, dirty checkout, repair cap, revert, push | 8 scenarios passed | 8 scenarios passed |
| Browser with the standalone shipping example | Chrome, Chinese, 390 px, revert | Chrome, English, 1440 px, push |

The [Git test](../runner_delivery.py) deliberately fails the threshold test, feeds filtered local output into a deterministic adapter and refuses the first approval on the revised patch. The corrected patch passes three tests. A separate exercise reaches two repairs and three failed checks. Only dedicated disposable repositories and local bare remotes are written. The [browser test](../runner-console.mjs) pairs a real CLI process, leaves the page while the check runs, signs back in, requests a repair, checks the downloaded patch digest, approves again, commits, pushes or reverts, and revokes access. The test clipboard stays in browser memory.

## Additional local checks

- `npm run verify` with the pinned fixture and an isolated PostgreSQL database passed 409 tests across 123 files, including source-language and catalog checks. Console dispatch retries use one run. Busy devices leave no extra run. Application and cross-tenant clients cannot retrieve owner review bytes. A changed command cannot reuse a revision.
- `npm run verify:packages` passed 26 tests against the built SDK packages. `npm run verify:backup` returned `verified`.
- `npm run build:local` and `npm run release:check -- --artifact <directory>` produced 621 scanned files and zero file findings. A clean production dependency install and `npm run verify:startup` passed. The Python count job and TypeScript viewer replayed the same three events. The isolated paired job completed with five events.
- Chrome on the compiled distribution completed Chinese desktop push and English 390 px revert. Local source runs also exercised the other two combinations, keyboard dismissal with focus return and the initial pairing screen.
- An additional fault test in this documentation change disconnected the receipt channel after a real Git push, reopened SQLite and temporarily moved the bare remote offline. The local run recorded the original receipt and the next poll returned idle. The original CI links above predate this extra check.

## Limits

This is a source preview. The artifact policy still lists private security contact, third-party and artifact review, package ownership and distribution approval as open. No registry or installer release is claimed. The exercise uses the upstream business scenario with a deterministic repair command. Native Android pairing, production ReAct and Claude Code integrations, a hosted Git provider and independent adoption by the upstream team remain unverified. A worktree is file isolation for trusted tasks, with the OS permissions of the runner account. No new cloud Sandbox or model test was part of this external execution check.
