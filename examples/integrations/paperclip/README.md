# Send an assigned Paperclip task back for review

A reviewer asks for a delivery fee fix. The worker updates a file, the tests pass, and the server dies before acknowledging the work. Pressing Retry should show the result of that change without applying the patch again.

This external adapter runs on a self-hosted Paperclip server. It uses [Hexagon's TypeScript SDK](../README.md) for the operation record. Paperclip owns assignment, scheduling and the Retry button. The worker and the reviewer remain yours.

## Connect the worker

1. Put your [binding module](../README.md) in an operator-owned directory on the server. Set `HEXAGON_PAPERCLIP_BINDING` to its absolute path. Keep the application credential there. The worker should never receive the owner credential.
2. In the adapter manager, install the local directory containing this package. Restart the server and choose **Hexagon** on the test agent. Wait for the agent to become ready.
3. Assign a backlog issue to the agent and move it to **Todo**. The binding receives `{ company, agent, task }`. Look up the approved assignment using all three fields. Reuse the same job, operation ID and intent across scheduler retries. A new heartbeat ID alone never starts another round.

The binding returns `{ job, id, intent, execute }`. Add `review` to gate the write and `cleanup` to record resource release separately. In a gated run the first wake reports `effect_waiting`. Paperclip displays an unsuccessful heartbeat at that point. Decide the request in Hexagon, then wake the same task. Only the successful claim calls `execute(grant, signal)`. Run slow commands asynchronously so the server can still process cancellations.

## Hand work to a person

By default the adapter leaves the board unchanged. To send completed work to a reviewer, configure both of these on the server.

- Set `HEXAGON_PAPERCLIP_REVIEW_ORIGIN` to the trusted Paperclip HTTPS origin, without a path or trailing slash. For a local trial use `http://127.0.0.1:43681` with your own port. Configure the server's agent JWT signing secret.
- Return `reviewerUserId` from your binding. Choose a board member authorized to review this company's task. Keep this decision out of the issue text and model arguments.

The adapter checks the issue, company, assignee and current heartbeat before work and again before handoff. It uses the run-scoped agent token to move the task to **In Review** and assign the person. It verifies the matching activity record. The activity ID identifies that particular transition. The issue ID can span many transitions. The reviewer decides when to mark the task **Done**.

## Recover a lost response

| Observation | Next action |
| --- | --- |
| Worker disappeared after a write | Confirm the original executor has stopped. Verify the target revision, file contents and test result against the saved intent. Resolve the active operation with the original evidence. |
| Paperclip reports `process_lost` | Check the receipt first. If the server requires a person to resume, use Retry on the task and allow its execution checks to finish. |
| Cleanup or board response was lost | Inspect the resource or the issue activity for the exact heartbeat. Reconcile that operation separately. Leave ambiguous outcomes open. |

The operation keys for cleanup and review are `cleanup_<id>` and `handoff_<sha256(id)>`. Reserve both prefixes. A reviewer change on an open handoff needs reconciliation. Paperclip's issue update is a separate request from the ownership check, so a concurrent reassignment can still interrupt handoff.

The [board test](../../../testing/host-integrations/board.mjs) installs the adapter in a disposable server and checks the entire assignment through reviewer completion. To remove a trial, pause the agent, settle open receipts, switch adapters, uninstall the local package, remove the binding settings and revoke the test credential.
