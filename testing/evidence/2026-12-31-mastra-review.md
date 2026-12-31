# Mastra workflow restart during a coding task

[Example](../../examples/integrations/mastra/README.md). Node 24.8.0, Mastra Core 1.91.0, LibSQL 1.35.1, Zod 4.6.7, released Hexagon TypeScript SDK 0.3.0.

## Remote execution

A host provisioned a fresh E2B session with Pi 1.5.2 and a configured remote model. The workspace contained a failing Python refund function and its test file. The function deduplicated by amount, dropping distinct refunds of equal value.

1. The workflow suspended for approval. The control plane listed zero Runs for the session.
2. A fresh worker approved dispatch. The service listed one Run. Mastra persisted the observation step. The host killed the worker with SIGKILL while the remote Run was queued.
3. A fresh process reopened the same workflow database. The observation returned the original Run ID and completed state. The service still listed one Run.
4. The downloaded artifact matched the expected syntax tree, changing both uses of the set key from amount to reference. After checking that match, a separate isolated Python invocation reproduced the failure on the original and passed three original checks plus two additional cases on the normalized correction.
5. The session closed. The control plane recorded completed create and delete operations.

## Worker exit before the workflow receives a Run ID

A second E2B session ran the same refund task. A wrapper around the released SDK killed the process after the control plane returned the Run but before the wrapper returned to the workflow. The test harness recorded the response for comparison. The workflow had no observation receipt.

After 18 seconds, a fresh process called `run.restart()` on the original workflow. The wrapper compared all three submission arguments with the original request. The control plane returned the same Run ID. The service listed one Run after dispatch, one after restart and one after the final check. The artifact matched the expected syntax tree and the agent reported all three checks passing. The session closed with both create and delete operations completed.

## Local failure cases

`node verify.mjs` exercised six paths with real workflow persistence and a test receiver. Cancellation, rejection of stale or changed resume data, and denied approval used this receiver. The remote experiments covered two worker exit points and successful code changes. They did not exercise cloud cancellation or in-agent approval.
