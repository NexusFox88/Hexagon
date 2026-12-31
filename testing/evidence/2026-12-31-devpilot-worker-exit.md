# A stopped worker and a successful edit

On December 31 I tested the [optional upstream change](https://github.com/itsmeavanish/Neo--DevPilot-Agent/commit/5e73417d3f630f06a938e5f4d2ab5d237d52bd10) and then repeated the exercise with a clean copy of [DevPilot 34c8ce6](https://github.com/itsmeavanish/Neo--DevPilot-Agent/tree/34c8ce672734c2388b789c3890e2063e249bcdda) and the [standalone adapter](../../examples/devpilot/README.md). The latter path needs no upstream merge. Both used the Python SDK 0.2.1, a dedicated local API and PostgreSQL on macOS.

The shop charges for delivery on orders of exactly 500. A real model used each handler to fix the comparison in an isolated copy of the shop. I ran the original three tests in a separate process. Both edits passed. The device was a loopback-paired test device.

## Fault injection

I instrumented the acceptance process at the SDK event boundary. After the changed file was visible, the process received SIGKILL just before it could persist the next tool result (ReAct) or the final done event (Claude Code). The latter handler did not emit a separate tool result for this edit. The control plane continued running.

| Handler | Last committed event | After verification | Business effect |
| --- | --- | --- | --- |
| ReAct | 6, agent.tool_call | 7, run.failed | applied |
| Claude Code | 5, agent.tool_call | 6, run.failed | applied |

These sequence numbers describe this run. Other prompts can produce a different number of calls.

1. Wait for the killed process and the other members of its process group to exit. Save a stop record for the original run and cursor.
2. Check the expected syntax tree, check that the test file is unchanged and run the three tests. Store a separate receipt against that run and cursor. This isolated fixture has a single writer.
3. Start a new backend process. Resubmit the original request with the original UUID. Read the checkpoint and send the two receipt references to the admin route.
4. Start another fresh process. Repeat the identical confirmation and verify that the timeline still has one claim and one terminal event. The file bytes and modification time stayed unchanged. A changed request with the original UUID returned 409.

An earlier ReAct attempt stopped before editing. Another changed an argument name as well as the comparison. Neither qualified as the exact edit. I narrowed the prompt to the single comparison and used a fresh fixture for each trial.

This check cannot establish the outcome of an arbitrary remote write. In production a trusted operator must rule out other writers and verify the specific operation at its destination. A missing receipt leaves the run open. The [public scripted regression](https://github.com/NexusFox88/hexagon-recovery-examples/actions/runs/52925316518) reproduces the interruption without a model or provider key. The [separate managed-run tests](2026-12-31-sdk-reconciliation.md) cover cloud sandboxes.
