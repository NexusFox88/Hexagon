# Recover a coding task after a Mastra worker exits

A reviewer approves a change to a refund calculator. The worker hands the task to a remote agent and saves its Run ID in a workflow checkpoint. Now the worker can exit. A second process can inspect or cancel the same job without issuing another coding request.

The application owns the decision and the mapping from its job to a Hexagon session. Mastra stores the workflow position in LibSQL. Hexagon owns the remote Run, sandbox and artifacts.

## Reproduce a worker exit

Copy `workflow.mjs` and `verify.mjs` into an empty directory. On macOS or Linux with Node 24, run the following commands.

```sh
npm install --ignore-scripts --legacy-peer-deps @mastra/core@1.91.0 @mastra/libsql@1.35.1 zod@4.6.7
node verify.mjs
```

The test uses Mastra and a file database. A local stand-in for the remote job rejects a second submission. Each approval ends with a SIGKILL after the observation checkpoint. Fresh processes check the job, cancel it, reject a stale ID or reject an instruction change. A separate case declines dispatch before any work starts.

## Use a configured control plane

Install the [released SDK](../../../sdk/release/0.3.0.sha256) in the same directory.

```sh
npm install --legacy-peer-deps https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.3.0/hexagon-agent-sdk-0.3.0.tgz
```

Load the authorized job from your own store on each invocation. Keep its `session`, `request`, `workflowId` and `instruction` immutable. Choose the request ID once for this piece of work. Provision a session with a sandbox, harness and model connection and stage the files before dispatch. Use a private, persistent database per tenant and serialize decisions for each workflow.

```js
import { Hexagon } from 'hexagon-agent-sdk';
import { openWorkflow } from './workflow.mjs';

const plane = await Hexagon.local();
const { run, ref } = await openWorkflow(plane, databaseUrl, job);
const pending = await run.start({ inputData: { ref } });
```

After the app authenticates the reviewer and checks the decision against the original request, reopen the workflow with the same job and database. The reference binds the request. It does not authorize the caller.

```js
const result = await run.resume({
  step: 'dispatch',
  resumeData: { ref, approve: true },
});
```

If the result is suspended, save `result.suspendPayload.observe` with the job. A subsequent process can reopen the workflow and pass the saved receipt to the observation step.

```js
const next = await run.resume({
  step: 'observe',
  resumeData: { ref: receipt.ref, id: receipt.id, action: 'check' },
});
```

- To request cancellation, use `action: 'cancel'` on that same step. Closing a browser does nothing to the Run.
- For a suspended observation, check again later. For a successful workflow, inspect `result.state` inside the returned workflow result. The remote Run may have failed or been cancelled. Validate the actual artifact before accepting a change.
- Keep the original session and request key if the submission response was lost. Reconcile that request with the control plane before proceeding. This walkthrough kills the worker after the receipt checkpoint.
- Close the session when its owner has verified the terminal outcome and retrieved any deliverables. This example uses application approval before dispatch. It does not proxy an interactive permission prompt inside the coding agent.

[Cloud verification and limitations](../../../testing/evidence/2026-12-31-mastra-review.md)
