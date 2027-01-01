# SDK 0.5.0 candidate acceptance

[Plan](../../docs/effect-delivery-plan.md) · [Six recipes](../../docs/effect-recipes/README.md) · [Trial consumer](https://github.com/NexusFox88/hexagon-recovery-examples/tree/b9aaa5d3d9febea288329054cb9831b6ddf836d3/recovery050)

On macOS, built the Python wheel, source distribution and Node archive with npm run release:sdk:build. Installed the wheel and npm archive into clean consumer directories. Used the existing compiled plane and disposable PostgreSQL. No production accounts or payment services in these tests.

- npm run check passed. The source language, external operations and SDK interoperability files passed 13 tests with PostgreSQL. Python release discovery passed 16 tests.
- testing/sdk_release/recover.py with observe.mjs passed in both directions. Lost response, uncommitted database transaction, worker exit, API and database restart, replay across 504 events, cross-language receipt readback and a separate authorization all passed. A racing claimant could read the receipt but could not execute twice. Review state and conflicting intent stopped dispatch.
- Agent Failure Lab and LangGraph 1.3.6 ran in fresh workers with SQLite checkpoints and a loopback order service. Bare HTTP retry and bare worker restart each recorded two orders. Protected variants each returned the first receipt with one row.
- Agent Recovery Bench rc5 passed all 30 built-in cases. A separate case held a stale read after three inspections and confirmed on the fourth. A cached unauthorized retry was counted by the independent grader despite one payment. The initial attempt in the simulator is already dispatched, so only the read side is exercised there.
- Agno 3.0.10 and 3.3.7 ran three iterations with distinct provider call IDs and a scripted HTTP endpoint. Both agent endings produced three charges in the bare control and one in the guarded case. A separate approval succeeded.
- Harbour at abf2524 ran the Go overlay with the race detector. Two version logs and an interrupted relay produced four unique events. Replay verified every remaining suffix. No claim about live interleaving.
- Growovo at 9f92e69 ran eight offline claim scenarios. One unique match recovered the stored ID. Seven ambiguous or mismatched observations stayed unknown. No live channel was involved.

These are integration exercises run by the SDK author. They do not demonstrate upstream adoption, production settlement or managed cloud execution.
