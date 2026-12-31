# DevPilot live acceptance

This opt-in test connects [DevPilot at aecb25d](https://github.com/itsmeavanish/Neo--DevPilot-Agent/tree/aecb25dd44221dd1df0abdf38ee41ca1ca1864bb) to the Hexagon External Run API and Connected Runner. It exercises the upstream shop fixture, mobile endpoints, socket pairing, file tools and Claude Code CLI. It leaves the upstream checkout clean. The [observed results](../evidence/2026-12-29-agent-sdk.md) include the limits of the test.

See [the adapter](../../examples/devpilot/README.md) to mount the routes in a separate checkout. [SDK 0.2.0 evidence](../evidence/2026-12-29-sdk-release.md) covers both handlers with a real model.

The [SDK 0.2.1 worker-exit acceptance](../evidence/2026-12-31-devpilot-worker-exit.md) separately covers the newer upstream checkout and the distinction between a stopped workflow and a verified edit.

## What runs where

- `engine.py` mounts the two upstream FastAPI handlers and the authenticated device WebSocket on loopback. A scoped subclass of the upstream device checks the requested paths and commands. ReAct gets the paired file tools. The Claude Code handler starts the installed CLI with Read and Edit, a private prompt file, an isolated home and no session persistence. Both engines make billable model calls.
- `journey.py` runs the provider stream independently of the viewer. The agent edits an isolated copy of the upstream fixture. Hexagon receives structural events, the proposed patch and the test receipts. The runner has a local test command and a bounded feedback exchange. Only the host starts a model for repair. The UI can disappear while the backend continues.
- `frontend.mjs` runs the pinned upstream stream functions in Chrome. A loopback bridge supplies the test run selected by a random ticket. It uses the [phone projection](../../examples/external-runs/phone.py) and a durable viewer. Each reconnect renders into a fresh view. The active test maps a request to one fixed exercise, ignores arbitrary prompt text and never accepts a path or run ID from the browser.

This is a trusted local exercise. Use an isolated account, a fresh local control plane with its own database and a dedicated private GitHub repository. The device runs with host permissions. This test does not provide OS isolation for untrusted code. Keep the work directory outside version control. It holds local pairing state and test feedback.

## Prepare the checkout

Use a POSIX host with Python 3.12, Node, Git, Chrome and the Claude Code CLI. Start the [matching source control plane](../../docs/local-installation.md#prerequisites-and-startup) first. Use the same local discovery settings for every step. From the Hexagon root, run the following in a single shell.

```sh
umask 077
work="$(mktemp -d)"
work="$(cd "$work" && pwd -P)"
upstream="$work/upstream"
git clone https://github.com/itsmeavanish/Neo--DevPilot-Agent.git "$upstream"
git -C "$upstream" checkout --detach aecb25dd44221dd1df0abdf38ee41ca1ca1864bb
python3.12 -m venv --copies "$work/venv"
export HEXAGON_PYTHON="$work/venv/bin/python"
"$HEXAGON_PYTHON" -m pip install --require-hashes --only-binary :all: -r "$upstream/requirements-dev.lock"
npm --prefix sdk/typescript run build
npm install --prefix "$work/browser" --ignore-scripts playwright-core
export HEXAGON_RUNNER_BROWSER="$work/browser/node_modules/playwright-core"
export PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$PWD/sdk/python:$PWD/testing/devpilot_live"
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
export GIT_AUTHOR_NAME="$(git config user.name)"
export GIT_AUTHOR_EMAIL="$(git config user.email)"
run_devpilot_exercise() {
  "$HEXAGON_PYTHON" testing/devpilot_live/cli.py --work "$work" --upstream "$upstream" "$@"
}
run_devpilot_exercise setup
```

Check the Git identity before sharing any commits. The runner requires an absolute, non-symlinked executable with pytest installed. The driver checks the upstream SHA, the fixture hash and the exact initial Git tree. If your proxy uses SOCKS, install `socksio` in this environment as well.

Supply `MINIMAX_ANTHROPIC_API_KEY` through your test secret manager only for steps that call the model. Set `MINIMAX_ANTHROPIC_BASE_URL` to `https://api.minimaxi.com/anthropic` and `MINIMAX_ANTHROPIC_MODEL` to an available model such as `MiniMax-M3`. ReAct uses the corresponding chat endpoint. The Claude Code CLI uses the Messages endpoint. Leave account-wide CLI settings unchanged.

## Try a live disconnect and rejection without GitHub

```sh
node testing/devpilot_live/frontend.mjs "$upstream" "$work" --live-reject
```

This starts one real execution per engine. It breaks each XHR response after two events, opens the same task again, waits for pairing, rejects the new patch and verifies a single cancellation, a clean worktree and an untouched check sentinel. The test creates a new `active-*` directory on each invocation.

## Verify an approved delivery

To exercise an actual push, sign in to GitHub CLI with the owner of a new private QA repository. Create the following branches from the unchanged baseline. This command publishes the small shop exercise to that repository. Neither the DevPilot nor the Hexagon repository is a delivery target.

```sh
owner="$(gh api user --jq .login)"
repo="$owner/hexagon-devpilot-live-$(date +%s)"
gh repo create "$repo" --private --source "$work/baseline" --remote origin
git -C "$work/baseline" -c credential.helper= -c 'credential.helper=!gh auth git-credential' \
  push origin HEAD:refs/heads/main HEAD:refs/heads/review/react HEAD:refs/heads/review/claude
```

Run the following sequence for `mode=react` and repeat it with `mode=claude`. The first task preserves the existing shipping behavior during a refactor. The second asks the same engine to fix the failing boundary test. Only `start` and `repair` require the model credentials.

```sh
mode=react
run_devpilot_exercise start "$mode"
run_devpilot_exercise dispatch "$mode" "$repo"
```

Open the printed Console URL. Read the diff, task and destination. Copy the full revision ID of that first proposal into `reviewed_revision`. The next command explicitly approves checks on that exact revision and requests a repair after the expected single failure.

```sh
run_devpilot_exercise repair "$mode" "$reviewed_revision"
```

Reopen the same run in **Infrastructure → Runners**. The old revision must have been refused. Review the new diff. In the Console choose each action separately, confirm it and run the matching command before continuing.

| Console decision | Consume the authorized action |
| --- | --- |
| Approve checks | `run_devpilot_exercise consume "$mode" check` |
| Commit locally | `run_devpilot_exercise consume "$mode" commit` |
| Push | `run_devpilot_exercise consume "$mode" push` |

The last step deliberately drops a successful push receipt, checks the exact GitHub ref and reopens the local runner ledger. It expects one recorded result, no additional work and a revoked device. On an unexpected interruption, inspect the existing branch, action state and local ledger before any retry. Revoke any outstanding test grant in the Console.

```sh
run_devpilot_exercise verify "$mode"
```

After both modes have completed, reopen the finished streams twice in Chrome. No model key is needed. Restarting the control plane with the same database before this command additionally tests persistence.

```sh
node testing/devpilot_live/frontend.mjs "$upstream" "$work"
```

Copy the revised approval ID into `pushed_revision`. To request a draft PR against the private QA baseline, run `run_devpilot_exercise draft "$mode" "$pushed_revision"`. A repeat request checks GitHub for the existing PR. The two modes produce alternative fixes. Leave the baseline unchanged when comparing them. Hosted test scheduling is independent of the push.

## Check mobile packaging against the upstream app

Run this optional check in the same shell after preparing the checkout. It creates a fresh copy of the pinned frontend. Allow room for its dependencies. The SDK entry point uses the app's existing REST transport and AsyncStorage. The proposed route below must be supplied by the application backend. Authenticate the current user, verify their access to the run on every request, then return the result of the [scoped page call](../../docs/agent-sdk.md#resume-on-a-phone-or-in-a-browser). The live browser test uses its own authenticated bridge.

```sh
phone="$(mktemp -d)"
git -C "$upstream" archive HEAD Frontend | tar -x -C "$phone"
npm pack ./sdk/typescript --pack-destination "$phone" --silent
(
  set -e
  cd "$phone/Frontend"
  npm ci --legacy-peer-deps --ignore-scripts
  npm install --no-save --ignore-scripts --legacy-peer-deps "$phone"/hexagon-agent-sdk-*.tgz
  cat >>lib/api.ts <<'TS'

import AsyncStorage from '@react-native-async-storage/async-storage';
import { mobileTimeline, type MobilePage } from 'hexagon-agent-sdk/mobile';

export function trackedRunView(run: string, userId: string, tenant: string) {
  return mobileTimeline({
    scope: JSON.stringify([configManager.backendUrl, tenant, userId, 'v1']), run,
    storage: AsyncStorage,
    load: after => apiGet<MobilePage>('/project/runs/' + encodeURIComponent(run) + '/events?after=' + after)
  });
}
TS
  npx --no-install expo export --platform android --platform ios --output-dir "$phone/export"
  for platform in android ios; do
    grep -aq 'hexagon:view:1:' "$phone/export/_expo/static/js/$platform/"*.hbc
  done
)
```

This checks that Metro can bundle the actual SDK import for both platforms. Use a physical device to verify operating system suspension, storage persistence and the app's authenticated foreground flow before shipping a mobile client.
