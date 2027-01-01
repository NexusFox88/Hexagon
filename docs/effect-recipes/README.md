# Recover an interrupted tool

A card processor recorded the charge. Your worker stopped before the agent got the receipt. Which part of the next attempt should run? The receipt lookup. Put the permission check and the writer behind the same stable operation ID.

| Start with the failure you see | What to check |
| --- | --- |
| [A LangGraph worker dies before its checkpoint](langgraph.md) | The resumed tool receives the original order ID. |
| [Agno calls the same tool three times](agno.md) | Three tool calls share one business authorization. |
| [The HTTP connection closes after commit](http.md) | An empty lookup leaves the operation open. |
| [Two build logs both start at line one](harbour.md) | Reader progress survives a relay restart. |
| [A retry returns a cached receipt after approval expires](bench.md) | Count unauthorized requests even if only one payment exists. |
| [A worker finds two plausible remote records](readback.md) | Keep ambiguous evidence out of the success path. |

## Try a failure before connecting your app

On Apple silicon or Linux x86-64, start with [the local trial](https://github.com/NexusFox88/hexagon-recovery-examples/tree/c3a9fc794bf233790859780753bccfe58ce6e6bf/recovery050#run-on-your-machine). You'll need Git, Node 24 with npm, Python 3.10+ and uv. Run as a regular user.

```sh
git clone --depth 1 https://github.com/NexusFox88/hexagon-recovery-examples.git
cd hexagon-recovery-examples
python3 recovery050/trial.py
```

A worker crashes just after a $25 refund. Look at the reply after restart. A second insert fails. Checking the order tells the agent the shop already refunded it. Reading the saved reply gives the agent the original `done`. Each path leaves one refund.

The script downloads the test projects, starts a private API and PostgreSQL instance and removes the workspace after shutdown. It uses the published Python SDK with synthetic data. To test a different failure, pass the case name, for example `python3 recovery050/trial.py agno`. Harbour also needs Go 1.27.5 with race support and a C compiler. For JavaScript examples or a hosted machine, use the fork instructions below.

[Fork the examples](https://github.com/NexusFox88/hexagon-recovery-examples/fork). Open **Actions**, choose **Receipt and cursor recovery**, then **Run workflow** on `main`. Select a case below. The runner starts a temporary control plane and uses test data. You can leave your provider keys out of it.

| If your user asks… | Select | Check the result |
| --- | --- | --- |
| Did the shop get my order before the connection dropped? | `order` | A queued request can still commit after a lookup returns empty. Keep the original order ID. |
| Why did my agent report an error after a [successful refund](langgraph.md#recover-the-refund-reply)? | `payment` | Compare the three replies for a single refund. Then check for a payment request after permission was withdrawn. |
| Will an agent retry charge me again? | `agno` | Count the bank writes when the caller leaves or the next model request fails. |
| Will I miss build output after reconnecting? | `harbour` | Both logs start at line one. Each reader should get its own remaining lines. |
| Which remote record belongs to my job? | `readback` | Two plausible matches leave the outcome open. |
| What if a worker exits just after [approval](https://github.com/NexusFox88/hexagon-recovery-examples/tree/ebd8b22ce6657824562fa20ad8f9a91757ea5195/dsh-approvals)? | `approval` | A saved ticket can restore the reply. A claim alone cannot. |

For TypeScript, choose [`eve`](https://github.com/NexusFox88/hexagon-recovery-examples/tree/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/eve-orders). Two $5 orders can belong to the same turn. A retry can get a new call ID. The [order handler](https://github.com/NexusFox88/hexagon-recovery-examples/tree/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/eve-orders/order.ts) checks for one matching host approval and uses its ID for recovery. If the host cannot tell the orders apart, it refuses to write. This exercise uses Eve's argument resolver with a scripted sequence of calls.

## Connect your existing backend

[Install the SDK](../agent-sdk.md#install-the-sdk). Start with a test control plane. The host owns the approval, the tool and the receipt store. Choose an opaque job ID from your scheduler. Use one operation ID per logical authorization, even if the model changes its tool call ID. The intent must identify immutable inputs. Check them against the approved request in your backend. Never accept these identities from untrusted model output.

```python
job = client.track("checkout", checkout.id)
result = job.effect(
    approval.id, intent=approval.revision, authorize=approval.can_submit,
    execute=shop.submit, lookup=shop.find_receipt,
)
counts = job.effect_metrics.snapshot()
```

```ts
const job = await client.track("checkout", checkout.id)
const result = await job.effect(approval.id, {
  intent: approval.revision,
  authorize: () => approval.canSubmit(),
  execute: grant => shop.submit(grant),
  lookup: grant => shop.findReceipt(grant),
})
const counts = job.effectMetrics.snapshot()
```

Use synchronous functions in Python. Node callbacks may return promises. The examples use application functions. See the [runnable checkout](https://github.com/NexusFox88/hexagon-recovery-examples/blob/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/recovery050/orders.py) for an implementation.

1. **authorize** checks current write permission and returns a boolean. Only a new operation invokes it. False returns `blocked` without creating a grant. An outstanding review, including an approved review, also returns `blocked`. Use the explicit reviewed operation API for those records. Check read permission separately on every request.
2. **execute** gets the one-time grant. Recheck authorization atomically with the business write when possible. The initial permission check cannot fence a remote revocation. Record the grant binding and reply at the destination. The callback's return value is ignored. Never configure hidden retries on a non-idempotent write.
3. **lookup** receives the operation snapshot. Find the original grant's [immutable receipt](../operation-recovery.md#what-the-lookup-must-verify) under the authenticated tenant. Return the stored run ID, operation ID, generation, intent reference, decision, separate stable receipt and writer-stop UUIDs, and original reply. Never mint evidence while reading. Return None or null if the outcome is unclear. The SDK never sends the private reply to the control plane.

An applied result carries the original reply. A definitive `not_applied` carries the refusal. Neither outcome authorizes another attempt. For `blocked` stop and check permission or review state. For `unknown` retain the IDs and defer the decision. A callback or network error propagates. After a possible dispatch, call `job.operation(id).recover(intent, lookup)` for read-only reconciliation. A missing operation raises an error there. Never invent another key after a timeout.

The writer may stop between the grant and the first request. That window also requires reconciliation. An existing operation bypasses write authorization and execution. A concurrent claimant can see an empty read while the winner is still running. The default is one lookup. Set max_reads and delay_ms in Python or maxReads and delayMs in TypeScript. Set I/O timeouts in the host.

## Interpreting the counters

Each job handle keeps its own counters for calls through effect. Snapshot returns a copy. A fresh handle starts at zero. No metrics are uploaded. Audit actual effects across processes against the destination and the persisted operation events.

| Snapshot key | Unit |
| --- | --- |
| execution_attempts | Entries into the host writer, including writers that throw. |
| confirmed_effects | Distinct operation IDs observed as applied by this handle. A restored receipt can confirm an earlier worker's effect. |
| blocked_attempts | Requests stopped by preflight or review state. No destination call is counted. |
| unauthorized_attempts | Actual unauthorized destination requests explicitly reported by the host with `job.effect_metrics.record_unauthorized_attempt()` or `job.effectMetrics.recordUnauthorizedAttempt()`. A zero without a host audit proves nothing. |
| recovered_receipts | Successful receipt reads on an existing attempt, including definitive refusals and repeated reads. |
| unknown_outcomes | Calls that exhausted their read budget or threw during dispatch or reconciliation. A process killed mid-call cannot report its own death. |
| reconciliation_reads | Lookup invocations including the first read after a write, misses and errors. |

Do not sum distinct confirmations across handles. Record a host audit finding once at its source. A rejected preflight and a request that reached the bank without permission describe different events.

## Reproduce the six experiments

Use a disposable plane. Follow the [pinned checkout and environment instructions](https://github.com/NexusFox88/hexagon-recovery-examples/blob/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/recovery050/README.md) after cloning the trial repository. Each page gives a command from its repository root.

```sh
git clone https://github.com/NexusFox88/hexagon-recovery-examples.git
cd hexagon-recovery-examples
git checkout 2f162fd39f7553a05875701c74f6d7b9ff61a2b2
```

The examples use synthetic inputs, local processes and scripted model responses. The Linux job creates a fresh PostgreSQL database. No payment account is required.
