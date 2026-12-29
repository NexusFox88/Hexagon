# SDK 0.2.0 release checks

## Archive review

The [manifest](../../sdk/release/0.2.0.sha256) pins the npm tarball, wheel and source distribution. The release owner has admin access to NexusFox88/Hexagon and private vulnerability reporting is enabled. [Report a vulnerability privately](https://github.com/NexusFox88/Hexagon/security/advisories/new).

The file allowlist in [audit.py](../sdk_release/audit.py) matched the three built archives. Python modules and compiled JavaScript and declarations matched the checkout. Each package ships the Apache-2.0 license. No upstream DevPilot code, fonts, logos, bundled dependencies or credentials are included. Both Python files passed `twine check --strict`. The npm dry run completed. The GitHub archive review covers these three files only. Check public registry availability separately before using package names.

## Install and recovery

Installed the wheel in a clean virtual environment and the tarball in an independent Node project. `npm run verify:packages` passed 26 tests. `npm run verify:backup` passed the database recovery check.

Copied [recover.py](../sdk_release/recover.py) and [observe.mjs](../sdk_release/observe.mjs) next to each other in the consumer project. Ran `python -I recover.py /absolute/path/to/production-build` with a production build and PostgreSQL tools available. The test creates its own cluster and API on loopback. Never point fault injection at a customer installation.

- Dropped the HTTP response after acceptance. A repeated submission recovered the same job. A second claim returned 409.
- Killed and restarted the API. Stopped the dedicated PostgreSQL cluster immediately and restarted it with WAL recovery. Before the pool fix, idle connection loss terminated the API with exit code 1. After the fix, the API process survived the database restart in both language runs.
- Python, Node and the mobile reader recovered the same five events. The action had one receipt. Active queries still surface failures to the caller. Reconcile uncertain outcomes before retrying.

## Real cloud runs

Each installed SDK started its own E2B session with Pi 1.5.2 and MiniMax-M3. Each uploaded a unique file, started a run, retried the submission with the original key, disconnected the observer and killed the isolated control plane while the run was active. On restart the submission resolved to the original run. Replay resumed from a cursor and terminated with `stream.end`. A follow-up recovered the file value. A second language read the result. Python observed 67 and 21 rows across the two runs, Node observed 58 and 22. Both cloud sessions were closed and both sandbox deletions completed. Identifiers remain in private evidence.

## Embedded consumer

Mounted the [optional adapter](../../examples/devpilot/README.md) in a private checkout of itsmeavanish/Neo--DevPilot-Agent at `aecb25dd44221dd1df0abdf38ee41ca1ca1864bb`. The upstream application ran with its lifespan enabled. ReAct and Claude Code both used a real model, edited the target file and passed all three fixture tests independently. The patched app returned 13 and 7 timeline events respectively in one run. Counts vary by model execution.

The authenticated reader reopened the same timeline. Missing credentials, a foreign executor and a changed request under an existing key were rejected. TypeScript passed and both Android and iOS Metro exports included the mobile SDK and route. This covers an isolated integration, including upstream handlers. Physical devices, upstream deployment and customer production traffic were outside this run.
