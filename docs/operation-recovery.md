# Recover the answer to an interrupted tool call

For a tool that writes to an external system, [guard the first attempt and recover its receipt](effect-recipes/README.md) with SDK 0.6.0. The guide includes six runnable failure cases.

A worker commits a refund, then exits before it can return the result. A second insert hits a unique constraint. The customer was paid once, but the next step in the agent sees an error. A row count alone misses that failure.

With SDK 0.4.0, use a stable operation key and load the reply from the same immutable receipt as the effect. Keep your current queue and tool implementation. Hexagon stores references. Only your backend sees the reply.

## Resume a pending call

Use your authenticated application's tenant and the run ID you saved before starting work. The examples assume `receipts` is a tenant-scoped read-only store. Its lookup returns a verified row or null. The operation must already have been claimed. Use the same immutable intent revision on every attempt.

```python
job = client.tracked(run_id)
op = job.operation("refund_42")
result = op.recover("order42_v1", receipts.lookup)
if result["outcome"] == "unknown":
    return hold_for_review(run_id)
return result["reply"]
```

```ts
const job = await client.tracked(runId);
const result = await job.operation("refund_42").recover(
  "order42_v1", op => receipts.lookup(op)
);
if (result.outcome === "unknown") return holdForReview(runId);
return result.reply;
```

Return the reply to the **same** pending tool call. A confirmed refusal can carry an error reply. Preserve that distinction when constructing your framework's tool message. Completing an operation does not automatically finish the run.

## What the lookup must verify

1. At original dispatch, persist the run, operation, intent and generation from the one-time grant. Bind the intent to the immutable business request, including amount, recipient and revision when applicable. Never reuse the key for another call.
2. Record the business result with the effect, or read it back from an authoritative destination. Check its identity and contents against the original request. Keep a stable receipt ID. A response assembled from an unrelated row is unsafe even if the payload looks plausible.
3. Establish that the original writer can no longer change the outcome. Keep a separate, stable stop ID tied to that generation. Process exit alone does not stop a queued remote request.
4. Look up the record under the authenticated tenant. Return the stored binding and evidence, never a blind copy of the caller's current grant over an old receipt.

| Lookup field | Source |
|---|---|
| `run_id`, `operation_id`, `intent_ref`, `generation` | Original dispatch record |
| `outcome` | `applied` or an authoritative `not_applied` decision |
| `receipt_id`, `stop_id` | Distinct nonzero lowercase UUIDs for effect and writer evidence |
| `reply` | Original application-level tool result, kept off the event stream |

A missing row, stale replica or pending request must return Python `None` or TypeScript `null`. If a receipt is unavailable even after settlement, the SDK cannot reconstruct the reply. It returns `unknown` without changing the ledger. An inconsistent binding, conflicting decision, missing field or callback error stops recovery. Investigate instead of granting another attempt.

The SDK checks references, not the truth of your business data. Never call a payment endpoint from the lookup. A returned row must be immutable, including its reply. Untrusted frontends should never authorize recovery.

## Set a read budget

One lookup is the default. To tolerate short read lag, set `max_reads=3, delay_ms=250` in Python or pass `{ maxReads: 3, delayMs: 250 }` as the third TypeScript argument. Only empty results consume another attempt. Set your own I/O deadlines. The ranges are 1 to 100 reads and 0 to 60,000 ms between reads. The result includes `reads`.

In the [synthetic payment trial](https://github.com/NexusFox88/hexagon-recovery-examples/actions/runs/53080023192) two reads were too early for three cases. Three worked for those fixtures. Production backoff depends on the destination. Leave an unresolved operation active and schedule another read or hand it to an operator. Never interpret an exhausted budget as permission to pay again.

## Give every reader its own cursor

```python
for event in job.replay(view.last_saved_id or "0"):
    view.save_event_and_cursor(event)
```

```ts
for await (const event of job.replay(view.lastSavedId ?? "0")) {
  await view.saveEventAndCursor(event);
}
```

The first iteration captures the current last event ID. Each iterator fetches pages independently and ends at that ID, even if new events arrive. Each event includes its application data. Scope the view by tenant, server, audience and run. Commit the row and cursor together, then resume from that decimal string. If the local rows disappear, rebuild from zero. A cursor ahead of history or a missing ID is an error.

Use [watch](external-runs.md) for live updates and a managed SQLite view. A blocked observer never owns the writer transaction. External SSE reads at most 32 events per database fetch on the updated server. REST history retains its 500-row page size. Existing servers also support both new SDK methods.
