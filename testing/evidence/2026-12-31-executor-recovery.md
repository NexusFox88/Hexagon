# Recovering an executor receipt

The [consumer example](../../examples/integrations/agent_framework/README.md) used Microsoft Agent Framework Core 1.29.0. It exercises a custom executor that hands off one batch. It cannot deduplicate arbitrary tool calls inside a model turn.

## Process termination

`python replay.py` printed two jobs with fresh keys and one with a stable key. Both runs used the framework's file checkpoint storage and a local SQLite receiver. The worker exited with status 71 after committing the first job. The parent restored the previous checkpoint.

`python test_dispatch.py` passed four tests. They cover a missing acknowledgement, the final checkpoint, scope changes and an edited instruction. The final checkpoint test supplies an object without a submit method to prove the original receipt is available offline.

## Cloud runs

The first version used the released Python SDK 0.3.0, one E2B sandbox, Pi 1.5.2 and a configured remote model. A child process exited after remote acceptance. A fresh process resumed from the last successful superstep. Two submissions resolved to one Run. The structured result and the downloaded JSON report both gave 3,275 approved cents. The session closed and creation and deletion both reached completed.

A second experiment added recovery from a completed workflow checkpoint. The submitter exited with status 71, the first restart recovered the same Run and the second restart recovered its ID without a submit client. The control plane listed one Run throughout. A separate E2B provisioning request lost its response during that experiment. The Run was cancelled before model execution. Provider lookups by operation and session returned zero matches. The operation remained unconfirmed and the test session was still closing. No second creation was attempted for that request. The second experiment establishes receipt recovery only.
