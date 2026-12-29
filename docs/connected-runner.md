# Run an approved task on a machine you own

Use a Connected Runner when the files or tools you need already live on a workstation. The device opens an outbound connection. Your backend requests a named task. Only the device knows the executable, arguments and local path. Closing the viewer leaves the task running.

**Source preview.** Use a matching control plane and SDK from this checkout. The v0.1.1 installer and existing registry packages predate this capability. No model, sandbox account, inbound listener on the workstation or cloud API key is required. A task executes with the local OS user's permissions. Use a dedicated low-privilege account and trusted code. For untrusted jobs, select a sandbox instead.

## Run a complete example

Start the [local control plane](../README.md#launch-your-first-session) with a dedicated PostgreSQL database. From the repository root, in a Python 3.10+ environment, run these commands.

```sh
python -m pip install ./sdk/python
python examples/external-runs/paired_job.py
```

The [example](../examples/external-runs/paired_job.py) creates a temporary three-line report. It pairs a device for one validation task, closes the viewer, executes the job, resends the same action ID and reopens the saved timeline. Look for `runner.succeeded` followed by `run.completed`. A second dispatch returns the original result. The example revokes its device before removing its temporary files. The run remains available in PostgreSQL.

## Connect another machine

1. On the workstation, choose a trusted directory and review the **entire** command. Use a file like the one below. Replace the paths with absolute paths on that machine. Use a native executable on Windows and the resolved executable path on Unix. Keep the configuration and the private state directory outside the working tree.

```json
{
  "workspace_ref": "reports",
  "root": "/srv/reports",
  "tasks": {
    "validate": {
      "argv": ["/usr/bin/python3.12", "-I", "validate.py"],
      "timeout_s": 120
    }
  }
}
```

2. In a trusted owner process, call `owner.invite_runner("reports")` or `owner.inviteRunner("reports")`. Hand the returned `code` directly to the workstation operator. It is valid for five minutes and one redemption. Never put it in a URL, terminal argument, command history or public log.
3. On the workstation, install the matching Python SDK and run the following command. Replace the origin with your HTTPS control-plane endpoint. HTTP is accepted only on loopback. The operator must supply the exact workspace reference and enter the invitation when prompted.

```sh
python -m hexagon.runner --state ./private-device pair --server https://control.example.org --config ./tasks.json --allow-workspace reports
python -m hexagon.runner --state ./private-device serve
```

4. Save the printed device ID in your authorized backend configuration. Keep `serve` running under a local supervisor or use `once` to process one poll. The operator's approved profile is copied at pairing. Changing the JSON file does not grant extra tasks. Revoke and pair again with a separate state directory for a different profile. Never copy a live device database to another machine.

The private directory holds the scoped device token, local configuration and SQLite ledger. On Unix, use a directory owned by the operator with permissions 0700. On Windows, restrict the directory's ACL to the operator. Avoid sharing the host account with untrusted programs. Device authorization expires after 30 days. Revoke sooner with `owner.revoke_runner(device_id)`. Invitations and device tokens cannot authenticate as application or owner keys.

## Dispatch from a backend

Use an application key on your backend. Authorize the end user for the target workspace and device before dispatch. A tenant application key can initiate the fixed profiles granted to its tenant. Keep keys off phones and browsers.

```python
run = client.create_external_run({
    "executor": "reports",
    "external_id": job_id,
    "workspace_ref": "reports",
})
action = client.dispatch_action(
    run["id"], runner_id=device_id, task="validate", action_id="check-1",
)
history = client.runner_actions(run["id"])["actions"]
```

```ts
const job = await client.createExternalRun({
  executor: 'reports', external_id: jobId, workspace_ref: 'reports',
});
const action = await client.dispatchAction(job.id, {
  runner_id: deviceId, task: 'validate', action_id: 'check-1',
});
const { actions } = await client.runnerActions(job.id);
```

A dispatch response confirms acceptance. Observe the [external timeline](external-runs.md) or query the action history for a receipt. After the final successful action, the producer finishes the run. It can dispatch a follow-up action under a new ID after a verified failure. One unresolved action holds the device and run until its outcome is known. The API accepts task labels only. No remote argument overrides, shell text, scripts, filesystem paths or patches are accepted.

## Review a Git change before running tests

Add `"patch_file": "/srv/reviews/current.patch"` to a task in the local configuration. The file must exist outside the repository, remain local and contain a Git patch of at most 4 MiB. An existing authorized review service can maintain that file. Provide the actual diff to reviewers through your application, together with the trusted task description and base revision. Never approve a digest without checking the underlying change.

The runner reports `runner.review` with the base Git commit, patch SHA-256 and revision fingerprint. The fingerprint binds the device, workspace profile, command, run, action, base and patch. An owner can decide a specific revision using the following call.

```python
owner.decide_action(run_id, "check-1", {
    "decision": "approve", "revision": reviewed_revision,
})
```

Use `reject` to decline. The next poll recomputes the proposal. A changed patch or base invalidates prior consent. The runner executes the approved bytes in a detached Git worktree, checks the binding again before starting and removes its own checkout after recording the result. The primary checkout keeps its uncommitted files. An execution receipt reports the command's actual exit status. Consumers must check test counts separately when a suite can skip tests.

The original patch remains with the workstation operator. No automatic merge, commit, push or undo is performed. A Git worktree separates files but does not restrict OS permissions. Review code and dependencies before granting execution.

## Diagnose a disconnect

| Observation | What to do |
| --- | --- |
| The viewer disconnected | Reopen the saved timeline. The device keeps running. |
| The device missed heartbeats | The owner list shows offline after 15 seconds. Queued work waits for the same authorized device. An expired 30-second offer can be replaced only before execution starts. |
| The control plane becomes unreachable during execution | The runner stops the task tree on a failed control heartbeat. If shutdown was confirmed it records the failure locally and reconciles on reconnect. |
| A receipt was lost | Restart with the same private directory. The device resends the stored receipt. The original action ID cannot trigger another execution. |
| The device crashed after the start grant | An incomplete or missing local receipt leaves the action `uncertain`. Check the machine, external effects and evidence before making any new decision. |
| The operator requested cancellation | The state stays `cancelling` until the device reports the observed outcome. An already completed command can win the race. Pending work can be cancelled before authorization. |
| The device was revoked while running | It loses contact rights immediately on the next request. The server records uncertainty. Inspect the real host before clearing the action. |

Stop the local service before using `python -m hexagon.runner --state ./private-device inspect`. It prints task IDs, revisions, start times and receipts without the token or raw stdout. A null receipt means an intent was recorded but its result is unknown. Inspect surviving worktrees before removing anything. Do not delete the ledger to unblock a run.

Only after an independent check of process termination and side effects may an owner close an uncertain action with `{"decision":"abandon","verified_stopped":true,"evidence":"incident-42"}`. This records the evidence reference and fails the run. It never declares success or replays the command. A device that cannot reconnect must first be revoked. Tasks that may leave an OS process group or delegate work to another host need a separate application-level reconciliation policy.

## API reference

All owner and application paths use the `/v1` prefix. Device pairing and contact use separate scoped bearer credentials. Run-scoped action history is tenant checked.

| Method and path | Role | Python / TypeScript |
| --- | --- | --- |
| `POST /runners/invitations` | Owner | `invite_runner` / `inviteRunner` |
| `GET /runners` | Owner | `list_runners` / `listRunners` |
| `POST /runners/{id}/revoke` | Owner | `revoke_runner` / `revokeRunner` |
| `POST /external-runs/{id}/actions` | Application or owner | `dispatch_action` / `dispatchAction` |
| `GET /external-runs/{id}/actions` | Application or owner | `runner_actions` / `runnerActions` |
| `POST /external-runs/{id}/actions/{action}/decision` | Owner | `decide_action` / `decideAction` |
| `POST /runner/pair` | Invitation | Local CLI pairing |
| `POST /runner/contact` | Device | Outbound polling, validation, heartbeats and receipts |

Back up PostgreSQL and stop old writers before applying migrations 023 and 024. Keep device ledgers private and independent. For rollback, drain work, account for outstanding operations, stop runners and restore a compatible database snapshot with its matching server. Older versions refuse newer migrations. Reconcile external effects separately before restarting any job.
