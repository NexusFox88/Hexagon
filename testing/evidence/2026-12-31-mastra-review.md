# Mastra workflow restart during a coding task

[Example](../../examples/integrations/mastra/README.md). Node 24.8.0, Mastra Core 1.91.0, LibSQL 1.35.1, Zod 4.6.7, released Hexagon TypeScript SDK 0.3.0.

## Remote execution

A host provisioned a fresh E2B session with Pi 1.5.2 and a configured remote model. The workspace contained a failing Python refund function and its test file. The function deduplicated by amount, dropping distinct refunds of equal value.

1. The workflow suspended for approval. The control plane listed zero Runs for the session.
2. A fresh worker approved dispatch. The service listed one Run. Mastra persisted the observation step. The host killed the worker with SIGKILL while the remote Run was queued.
3. A fresh process reopened the same workflow database. The observation returned the original Run ID and completed state. The service still listed one Run.
4. The downloaded artifact matched the expected syntax tree, changing both uses of the set key from amount to reference. After checking that match, a separate isolated Python invocation reproduced the failure on the original and passed three original checks plus two additional cases on the normalized correction.
5. The session closed. The control plane recorded completed create and delete operations.

## Local failure cases

`node verify.mjs` exercised five paths with real workflow persistence and a test receiver. Cancellation, rejection of stale or changed resume data, and denied approval used this receiver. The remote experiment covered the successful code change and process restart. It did not exercise cloud cancellation or in-agent approval.
