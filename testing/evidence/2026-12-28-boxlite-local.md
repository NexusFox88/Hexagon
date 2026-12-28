# BoxLite local developer preview verification · 2026-12-28

[Plan and release criteria](../../docs/plans/2026-12-28-boxlite-local-first-agent.md) · [Build and use](../../docs/boxlite.md)

## What ran

One Apple Silicon Mac, macOS 26.7.3, host Node 24.8.0 (ABI 137), embedded BoxLite Node binding 0.18.0, PostgreSQL 17.10, Linux arm64 guest, Python 3.12, Node 22.19.0, Pi 1.5.2. The model was remote MiniMax-M3 via Messages at api.minimaxi.com. The tests used a dedicated local test configuration, including explicit permission to provide the model key to Pi. A normal user supplies their own model credentials. No cloud sandbox account was configured in the independent bundle trials.

The packaged guest manifest was `sha256:cf36738dcf8365a3071aa60b5dead591150d72e1e89f759929d2185f48dbbb55`. The archive contains the executable, compiled controller, console, both SDKs, private database tooling, OCI layout, component inventory and guest dependency lock. Archive integrity and OCI layer integrity are checked separately. This build has no public publisher signature or notarization.

## Bundle trials

Each measured download used a fresh HOME, extraction directory, database and BoxLite cache. The test harness supplied the model configuration before launch, set PATH to `/usr/bin:/bin` and supplied an invalid remote BoxLite URL. No interactive typing, real WAN latency, public distribution or Gatekeeper quarantine time was measured. These are same-host engineering trials. Database startup, validation, real inference and the post-close download are included.

| Attempt | Network profile | Download | Through extraction | Command to verified artifact | Through cleanup and reread |
| --- | --- | ---: | ---: | ---: | ---: |
| Initial development bundle | loopback, 12 MiB/s | 20.839 s | 25.882 s | Failed | Native check could not find sysctl. Cancelled, no VM allocated. |
| Fixed controller PATH | loopback, 12 MiB/s | 20.842 s | 24.368 s | 48.7 s | 74.839 s |
| Locked guest, 262,182,343 bytes | loopback, 20 Mbps | 104.928 s | 109.058 s | 47.710 s | 158.348 s |
| Parallel load, 8 s database probe | loopback, 100 Mbps | 20.968 s | 26.818 s | Failed | Stopped before database initialization or Run creation. Probe budget raised to 45 s with dedicated errors. |
| Final build, 262,186,597 bytes | loopback, 100 Mbps | 20.975 s | 25.758 s | 52.685 s | 80.688 s |

The final archive `hexagon-boxlite-macos-arm64.tar.gz` has SHA-256 `3f41c4ff0fef7e659cc3015588f6ee2f3e4289884faf3d437ff66f4b6cae829e`. A separate checksum verification succeeded. The archive listing contained no workspace master key, owner, database credential file, first-task journal, service log, .env, Git or .local directories. A limited plaintext search for the test model key across 22 service logs, engine logs, descriptors, first-task journals and exports returned no matches. This check does not establish guest key isolation.

Earlier source bring-up also exposed guest `/tmp` mount boundaries and engine contention between the launcher and controller. The connector now writes through bounded stdin, and only the controller holds the embedded engine. The controller has a fixed system PATH. The model is not called by doctor. The macOS bundle exceeded the suggested 150 MiB launcher budget because the whole guest and database ship together.

## Real VM and model results

- Real CLI verification required a completed Run, nonempty model output, an artifact belonging to this Session and Run, and the exact 19 bytes `Hello from Hexagon\n`. SHA-256 was `ff1e45828a4a539980e0bb0a45b3cebaaeb0446649ec3aa703a7424c05039429`. After closure the same artifact was readable and the dedicated engine had no remaining VM directories. Reopening the saved task made no new submission.
- `npm run verify:boxlite -- --allow-two-model-runs` ran Python and TypeScript independently in a running test workspace. Both disconnected from an actual stream, reconnected to the same Run, completed and read the file after closure. The REST observer persisted the first six events and their actual cursor, then replayed after it. Python recovered 124/124 events, TypeScript 128/128. Resuming after the eighth observed event lost exactly two in each negative control. Same-key submissions returned the original Run. Different input with the same key was refused.
- During a separate random challenge, Pi received a unique value and an append-once instruction. After `harness.running` the test stopped the local control plane and database, waited 12 seconds, and started them again. It recovered 101 events, one harness start, the original Run ID and one 37-byte line. Session closure, reread and zero remaining boxes were verified. An earlier source recovery independently reconstructed 77/77 events.
- `npm run verify:boxlite:native` exercised real detached process recovery, duplicate names, foreign tenant and foreign Session denial, empty and 131,073-byte random binary files with spaces in their paths, symlink/traversal rejection, exit status 7, Runtime bootstrap, loopback HTTP 401 with a wrong token, authenticated health and cleanup.
- Separate **cloud regression** used the existing Vercel sandbox test account with native model credential delivery. Python and TypeScript each ran the file tutorial, disconnected/reconnected, closed and reread the artifact. Both processes exited 0. No deployment was performed.

## Safety and user experience

- In a temporary pseudo-terminal, declining at the model consent prompt produced no task journal or VM. A concurrent launch was rejected. Hosted mode was rejected. A deliberately missing workspace master key prevented startup. Restoring the original key allowed restart and stop.
- Reserving 8787 forced selection of a different loopback port. The SDK and launcher recovered the previous file after restarting on the new port. Ambient DATABASE_URL did not select a database. Backup and restore were retested after preserving the Unix socket host in both the PostgreSQL command environment and verification destination.
- Chrome via Playwright exercised English and Simplified Chinese, each at 1365 px light and 390 px dark. The connection dialog showed only a name input, with no sandbox secret. A real connection was saved. Playground required explicit guest consent before generating code, switched between Python and TypeScript and linked to a Session with the retained file. No page errors or horizontal viewport overflow in the tested path.
- `npm run check`, `npm run verify` (119 files, 384 tests including source language and console catalog checks), `npm run verify:packages`, `npm run verify:startup`, `npm run verify:backup` and `git diff --check` passed. The smoke database and trial identities were isolated. Private resource IDs, model output, private paths and credentials are excluded here.

## Release boundary

The measurements establish feasibility on one host. They do not meet the planned per-platform two-machine, twenty cold starts, warm-run matrix or five novice-user trials. Linux KVM, sleep/power loss, full crash/TTL fault injection, production download resumption, signing, distribution license review, public installation and version rollback remain unverified. The preview permits guest-visible model keys with consent and unrestricted guest egress. It does not offer native key isolation or offline model inference. Do not advertise a population-wide five-minute guarantee.
