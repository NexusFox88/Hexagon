# Keep the worker you already run

Suppose a customer closes a tab during an export. Your queue is still processing it. Store a few labels next to that worker and give the reader a cursor. There is no account, background service, sandbox or model to configure. These APIs make no network calls unless you supply a network sink, a database pool, a remote client or a callback that does so.

| What has to survive? | Smallest change | If storage fails |
| --- | --- | --- |
| A useful trace when available | Attach an Observer | Work continues. Check the counters for loss. |
| A specific event after a restart | Call job.emit with a stable source ID | The caller sees an error. Retry the same ID and type. |
| The original result of a write | Wrap that write with EffectStore | Stop dispatching until the destination can prove its outcome. |
| A history shared across machines | [Use an authenticated client](agent-sdk.md) | Keep your local history and retry sync with the original client. |

## Read the same events from two languages

Run these examples in one private directory. Python 3.10+ and Node 22.19+ work with the standard libraries. Node may print an experimental SQLite warning. Applications on Node 20 can still use the network client. The mobile entry point remains a reader for the control plane.

~~~sh
python -m pip install hexagon-agent-sdk==0.6.0
npm install @hexagon_ai/sdk@0.6.0
~~~

~~~python
from hexagon import Hexagon

hx = Hexagon.embedded("jobs.db", scope="shop-7")
job = hx.track("exports", "july")
job.emit("part-1", "csv.ready")
print(job.replay())
hx.close()
~~~

~~~js
import { Hexagon } from '@hexagon_ai/sdk';

const hx = Hexagon.embedded('jobs.db', 'shop-7');
const job = hx.track('exports', 'july');
job.emit('part-2', 'upload.saved');
console.log(job.replay('1'));
hx.close();
~~~

Each reader saves its own last processed ID. Advance it only after processing the event. Replay returns an array of all subsequent labels in order. Use bounded jobs. Local history has no automatic pruning. Reusing a source ID with a different type fails. Call job.finish() once the host knows the outcome. A reader closing its connection has no effect on the worker.

## Listen without taking ownership

~~~python
from hexagon import Observer
obs = Observer.sqlite("trace.db", "exports", "july", scope="shop-7")
for event in obs.tap(events):
    render(event)
obs.close(timeout=1)
~~~

~~~js
import { Observer } from '@hexagon_ai/sdk';
const obs = Observer.sqlite('trace.db', 'exports', 'july', 'shop-7');
for await (const event of obs.tap(events)) render(event);
await obs.close(1000);
~~~

In a long-running worker, close at shutdown. Check the boolean return and obs.stats. A timeout leaves pending work in memory. Terminating the process can lose it. The default capacity of 256 includes the item in flight. A full queue drops the newest event. Unsupported labels and events after close also count as dropped. A sink exception increments failed. Successful callbacks count as delivered. No retries happen automatically.

The default projection accepts started, session, progress, tool_call, tool_result, result, done and error. Only the type crosses the queue. Map framework names before enqueueing. In Python call obs(event), use @obs.observe on a function, or iterate obs.agno(stream). In Node call obs.record(event). In either language pass [obs.langchain()] as the tool callbacks for a single invocation. Remove it to disable observation. No global patches are installed.

The Python sink runs on a daemon thread and must be synchronous. Node uses a worker for the SQLite sink. For custom Node sinks use asynchronous I/O. A CPU-bound callback can still block the event loop. Pass events through the listener independently of business decisions. A listener cannot grant a lease, approve a tool or prevent duplicate dispatch. When a phase must be claimed before execution, use job.capture with a source factory and a stable phase name. A crash after the claim leaves the phase claimed. Check its outcome before creating any new phase.

## Protect one write in an existing application

Keep your permission check, transport and receipt reader. Bind the scope to the authenticated tenant on the backend. Use the same operation key for every attempt. Bind the intent to an immutable version or digest of the exact request, including its destination. The host must authorize every read as well as every write.

~~~python
from hexagon import EffectStore
guard = EffectStore.sqlite("claims.db", scope=shop_id)
result = guard.execute(order_id, intent=request_digest, authorize=can_refund,
                       execute=send_refund, lookup=read_refund)
guard.close()
~~~

~~~js
import { EffectStore } from '@hexagon_ai/sdk';
const guard = EffectStore.sqlite('claims.db', shopId);
const result = await guard.execute(orderId, {
  intent: requestDigest, authorize: canRefund, execute: sendRefund, lookup: readRefund
});
guard.close();
~~~

1. The authorization callback controls a new dispatch. Omitting it permits dispatch. False returns blocked. A unique database row must commit before the winner calls the sender. Keep SDK and transport retries for irreversible requests disabled unless the destination enforces the same idempotency key.
2. Send receives a grant containing scope, key, intent and generation. Bind it to the destination request. Its return value cannot confirm the result. Exceptions propagate. On a timeout, call execute again against the same store and key. Even a crash before the send leaves a claim.
3. Lookup receives that grant. Read the destination's authoritative receipt. Verify the tenant, request, amount and generation against the stored evidence. Return the **stored** grant plus receipt_id and reply, a UTF-8 string up to 64 KiB. Never stamp the current grant onto an unrelated result. Return None or null if evidence is missing. Unknown needs investigation. A missing row never permits redispatch.
4. A matching receipt yields applied and caches the reply. Future calls can read that reply without invoking any callback. Do access control before calling the SDK. This guard cannot control writers that bypass it, guarantee delivery or decide whether to reverse a completed operation.

Python callbacks run synchronously. Node accepts promises. See [the delayed refund](../testing/sdk_release/t07.py) and [the moved CSV](../testing/embedded_hosts/moved.py) for complete implementations.

## Use existing storage

You can pass an idle sqlite3.Connection or node:sqlite DatabaseSync instead of a path. Use one dedicated connection per thread. The SDK leaves borrowed connections open. It refuses to claim inside another transaction. SQLite calls can block while waiting for a lock. Keep the file on a local disk with working locking and restrict access to its directory. In-memory databases are suitable only for disposable tests.

For shared writes, pass an existing psycopg 3 ConnectionPool with the default tuple row factory to EffectStore.from_postgres(pool, scope=shop_id), or await EffectStore.fromPostgres(pool, shopId) with a pg.Pool. Use the primary with a stable schema and one committed transaction per statement. These optional drivers belong to your application. The pool stays open. Only the write guard supports PostgreSQL. Each store creates hx_effects_v1 if missing. Embedded history also uses hx_events_v1 and hx_sync_v1. Scope separates keys inside a trusted database. It cannot protect against another process with raw database access.

## Import, share and leave

- job.import_otlp(trace) or job.importOtlp(trace) takes decoded OTLP JSON. It retains trace and span identifiers for deduplication and emits otel.span. Names, attributes and bodies stay out. Validate source ownership before import. Earlier spans may commit before a malformed one fails.
- job.export() returns a versioned structural snapshot including source IDs. Save it as JSON. Restore a completed snapshot into an empty stream with hx.restore(executor, jobId, snapshot) using the original scope. This checks structure and identity. Only accept snapshots from a trusted producer.
- job.sync(client) copies labels to a remote External Run. Await it in Node. Select the authorized destination first. Once bound, a different remote Run ID fails. Retrying traverses the history again with the same source IDs. It never moves grants, approvals, cached replies or local write authority.
- To remove the integration, detach callbacks, drain, export and close. Keep the original ledger and backups until every operation is reconciled. The SDK never drops your tables. Deleting a claim, replacing the database with an older backup or changing the key can enable a duplicate.
- Restrict database files, backups and snapshots like application data. Labels and identifiers are visible. Receipts contain plaintext replies. Avoid storing credentials, prompts or personal information in any of them.
