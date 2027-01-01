# Reproducing a worker restart from one checkout

[Host matrix](../../docs/effect-delivery-plan.md) · [Trial scripts](https://github.com/NexusFox88/hexagon-recovery-examples/tree/c3a9fc794bf233790859780753bccfe58ce6e6bf/recovery050#run-on-your-machine) · [Ubuntu run](https://github.com/NexusFox88/hexagon-recovery-examples/actions/runs/53123402590)

The Linux runner passed nine launcher tests, then ran `python3 recovery050/trial.py all` in 96 seconds. The command includes setup and shutdown. This is one measurement on a hosted runner. The workflow passed an unusable database address and client directory to check isolation. The launcher created a temporary home and started its own API and PostgreSQL. The tests used the public Python SDK 0.5.0 and the control plane at e6cda8f. No cloud sandbox, hosted model or external payment service was used.

| Experiment | Observed result |
| --- | --- |
| Agent Failure Lab and LangGraph | A lost response and a crash before checkpoint each caused two unguarded orders. With a receipt, one order kept its original ID. Three refund strategies left one row each. The replies differed. Only the saved reply restored the original success after withdrawal. |
| Agent Recovery Bench | 30 of 30 built-in cases passed. The merged case caught a cached retry without permission. Three stale reads left an open result and the fourth confirmed it. |
| Agno 3.0.10 and 3.3.7 | The model failed after the tool returned. Three calls produced three charges in the control and one with receipt lookup. Dropping the bank reply then failing the model produced two calls with one protected charge. Cancelling the caller also preserved the first receipt. |
| Harbour | Both logs started at line one. After relay restart, one reader caught up and the other read three remaining lines. Four distinct records survived. |
| Growovo | A single matching synthetic snapshot recovered a receipt. Seven inconclusive snapshots remained unresolved. No remote post was sent. |

The [first Linux run](https://github.com/NexusFox88/hexagon-recovery-examples/actions/runs/53122747586) failed during cleanup. The service keeps its PID file after stopping. The launcher now checks whether the process still exists and preserves the workspace on an invalid PID, a live process, a permission error, a database PID file or a workspace lock. The final run removed its workspace.

The host tests are downstream experiments. They do not demonstrate adoption in the upstream products.
