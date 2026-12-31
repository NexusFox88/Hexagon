# Did the last attempt write anything?

A worker writes a report and dies before the scheduler sees a response. Reopening a chat, retrying a heartbeat or changing models can all give the next attempt a new ID. Keep the customer request stable across those attempts.

[Reproduce a lost ticket receipt in Strands or PraisonAI](strands/README.md) with a worker crash or a timed-out write.

[Recover the original Run after a Microsoft Agent Framework worker dies](agent_framework/README.md). The example covers a lost acknowledgement and a second restart after the last checkpoint.

[Compare two refund prompts with Kitaru](kitaru_returns/README.md). Check what survives a crash after the remote job starts or the score lands.

[Resume a Mastra coding task after the worker exits](mastra/README.md) and check the original patch before closing the session.

## Try the failure window

Use the control plane from this release with migrations 026 and 027 applied. The examples below use a running local control plane. They need no model or sandbox account. From a checkout, copy one demo into an empty directory and install the corresponding [verified archive](../../sdk/release/0.3.0.sha256).

```sh
work=$(mktemp -d)
cp examples/integrations/recover.py examples/integrations/recover.mjs "$work/"
cd "$work"

python3 -m venv py
py/bin/python -m pip install https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon_agent_sdk-0.3.0-py3-none-any.whl
py/bin/python recover.py

npm install https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon-agent-sdk-0.3.0.tgz
node recover.mjs
```

Each demo writes one temporary report. It skips the acknowledgement, opens the run again and compares the report with the pending grant. Look for `Recovered one report` and a run ID. Paste that ID into **Infrastructure → Runners → Inspect an external run**. The two demos use separate jobs.

## Add a write to an existing worker

```ts
const job = await client.track('orders', order.requestId);
const step = job.operation('reserve');
const result = await step.perform(order.revisionId, grant => orders.reserveOnce(order, grant));
if (result.state !== 'applied') return showReceiptStatus(result.state);
```

The host supplies `orders.reserveOnce`. It verifies the order, checks the current principal and records the result at the destination. In Python the equivalent is `job.operation("reserve").perform(revision_id, reserve_once)`. A repeated call reads the prior state. A concurrent loser can receive a conflict. Only a successful new claim permits the callback to start. Reread on conflict or transport failure.

- Use opaque IDs for the tenant's job, step and immutable intent. Two legitimate orders with equal parameters need different IDs. Reject changed parameters on an existing intent.
- Return `{outcome, receipt_id, stop_id}` after verification. The outcome is `applied` or `not_applied`. The two UUIDs point to separate durable evidence records. A timeout, an empty search result and a worker exit code are insufficient.
- An interrupted write stays `active` until the authorized backend verifies that the original executor stopped **and** checks the intended effect. Match the exact run, operation, generation, intent and version. Call `resolve` with that snapshot and the two recorded references. If the destination cannot answer, keep the operation open. Hexagon checks identity, state and concurrency. The host verifies what actually happened.
- For a human gate, pass `{generation: workerGeneration}` as the third argument, or `review={"generation": worker_generation}` in Python. The first call requests approval. An owner approves the exact request in the Console. The next matching call may execute once. On worker replacement, revoke the old unused grant, then explicitly create a new step. A started write requires reconciliation first.
- An application token belongs on a trusted backend. It can initiate its own ordinary jobs. Keep owner decisions and untrusted model inputs separate. Scope each adapter to an authenticated assignment and recheck at dispatch. Never put credentials, prompts, tool arguments, filesystem paths or raw errors in events.

### Child results

Use `await parent.receive(child.id)` after a child reaches a terminal state. Both runs must belong to the same tenant and explicit workspace. The returned operation is a durable inbox entry. Only one parent can bind that child. Reopening the entry gives its current state even if the first notification was lost.

```ts
const { operation: item } = await parent.receive(child.id);
if (item.state !== 'approved') return displayStatus(item.state);
const inbox = parent.operation(item.operation_id);
const grant = await inbox.claim(item);
await inbox.resolve(grant, await consumeOnce(grant));
```

Here `approved` means the inbox item is available for consumption. It grants no permission to run another protected tool. Check the actual child result before choosing a branch. If consumption lost its acknowledgement, reconcile against the consumer's record. A retry must never start the parent over.

## One check in two hosts

The [binding](check.mjs) reads a JavaScript module as bytes and runs Node's syntax checker over stdin. It does not import the module or run package scripts. Only a syntax pass counts as a positive check. A report is stored in the operator directory. Use a dedicated test file first.

1. Create a private directory with mode 0700 outside any repository or writable workspace. Copy `check.mjs` into it and install the Node archive there. Provision a mode 0600 `client.json` with fields `base` and `token` using a scoped application credential. Use a loopback address or a verified HTTPS endpoint.
2. Add `task.json` with the actual company ID, agent ID, issue ID and an absolute source path. The operator assigns a round and a fresh UUID for the review. No client message or wake can choose those values.
3. Configure [Paperclip](paperclip/README.md) or [Paseo](paseo/README.md). Inspect the pending request in the Console. Approve it once and run the check again. The other client should see the same result.
4. For a new task or a new file revision, create a new authorized round. Do not recycle a pending operation. Store private evidence outside version control. To retire the trial, stop new wakes, resolve outstanding work and revoke its application credential.

```json
{
  "company": "company-id",
  "agent": "agent-id",
  "task": "issue-id",
  "round": "review-1",
  "source": "/absolute/path/to/module.mjs",
  "review": { "generation": "f6e0391a-a017-438b-a71f-28817a11f1ea" }
}
```

Omitting `review` authorizes the assigned check immediately. The cross-host smoke test uses that mode with an isolated source file. For live work, bind each generation to the authenticated worker in your service. A shared static file cannot identify a replacement worker by itself.

## Inspect a completed Pi run

Use the run ID from the Binex result or a completed Pi run in your console.
The [reader](readers/pi_log.py) follows event cursors, joins stdout across
pages and writes one new private file. It works after the sandbox has closed.
Keep this file outside your checkout. Native logs can contain prompts, tool
arguments, credentials and file contents.

```sh
private_dir=$(mktemp -d)
python examples/integrations/readers/pi_log.py "$RUN_ID" "$private_dir/pi.jsonl"
```

Use the exported JSONL as a Pi input to [TraceVista](https://github.com/ellis-x/TraceVista)
or another offline reader. Review and redact the file before sharing any part
of it. This export excludes stderr and control plane events.

## Other boundaries

- [Binex](binex/) resumes a returns reconciliation after the workflow worker exits. A stable request ID binds repeated submissions to one run.
- [Orca](orca/observe.mjs) reads terminal snapshots. Supply an increasing capture sequence persisted by a single observer service. No takeover, kill or automatic resume is attempted. A PID or title cannot establish ownership.
- [Hermes](hermes/) exposes a receipt lookup and a gated action. Supply a private `binding.py` whose `resolve(session_id, task_id)` checks the authenticated assignment and returns the operation, intent ID, generation UUID and callback.
- [OpenClaw and Goose](tools/README.md) can open the same check from either client. Start with the status tool, then grant access to the write tool on a dedicated profile.
- [Reader examples](readers/) keep receipt-backed activity separate from intent. The AG-UI replay helper operates on authorized client data. Only the redacted projection goes to the evaluation or telemetry examples. A missing receipt yields an unknown result.
