# Connect an existing agent

[Start with SQLite in your existing process](embedded.md) for local replay, passive observation or a single guarded write. The networked examples below use a control plane.

[Try an import with the published SDKs](https://docs.hexagon.autos/en/build/existing-worker). Keep the worker running, disconnect its reader and reopen the same Run from another terminal. The example uses a private workspace and sample records. You can skip sandbox and model setup.

For a tool that writes to an external system, [guard the first attempt and recover its receipt](effect-recipes/README.md) with SDK 0.6.0. The guide includes six runnable failure cases.

Your worker still starts the agent. Hexagon keeps the job history when the browser closes. Use one stable job ID from your queue. Give the worker a function that opens the stream only when called.

**Python**

```python
job = client.track("support", task.id)
job.capture(lambda: agent.stream(task))
job.finish()
```

**TypeScript**

```ts
const job = await client.track('support', task.id);
await job.capture(() => agent.stream(task));
await job.finish();
```

These examples assume the iterator raises on failure and returns only after confirmed success. For tools that report a failure as an event, inspect the result first. A closed socket or a model's final token is insufficient evidence. For reviewed code, hand the job to the device below and let the final delivery receipt close it.

To restore a tool reply or catch up from a saved cursor, see [interrupted tools and independent readers](operation-recovery.md).

If a worker can die after a write, [recover one operation](../examples/integrations/README.md). The examples include the same check opened from a Paseo conversation and a self-hosted Paperclip task.

## Install the SDK

Choose the SDK 0.6.0 package for your backend. Install Python in a fresh virtual environment or run npm from your application's directory. The [release](https://github.com/NexusFox88/Hexagon/releases/tag/sdk-v0.6.0) includes the [SHA-256 checksums](../sdk/release/0.6.0.sha256).

```sh
python -m pip install hexagon-agent-sdk==0.6.0
```

For a checksum-pinned GitHub wheel, use this alternative.

```sh
python -m pip install 'https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.6.0/hexagon_agent_sdk-0.6.0-py3-none-any.whl#sha256=d6089928118a5a72b61ef7f81e43a7ec546b6738a4b14412a93910ebd4162520'
```

```sh
npm install @hexagon_ai/sdk@0.6.0
```

Import `hexagon` in Python or `@hexagon_ai/sdk` in Node. Use `@hexagon_ai/sdk/mobile` with React Native. The [DevPilot adapter](../examples/devpilot/README.md) shows how an existing backend can keep a task running after a phone disconnects. For External Runs, start the server from the same release tag.

## Try it with one file

Use the matching source checkout and a [local control plane](local-installation.md#prerequisites-and-startup). The current preview needs Node 22.19+ for SQLite and Python 3.10+. From the checkout root, run the following.

```sh
npm --prefix sdk/typescript run build
export PYTHONPATH="$PWD/sdk/python"
work="$(mktemp -d)"
printf 'first\nsecond\n' > "$work/input"
run="$(python3 examples/external-runs/track.py "$work/input")"
node examples/external-runs/watch.mjs "$run" "$work"
node examples/external-runs/watch.mjs "$run" "$work"
```

The Python job reports the line count once. Both TypeScript reads reopen the same saved view. No provider or runner setup is needed to observe a job. In a hosted application, construct the SDK on your backend using the server's application token. Keep one job-to-user binding in your database and check it on every request.

## Install the original GitHub archive

If your build uses [the GitHub tarball](https://github.com/NexusFox88/Hexagon/releases/download/sdk-v0.6.0/hexagon-agent-sdk-0.6.0.tgz) or a source build, use `hexagon-agent-sdk` and `hexagon-agent-sdk/mobile` for the two imports. The examples for npm use the scoped name. Both distributions contain the same compiled SDK.

## Build a package from source

Build from the same source revision as your control plane. In a clean Hexagon checkout, run `npm ci` once. Choose the package for your application. Install Python in a virtual environment. For Node, install the resulting tarball in your own project.

```sh
# Python
python -m pip install ./sdk/python

# Node
npm pack ./sdk/typescript
# From your application's directory
npm install /path/to/hexagon-agent-sdk-0.6.0.tgz
```

A reconnecting viewer needs only the saved ID and its own private cache. The following worker reads an existing run using the installed package. Save it as `observe.mjs` in your Node project. On your trusted backend, run `node observe.mjs RUN_ID PRIVATE_CACHE_FILE` with the saved ID and an absolute path to a private SQLite file. Reopening a cached view returns the saved rows again, so replace the view or deduplicate by ID.

```js
import { Hexagon } from '@hexagon_ai/sdk';

const [runId, cachePath] = process.argv.slice(2);
if (!runId || !cachePath) throw new Error('Provide a run ID and a private cache file');
const client = await Hexagon.local();
const job = await client.tracked(runId);
for await (const event of job.watch(cachePath)) console.log(event.id, event.type);
```

## What's durable

- `track(executor, jobId)` opens the existing job for the tenant and executor or creates it. `tracked(runId)` reauthorizes a saved ID. Neither starts a model.
- `capture` first claims the phase with a unique claimant. Two workers cannot both start a given phase. Python also accepts `await job.capture_async(stream)`. A successful claim followed by a crash is an unresolved operation. Check the executor's state before proceeding. Do not manufacture a new phase to retry an uncertain request.
- A job can have independent phases. Use `phase="repair-1"` in Python or `{phase: 'repair-1'}` in TypeScript after the owner explicitly requests a repair. A worker with its own callbacks can call `job.claim(phase)` and `job.emit(stableEventId, type, data)`. Repeating the same ID and data is safe. The [HTTP protocol](external-runs.md#http-contract) specifies conflict handling.
- Default projection retains only known structural labels. A `tool_call` becomes `agent.tool_call` with an empty object. Raw arguments, tool output, token text, reasoning and unknown events are discarded. A mapper may return `{type, data, source_id}` or skip a row. Use it only for data safe to store. See the [async ReAct adapter](../examples/external-runs/react.py), [Claude Code event mapping](../examples/external-runs/claude-code.mjs) and [live upstream exercise](../testing/devpilot_live/README.md).
- `job.watch(privateFile)` on a backend replays the persisted view and follows new events. Use a fresh view per tenant, server and audience. Close the iterator or abort the observation to detach. Explicit job cancellation still requires the worker to stop and report its receipt.

## From a proposed edit to a GitHub draft

On a trusted workstation, start from a clean Git checkout on a dedicated branch. Push the unchanged branch to its intended remote first. Keep a fresh, private device state directory outside the checkout. Configure Git identity in the local repository. The Console will display the patch and test command. Do not include credentials in either.

```python
job = owner.track("reviewer", task.id, workspace="shop")
action = job.review(repo=repo, state=state, files=changes, checks=checks, remote="origin")
```

```ts
const job = await owner.track('reviewer', task.id, { workspace: 'shop' });
const action = await job.review({ repo, state, files: changes, checks, remote: 'origin', python });
```

`changes` maps tracked relative paths to their proposed UTF-8 contents. The SDK creates a temporary clone and computes a diff without touching the original files. For a precomputed patch, supply `patch` instead of `files`. `checks` is a fixed argument list such as `[python, "-m", "pytest", "-q", "--junitxml", "{report}"]`. Use absolute executable paths without symlinks. The test program must write JUnit XML. A missing, empty or skipped suite blocks publication.

The device uses the Python runner in both languages. For Node, install the matching Python package in the interpreter selected by `python`. Ordinary event capture, observation and mobile use do not require the Python runner.

Run `python -m hexagon.runner --state "$state" serve` on that device. For one step at a time, use `hexagon.workspace.tick(state)` or `await tickRunner(state, python)`. For a device you already paired, call `job.propose_changes(device_id, task)` or `job.proposeChanges(deviceId, task)` with a local task label instead of provisioning another device.

1. Open **Infrastructure → Runners** in the Console. Compare the proposed change, branch and test command. Approve checks or reject the proposal.
2. For a failed check, an optional `repair` command receives a private feedback file and an output filename. Pass a fixed argument list. Its entry point can call `repair_with(handler)` or `await repairWith(handler)`. The handler receives the approved base, prior diff, test counts, bounded output and attempt. Return a full replacement diff. The runner strips provider credentials from its child environment. The [DevPilot adapter](../testing/devpilot_live/journey.py) hands the request back to the trusted host. Each replacement needs a fresh review.
3. After green checks, separately confirm **Commit locally** and **Push**. Copy the final approved revision. Do not automatically submit an approval from an agent.
4. To request a draft, use the same device ledger and an authenticated GitHub CLI on the trusted host. Verify the repository and base before making this call.

```python
pr = job.open_pull_request(state=state, repository="owner/shop", base="main",
                           title="Include the delivery threshold", revision=approved_revision)
```

```ts
const pr = await job.openPullRequest({ state, python, repository: 'owner/shop',
  base: 'main', title: 'Include the delivery threshold', revision: approvedRevision });
```

Draft creation is an explicit SDK action. It checks the device, pushed revision, local receipt, checkout, GitHub repository and exact head and base SHAs. Use matching HTTPS or SSH GitHub remotes. This first version targets same-repository branches whose base still matches the approved parent. The SDK checks for an existing PR, persists creation intent locally, and reconciles an ambiguous result using reads. Keep the ledger until reconciliation is complete. If the head or base moved, inspect the remote and review a new diff. Never reset the ledger to force another POST. No merge is requested. Revoke a one-off device after the exercise.

## Resume on a phone or in a browser

Expose a read endpoint in your application. Authenticate the user, resolve their authorized run ID on the server, then return `job.page(after)`. The page contains the run ID and up to 500 event IDs and types. Your backend may add a short, approved summary. Never send the Hexagon token to the client.

```ts
import { mobileTimeline } from '@hexagon_ai/sdk/mobile';

const view = mobileTimeline({
  scope: JSON.stringify([server, tenant, user.id, 'v1']),
  run: runId,
  storage: appStorage,
  load: (after, signal) => api.jobEvents(runId, after, signal),
});
const snapshot = await view.resume();
render(snapshot.events);
```

Use `localStorage` or an asynchronous storage implementation with `getItem`, `setItem` and `removeItem`. Keep one instance per view. Call `resume()` on foreground, reconnect or a new notification. While `snapshot.more` is true, request the next page. Replace the visible list with the returned snapshot. The SDK persists the latest 128 rows with their cursor in one write. It checks access on every resume, including terminal views. A rejected load exposes no cached snapshot. Clear the displayed UI on logout, cancel pending observations, then call `await view.clear()`. Clear a corrupt view and replay from the server. The application remains responsible for storage protection and user access.

If a worker dies after a tool call, [check its last effect](external-runs.md#a-worker-stopped-after-calling-a-tool) before deciding what to do next. The example uses a separate reservation ledger and requires no model credentials.
