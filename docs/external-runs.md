# Keep an existing worker running when a viewer leaves

**Local development preview.** Use the server and both SDKs built from the same checkout with migrations `023-external-runs`, `024-connected-runners` and `025-runner-delivery`. Published v0.1.1 predates this API.

An external run records work your backend already owns. A background job can export a report, run a test suite or invoke an agent. Your worker starts the work, posts small progress events and records the result. Hexagon persists the ordered timeline. Closing a viewer leaves the worker alone.

Use a managed Session and Run when Hexagon should dispatch work to a Sandbox. External records never enter that queue. They require no model, cloud account, Sandbox or device registration.

For new integrations, start with the [three-line worker adapter](agent-sdk.md) and the browser and React Native timeline. The methods below expose the underlying protocol.

## Try it with a file

Use a private test workspace with the matching local control plane running. The commands below run at the root of a built local distribution. For a source checkout, build the TypeScript SDK first with `npm --prefix sdk/typescript run build`. The Python client requires Python 3.10+. The SQLite observer uses Node's built-in SQLite module, tested on Node 24.8.0. On Node 20 supply your own timeline store.

```sh
view=$(mktemp -d)
printf 'one\ntwo\nthree\n' > "$view/input.txt"
run=$(PYTHONPATH=sdk/python python3 examples/external-runs/count.py "$view/input.txt")
node examples/external-runs/watch.mjs "$run" "$view"
node examples/external-runs/watch.mjs "$run" "$view"
```

Both reads show the same three events with IDs 1 through 3. The second process opens the committed view and checks for a tail. It never calls the counter. The example uses `Hexagon.local()` in trusted processes on the control-plane host. For a remote application, keep its bearer token on your backend. Verify the end user's access to a job before opening a view. A tenant token grants access to other external runs in the same tenant.

## Report work from a background job

Start or enqueue the job independently of the browser connection. Persist the job ID in your application before the first request. A duplicate create returns the existing record. Only your scheduler can decide which worker owns the actual operation.

```python
spec = {"executor": "reporting", "external_id": job.id, "workspace_ref": "reports"}
run = client.create_external_run(spec)
event = {"type": "report.ready", "source_id": "file-1",
         "data": {"summary": "The report is ready to review.", "rows": 72}}
client.append_external_event(run["id"], event)
client.finish_external_run(run["id"], {
    "state": "completed", "source_id": "final", "data": {"rows": 72}
})
```

If a write response is lost, send the same event with the same `source_id`. A lost acknowledgment from an external command is a different problem. Reconcile that command against the executor's receipt before considering a retry. Keep a durable outbox in your application if work must continue during a control-plane outage.

## Open a new view

```python
from hexagon import SQLiteTimeline

with SQLiteTimeline(private_directory / "view.db") as view:
    for row in client.follow_external_run(run_id, view):
        render(row["id"], row["type"], row["data"])
```

```ts
import { openSQLiteTimeline } from 'hexagon-agent-sdk';

const view = await openSQLiteTimeline(privateFile);
try {
  for await (const row of client.followExternalRun(runId, view, { signal })) {
    render(row.id, row.type, row.data);
  }
} finally {
  view.close();
}
```

Start with an empty view or upsert by run and event ID. Each new invocation checks access before returning cached data, replays saved rows, then subscribes after the last committed row. An automatic retry within an invocation skips rows it already delivered. If eight records reached a device but only six survived a restart, the first request for the tail starts after six. An empty file rebuilds from zero. A hole in the saved sequence fails explicitly. To rebuild, keep the damaged file for diagnosis and open a fresh private file.

Keep one writer per view. Separate files by tenant, environment and audience. Protect the directory and remove it when access ends. SQLite holds plaintext summaries. A custom store implements `read(run)` in ascending order and `append(run, row)` as an atomic insert keyed by run and sequence. A storage failure stops observation. Follow retries transport failures, 429 and server errors up to five consecutive times by default, backing off from 250 ms to 4 s. Stop a TypeScript observer with an abort signal, or close the Python iterator. Neither operation requests cancellation.

## HTTP contract

All paths below start with `/v1/external-runs`. Use an owner or application bearer token. Unknown or foreign run IDs return 404.

| Request | Result |
| --- | --- |
| `POST` collection | `{executor, external_id, workspace_ref?}` returns 201 and a running record with `run.started` at ID 1. Reuse of the tenant, executor and external ID returns 200. Changing its workspace label returns 409. |
| `GET` collection | Filter by `executor`, `external_id` or `workspace_ref`. Newest first. `limit` defaults to 25, maximum 100. Use `next_offset` for the next page. |
| `GET /{id}` | Read `state`, `last_id`, labels and timestamps. |
| `POST /{id}/events` | Send `{source_id, type, data, expected_after?}`. Returns the committed event. Identical retries return it even after completion. Reusing a source with different content returns 409. |
| `GET /{id}/events?after=N` | Return up to 500 events strictly after N. Continue with the last returned ID until empty. |
| `GET /{id}/stream` | SSE replay followed by live delivery. Explicit `after` takes precedence over `Last-Event-ID`. Default 0. A cursor beyond the latest commit returns 409. |
| `POST /{id}/cancel` | Record `run.cancelling` once. A terminal result stays terminal. The producer must observe the request and stop its own work. |
| `POST /{id}/finish` | Send `{source_id, state, data, expected_after?}`. One of `completed`, `failed` or `cancelled` seals the timeline. Cancellation requires a prior request and a producer-supplied `data.stop_receipt` reference. A completed or failed operation can win a cancellation race. |

- IDs and cursors are decimal strings. Only external sequences start at one and are gapless per run. Managed Run event IDs may skip. A stale `expected_after` returns `event_order_conflict`. Read the intervening events before deciding what to do.
- References are opaque labels up to 192 characters, starting with an ASCII letter or digit. Remaining characters can also include `._:/@-`. They convey no device or file access. Event types are at most 96 characters. The server reserves `run.*`, `runner.*` and `stream.*`.
- Send a sanitized JSON object of at most 64 KiB per event. Strip prompts, tokens, raw files, command output and credentials at the producer. Common credential fields are rejected as a second check. Keep sensitive evidence in your own access-controlled storage.
- The low-level streams `stream_external_run` and `streamExternalRun` emit `id`, `type` and `data`. The last persisted row is `run.completed`, `run.failed` or `run.cancelled`. The final `stream.end` frame carries state without an ID. Never infer success from a closed socket. See [the data-line adapter](../examples/external-runs/phone.py) for clients that only understand JSON in SSE data lines.
- This preview retains history until operator cleanup. For device-bound actions, use [Connected Runner](connected-runner.md). Its receipt and review rules take precedence over producer-only cancellation. A producer cannot supply a substitute device receipt. History expiry is still pending. See [scope and verification](../testing/evidence/2026-12-29-external-runs.md).

## A worker stopped after calling a tool

A worker can commit an edit and die before reporting it. Reopen the original run with `client.tracked(run_id)` and read `job.recovery()`. This reads the last committed event and its cursor without claiming the work. A missing tool result leaves the effect unknown.

Before closing an interrupted job, verify that no worker can still write and check the specific operation in the destination system. Bind both records to the run and cursor and keep them in your own durable store. A timeout, a missing row on a replica or a lost connection cannot establish a negative result. Leave the run open if either record is missing.

```python
point = job.recovery()
# The application looks up both records for this exact operation.
proof = audit.verified_effect(job.id, point["after"])
if proof is not None and point["state"] in ("running", "cancelling"):
    job.reconcile(point, stop_id=proof.stop_id, receipt_id=proof.receipt_id,
                  outcome=proof.outcome)
```

The TypeScript equivalent is `await job.reconcile(await job.recovery(), evidence)` when the evidence matches that exact checkpoint. Save the original checkpoint and evidence together **before** submitting. Use separate opaque UUIDs for the supervisor and destination records. Send only those references and the verified outcome (`applied` or `not_applied`). A lost response permits repeating the identical request. A changed cursor or conflicting report requires a fresh investigation.

The workflow ends as `failed` even if its last write succeeded. A reader can inspect `resolution.outcome` separately. Hexagon never repeats the tool, compensates for it or inspects your receipt store. Reconciliation is a trusted backend operation. Keep it out of untrusted clients.

Try the [SQLite reservation example](../examples/external-runs/reconcile.py) on a disposable instance. It demonstrates a committed reservation, an explicit rejection and a missing decision.
