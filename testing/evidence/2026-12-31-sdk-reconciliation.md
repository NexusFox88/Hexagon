# Interrupted workers and SDK 0.2.1

On 2026-12-31 I tested the three files in the [archive manifest](../../sdk/release/0.2.1.sha256). The distribution scope is limited to the GitHub release. The two SDKs have no new runtime dependencies.

## Reproduction

- Ran `npm run check`, `npm run verify` (417 tests), `npm run verify:packages` (28 tests against built packages) with isolated PostgreSQL and `python3 -m unittest discover -s testing/sdk_release`. The external journey exercises both clients against the same API. It covers a stale cursor, concurrent completion, idempotent replay, conflicting evidence and cross-tenant access.
- Installed the wheel and ran `python examples/external-runs/reconcile.py` against an isolated local production build. A child exits without replying. A committed reservation left four of five units. An explicit rejection left five. Both had one terminal event after two attempts to submit the same receipt. Without a committed decision the run remained open. This example uses disposable evidence and intentionally leaves that run unresolved.
- Ran the optional DevPilot adapter with scripted ReAct and Claude Code events, real HTTP, PostgreSQL and filesystem writes. Killed the server after one edit and before a tool result. The restarted adapter checked the original cursor and accepted the supervisor and edit receipt references. A second restart and identical request produced no additional event or edit. This tests the failure boundary independently of model timing.

## Cloud acceptance

Installed the Python wheel and Node archive into separate consumer environments. Each ran two turns with Pi 1.5.2 on E2B using MiniMax-M3. Killed the dedicated control plane during the first turn and restarted PostgreSQL. Retrying the original submission returned its original ID. Cursor replay and a follow-up read of a unique file succeeded. Python observed 58 and 22 events. TypeScript observed 75 and 23. Both sessions closed and both sandbox delete operations completed. Resource IDs and provider details remain in private evidence.

The cloud test covers managed runs. External workers require their own stop and operation records. Hexagon validates the shape and ordering of a reconciliation, never the truth of an operator's statement about a remote system.
