# Run an approved task on a machine you own

Use a Connected Runner when the files or tools you need already live on a workstation. The device opens an outbound connection. Your backend requests a named task. The device defines the executable, arguments and workspace. Opting into delivery shares a copy of the patch and test command with the control plane for owner review. Closing the viewer leaves the task running.

**Source preview.** Use a matching control plane and SDK from this checkout. The v0.1.1 installer and existing registry packages predate this capability. No model, sandbox account, inbound listener on the workstation or cloud API key is required. A task executes with the local OS user's permissions. Use a dedicated low-privilege account and trusted code. For untrusted jobs, select a sandbox instead.

The [workspace SDK](agent-sdk.md#from-a-proposed-edit-to-a-github-draft) accepts tracked file changes or an existing patch, configures a local review task and can open a GitHub draft on explicit request after a verified push.

## Review a change in the Console

Start a matching [local control plane](local-installation.md) from source. Use an owner session. With Git, Python and pytest available, prepare the [shipping example](../examples/external-runs/review_shop.py) from the repository root. Choose a new directory outside any checkout.

```sh
python -m pip install ./sdk/python pytest
python examples/external-runs/review_shop.py ../shop-review
cd ../shop-review
```

1. Open **Infrastructure → Runners → Pair a device**. Enter `delivery-shop`. In the directory you just created, run the pairing command shown in the Console. Paste the code at the prompt. Start the displayed `serve` command and keep that terminal open.
2. Choose **Run task → verify**. Review the branch, command and diff. The change waives shipping above 500. The shop also promises free shipping at exactly 500. Choose **Approve checks**. Close the tab if you like. Reopen **Recent runs** and select the run to see the result.
3. One of three tests fails. Choose **Request repair**. This exercise uses a small, deterministic script to change `>` to `>=`. Inspect the new patch. Its revision has changed. Approve the checks again. All three tests should now pass.
4. **Download patch** saves the exact bytes under review. **Keep patch only** finishes without moving the branch. To try the full workflow, choose **Commit locally**. Inspect the commit, then choose **Keep local commit**, **Revert commit** or **Push**. The exercise points `origin` at `destination.git` in the same private directory. It never writes to a hosted repository.
5. Revoke the device, stop the runner and remove the private exercise directory when you no longer need it. The control plane retains the run, including its review data.

The pairing command uses the URL of the open Console. A loopback URL works only on the same machine. For another workstation, use an HTTPS address reachable from that workstation. Keep Console ownership on a trusted client.

## Run a fixed task without Git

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

2. Use **Pair a device** in the Console or, in a trusted owner process, call `owner.invite_runner("reports")` or `owner.inviteRunner("reports")`. Hand the returned `code` directly to the workstation operator. It is valid for five minutes and one redemption. Never put it in a URL, terminal argument, command history or public log.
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

## Review a Git change through your own application

Add `"patch_file": "/srv/reviews/current.patch"` to a task in the local configuration. The file must exist outside the repository, remain local and contain a Git patch of at most 4 MiB. An existing authorized review service can maintain that file. Provide the actual diff to reviewers through your application, together with the trusted task description and base revision. Never approve a digest without checking the underlying change.

The runner reports `runner.review` with the base Git commit, patch SHA-256 and revision fingerprint. The fingerprint binds the device, workspace profile, command, run, action, base and patch. An owner can decide a specific revision using the following call.

```python
owner.decide_action(run_id, "check-1", {
    "decision": "approve", "revision": reviewed_revision,
})
```

Use `reject` to decline. The next poll recomputes the proposal. A changed patch or base invalidates prior consent. The runner executes the approved bytes in a detached Git worktree, checks the binding again before starting and removes its own checkout after recording the result. The primary checkout keeps its uncommitted files. An execution receipt reports the command's actual exit status. Consumers must check test counts separately when a suite can skip tests.

The original patch remains with the workstation operator. No automatic merge, commit, push or undo is performed. A Git worktree separates files but does not restrict OS permissions. Review code and dependencies before granting execution.

## Let the Console review and deliver code

Add `delivery` to a Git task only when its contents may be stored on this control plane. Anyone with owner access to the tenant can see the patch and test command, including absolute paths and arguments. Review data also enters database backups. Never include secrets in either input. The runner screens for some credential patterns. It cannot guarantee that text or binary assets are safe to share. Application credentials can read status, proposal digests and receipts. They cannot fetch the preview or approve a decision.

```json
{
  "workspace_ref": "shop",
  "root": "/srv/shop",
  "tasks": {
    "verify": {
      "argv": ["/usr/bin/python3.12", "-m", "pytest", "-q", "--junitxml", "{report}"],
      "patch_file": "/srv/review/current.patch",
      "delivery": {
        "branch": "main",
        "remote": "origin",
        "repair_argv": ["/usr/bin/python3.12", "/srv/review/repair.py"]
      }
    }
  }
}
```

Use a trusted repository with a repo-local Git identity, a checked-out branch and a resolved executable path. The runner ignores system and global Git configuration and disables hooks and prompts. Test the intended noninteractive authentication separately. Leave out `remote` to disable push and `repair_argv` to disable repair. Set `allow_binary` inside `delivery` only after reviewing the risks of transferring Git binary diffs. The entire UTF-8 Git patch must fit in 32 KiB. Inspect any binary files separately before approving.

**Checks.** The runner supplies a fresh path for `{report}`. The command must write JUnit XML with individual test cases. A zero exit code, at least one test, no failures or skips and an unchanged tested tree are required. Use a trusted test harness. A worktree shares the host's permissions. The report is a statement by the configured test command.

**Repairs.** A failed test can be sent to the device's configured adapter. The runner appends two paths to `repair_argv`. The first is a JSON file with `base`, `diff`, `output`, `tests` and `attempt`. The second is the destination for a complete replacement Git patch against that base. The adapter runs in a private temporary directory. It receives up to 8,192 characters of locally filtered feedback. Inspect the [example adapter](../examples/external-runs/review_shop.py) before wiring in your own executor. No model is required. Up to two repairs fit within five minutes of the first approved check, including review time. Each replacement needs fresh approval. Download the final patch from the run. The original input file is left alone.

**Delivery.** The owner approves one next operation at a time. The server records a single successor per action. Retrying that operation with the same parent returns the recorded choice. The example below assumes the owner inspected the latest passing revision.

```python
checked = owner.runner_actions(run_id)["actions"][-1]
owner.deliver_action(run_id, checked["action_id"], operation="commit",
                     revision=checked["approval"])
```

```ts
const { actions } = await owner.runnerActions(runId);
const checked = actions.at(-1)!;
await owner.deliverAction(runId, checked.action_id, 'commit', checked.approval!);
```

| Latest receipt | Owner choices |
| --- | --- |
| Failed check with a repair available | `repair` or `keep`. Keeping the patch closes a failed run as failed. |
| Passed check | `keep` leaves the branch alone. `commit` creates a local commit from the tested tree and fast-forwards the clean checkout. |
| Local commit | `keep` closes the run locally. `undo` adds a revert commit. `push` publishes the reviewed commit to the configured branch. |

Wait for each device receipt and use its action ID for the next step. A push requires the configured remote branch to exist at the reviewed base. The runner never force-pushes. If you reverted a change locally, reconcile branch history yourself before the next delivery. If the device loses contact during a write, inspect local and remote commit IDs and use the reconciliation procedure below. A cancellation cannot undo an already completed write.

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
| `GET /runners/activity?offset=0` | Owner | Console run list, 25 rows per page |
| `POST /runners/start` | Owner | Console creates the run and dispatches its first task in one transaction |
| `POST /runners/{id}/revoke` | Owner | `revoke_runner` / `revokeRunner` |
| `POST /external-runs/{id}/actions` | Application or owner | `dispatch_action` / `dispatchAction` |
| `GET /external-runs/{id}/actions` | Application or owner | `runner_actions` / `runnerActions` |
| `POST /external-runs/{id}/actions/{action}/decision` | Owner | `decide_action` / `decideAction` |
| `POST /external-runs/{id}/actions/{action}/delivery` | Owner | `deliver_action` / `deliverAction` |
| `POST /runner/pair` | Invitation | Local CLI pairing |
| `POST /runner/contact` | Device | Outbound polling, validation, heartbeats and receipts |

Back up PostgreSQL and stop old writers before applying migrations 023, 024 and 025. Keep device ledgers private and independent. For rollback, drain work, account for outstanding operations, stop runners and restore a compatible database snapshot with its matching server. Older versions refuse newer migrations. Reconcile external effects separately before restarting any job.
