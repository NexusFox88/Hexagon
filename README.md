<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand-assets/creative/readme-banner-dark.svg">
    <img src="brand-assets/creative/readme-banner-light.svg" alt="Hexagon — Self-managed Agent fleet control plane" width="100%">
  </picture>
</p>

<h1 align="center">Run coding agents.<br>Behind your existing backend.</h1>

<p align="center">
  <strong>The open-source control plane for your Agent fleet.</strong><br>
  Bring your Sandbox, Harness and LLM. Ship headless agents through Python, TypeScript or REST.
</p>

<p align="center">
  <a href="https://hexagon.autos"><strong>Official website ↗</strong></a> ·
  <a href="https://docs.hexagon.autos/en/start/local"><strong>Run locally →</strong></a> ·
  <a href="https://docs.hexagon.autos/en/start/first-session">First SDK Session</a> ·
  <a href="https://docs.hexagon.autos/en">Documentation</a> ·
  <a href="https://github.com/NexusFox88/Hexagon">GitHub</a> ·
  <a href="#see-your-fleet">Console</a> ·
  <a href="https://docs.hexagon.autos/en/integrations/verified-combinations">Verified combinations</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/License-Apache_2.0-111111?style=flat-square"></a>
  <img alt="Clients: Python, TypeScript, REST" src="https://img.shields.io/badge/Clients-Python_%C2%B7_TypeScript_%C2%B7_REST-111111?style=flat-square">
</p>

Add a coding-agent task to the backend and UI you already operate. A user submits a project, leaves the page, and returns to the same task and its results. Hexagon handles the execution around the agent: Session state, cloud workspaces, scoped tool access, durable events and result delivery. Your application owns the user experience.

**[Try a disconnect without hints](https://hexagon.autos/try/event-replay/#first-look)** · Can you recover a code review after going offline? The exercise runs in your browser without an account or model. [Prefer a walkthrough?](https://hexagon.autos/try/event-replay/)

[Test a failed save](https://hexagon.autos/try/event-replay/#saved) · [Check your own reader offline](https://hexagon.autos/try/event-replay/Hexagon-Replay-Kit.zip) · [Compare Stop with closing a tab](https://hexagon.autos/try/stop-or-disconnect/) · [See how a worker recovered](https://hexagon.autos/try/worker-recovery/)

## From a prompt to an operated fleet

An agent needs more than a model call. It needs a workspace, a runtime, permissions, continuity and a way to see what happened.

- **Choose your execution stack.** Bind a Sandbox, a versioned Harness and a model endpoint per Session. Register custom OCI Harness images where the provider supports them.
- **Keep the conversation alive.** Continue work in the same Session, inspect its pinned initialization, and reuse that definition in SDK code or the Playground.
- **Treat execution as infrastructure.** Observe Runs, reconnect to persisted events, cancel work explicitly, and reconcile uncertain cloud operations.
- **Give agents scoped access.** Connect remote MCP, applications and HTTP tools. Sandbox management credentials stay in the control plane. Model and ordinary Tool calls execute directly in the Sandbox with explicit credential delivery; approval-dependent Tools are an opt-in online broker path.
- **Deliver more than text.** Retrieve answers and exported artifacts. Inspect private previews where supported. Retain exported artifacts after workspace closure.
- **Let idle workspaces rest.** Pause and automatic wake follow provider-specific strategies. Session identity survives supported idle transitions; recovery scope depends on the stack.

If your existing job queue, agent SDK and sandbox already handle task identity, observation and cleanup, keep that simpler path. Hexagon is an open-source, self-hosted Agent control plane; evaluate its operating cost and the compatibility evidence for your chosen stack.

Already running a worker? [Save a local history or guard one tool call](docs/embedded.md) with the SDK alone. Your application keeps its queue, database and permission checks.

## See your fleet

**Configure once. Inspect the actual API. Take the code into your application.**

Select a screenshot to open the full-size image.

[![Hexagon API Playground with Sandbox, model and Harness selection alongside REST endpoints](brand-assets/screenshots/console-playground.png)](brand-assets/screenshots/console-playground.png)

The API Playground exposes Python, TypeScript and REST side by side. Console is the operations surface for connections, authorization, Session execution and diagnostics; your application drives conversations through the API.

<details>
<summary><strong>Inspect a real Session: conversation, execution and initialization</strong></summary>

[![A completed E2B and OpenCode acceptance Session in the live Hexagon Console](brand-assets/screenshots/console-session.png)](brand-assets/screenshots/console-session.png)

A captured acceptance Session, not a fabricated demo. Inspect the conversation and execution progress, then switch to Initialization to see the definition used for that Session.

</details>

<details>
<summary><strong>Choose a Harness: built-ins, OCI images and build recipes</strong></summary>

[![Hexagon Harness templates showing runtime protocols, images, recipes and verification links](brand-assets/screenshots/console-harnesses.png)](brand-assets/screenshots/console-harnesses.png)

The catalog distinguishes published images, build recipes and linked verification. A catalog entry is not a claim that every provider/model combination works.

</details>

## Bring your stack

| Layer | Available integration paths |
| --- | --- |
| **Sandbox** | BoxLite (local preview), E2B, Modal, Vercel Sandbox, Blaxel, Fly Sprites, Fly Machines, Upstash Box, Instabox, Freestyle VMs, Boat and Agent37 |
| **Harness** | Built-in Pi and OpenCode; OCI adapters/templates for Codex, Hermes, OpenClaw, OpenCode, Aider, Claude Code, DeepSeek Harness and custom agents |
| **Model** | Anthropic Messages, OpenAI Chat Completions and OpenAI Responses; bring a compatible endpoint and model |
| **Tools** | Remote MCP, application connectors and HTTP Tools, with explicit Session bindings |
| **Client** | Python SDK, TypeScript SDK and REST; Console uses the same control plane |

**Check the evidence for your exact combination.** Image distribution, tool support, model protocols and pause/recovery vary by adapter. Some Harness templates require a build. Daytona is excluded. See [integration selection](https://docs.hexagon.autos/en/integrations/choose), [Sandbox capabilities](https://docs.hexagon.autos/en/integrations/sandboxes) and [dated cloud evidence](https://docs.hexagon.autos/en/integrations/verified-combinations).

## Keep your own worker

[Reopen an import in a new terminal](https://docs.hexagon.autos/en/build/existing-worker) with Python or TypeScript. The reader disconnects while a worker checks a batch of records. Find the broken row without starting another import. You need a running Hexagon workspace. You can skip sandbox and model setup.

What happens if your shop saves an order and the worker never gets the reply? [Run the order test locally](https://github.com/NexusFox88/hexagon-recovery-examples/tree/c3a9fc794bf233790859780753bccfe58ce6e6bf/recovery050#run-on-your-machine) or [try it in a fork](https://github.com/NexusFox88/hexagon-recovery-examples/tree/main/recovery050#run-one-case). Choose `order` and compare the two orders from a plain retry with the original receipt recovered by [`job.effect`](docs/effect-recipes/README.md). You don't need a model key.

Already have a job queue or agent loop? [Record a run and resume its timeline](docs/external-runs.md) without provisioning a sandbox or changing model providers. For work on a machine you control, [pair a runner](docs/connected-runner.md) and grant a named task. The [self-contained example](examples/external-runs/paired_job.py) closes the viewer, runs a validation job and restores the results. Use matching preview sources for the paired runner example.

[Install the Python or TypeScript SDK](docs/agent-sdk.md#install-the-sdk) · [Mount the DevPilot adapter](examples/devpilot/README.md)

Already have an agent stream? [Connect it in three lines](docs/agent-sdk.md), reopen the job in a browser or React Native app, and request a GitHub draft for the exact reviewed commit. The [DevPilot exercise](testing/devpilot_live/README.md) runs the upstream ReAct and Claude Code handlers.

Use **Infrastructure → Runners** to [review a shop change](docs/connected-runner.md#review-a-change-in-the-console), fix a failing boundary test and choose whether to keep the patch, commit, revert or push. The example uses an isolated local Git remote.

## Run Hexagon locally

Local usage telemetry defaults on. Set `HEXAGON_TELEMETRY=0` before starting, or run `./hexagon telemetry disable`. [See the fields, privacy controls and limits](docs/telemetry.md).

[Install and start Hexagon](https://docs.hexagon.autos/en/start/local) on Linux x86_64 with KVM or a Mac with Apple silicon. The launcher starts the API and prints the Console URL. You can explore the workspace without a cloud sandbox account.

To run a task, select a saved connection or connect your model provider in the Console. The VM can read the key you provide. Your provider may receive your files and charge for requests.

## Launch your first Session

Ask Pi 1.5.2 to write `hello.txt`. The client disconnects for three seconds, rejoins the same Run, closes the Session and checks the file again.

**Before you start** · This example uses E2B and an Anthropic Messages-compatible model. Both providers may charge you. Code in the sandbox can read the model key. Use a limited key and run the task only if you accept that access. For provider-native credentials, follow the [Vercel walkthrough](https://docs.hexagon.autos/en/start/first-session#optional-standalone-vercel-example).

**1. Start Hexagon.** On Apple silicon or x64 Linux, use Node.js 22.19+ and a regular user account. The first launch downloads a pinned PostgreSQL build and creates a private database. You can skip Docker, KVM and VM images for this cloud example. Local usage telemetry defaults on. [How to opt out](docs/telemetry.md)

```sh
git clone --depth 1 https://github.com/NexusFox88/Hexagon.git
cd Hexagon
npm ci
npm run workspace
```

Open the printed Console URL. Validate and enable your E2B and Messages connections. Starting Hexagon alone creates no cloud resources. [Workspace details and setup with your own PostgreSQL](docs/local-installation.md)

**2. Pick one client.** Open a second terminal in an empty, private directory outside the checkout. Select the workspace you just started, especially if you already run Hexagon elsewhere. Skip this export for a different installation.

```sh
export HEXAGON_DATA_DIR="$HOME/.hexagon/sdk-workspace"
```

The first block below lists ready connections without creating a Session. The task saves a private recovery journal in the current directory. With the export above, `--resume` remembers the workspace even in a new terminal. For an older journal or a custom directory, set `HEXAGON_DATA_DIR` again first.

<details>
<summary>Python 3.10+</summary>

[Review first.py](https://github.com/NexusFox88/hexagon-docs/blob/cf561e1ff2d01a4cbf44201ca3a99a4b3cac44f2/resources/examples/registry/first.py)

```sh
python3 -m venv .venv
.venv/bin/python -m pip install hexagon-agent-sdk==0.6.0
curl -fsSLo first.py https://raw.githubusercontent.com/NexusFox88/hexagon-docs/cf561e1ff2d01a4cbf44201ca3a99a4b3cac44f2/resources/examples/registry/first.py
.venv/bin/python first.py --check
```

With one ready pair, `--check` prints the full command. Verify the workspace and both connections before you run it. With several choices, fill in the template below using **connection IDs**. Keep API keys out of the command.

```sh
.venv/bin/python first.py --allow-guest-model-key SANDBOX_ID MODEL_ID
```

If the terminal closes or `--check` finds a previous attempt, read the original Run from this directory.

```sh
.venv/bin/python first.py --resume
```

</details>

<details>
<summary>TypeScript · Node.js 22.19+</summary>

[Review first.mts](https://github.com/NexusFox88/hexagon-docs/blob/cf561e1ff2d01a4cbf44201ca3a99a4b3cac44f2/resources/examples/registry/first.mts)

```sh
npm install --prefix . @hexagon_ai/sdk@0.6.0
curl -fsSLo first.mts https://raw.githubusercontent.com/NexusFox88/hexagon-docs/cf561e1ff2d01a4cbf44201ca3a99a4b3cac44f2/resources/examples/registry/first.mts
node --experimental-strip-types first.mts --check
```

With one ready pair, `--check` prints the full command. Verify the workspace and both connections before you run it. With several choices, fill in the template below using **connection IDs**. Keep API keys out of the command.

```sh
node --experimental-strip-types first.mts --allow-guest-model-key SANDBOX_ID MODEL_ID
```

If the terminal closes or `--check` finds a previous attempt, read the original Run from this directory.

```sh
node --experimental-strip-types first.mts --resume
```

</details>

**3. Check the result.** The last line should end in `sandbox deleted | hello.txt verified after close`. The example checks that E2B created and deleted the same sandbox and that the file still contains `Hello from Hexagon` followed by a newline. Open it in `.first-python` or `.first-typescript`.

If the file is saved but cleanup is unconfirmed, check the original Session in Console and use `--resume` in the same directory. Avoid starting another task.

You can also run `--resume` after success. It checks the deletion record and downloads the file again. It never submits work or closes a Session. If the Session is still open, close it in Console once the Run finishes. If the submit response never arrived, the current source server can [find the original Run](sdk/README.md#lost-the-reply-to-a-run-submission) using the saved Session and request key. If the lookup fails or there is no Session ID, [inspect the original request](https://docs.hexagon.autos/en/operate/reconciliation) in Console. Keep the journal and avoid submitting another task.

After confirming sandbox deletion, return to the checkout and run `npm run workspace -- stop`. Start it again with `npm run workspace` to use the same connections and read past Runs. In the client terminal, `unset HEXAGON_DATA_DIR` restores normal SDK discovery.

[Check who can read the file](https://docs.hexagon.autos/en/start/embed#check-access-to-hello-txt) · [Full walkthrough](https://docs.hexagon.autos/en/start/first-session) · [Vercel Python](examples/documentation/first-session.py) · [Vercel TypeScript](examples/documentation/first-session.ts)

[How did it go?](https://github.com/NexusFox88/Hexagon/issues/1) Share just the line ending in `verified after close` or the step where you got stuck. The thread is public. Please leave out IDs, logs, keys and journals, and say if we may count your trial anonymously.

## A control plane you can reason about

```mermaid
flowchart LR
    APP["Your application<br/>Python · TypeScript · REST"] --> CP["Hexagon control plane<br/>Sessions · Runs · Events · Access"]
    UI["Console<br/>Configure · Inspect · Operate"] --> CP
    CP --> SB["Sandbox<br/>Runtime + selected Harness"]
    SB -->|Direct model request| LLM[Your model endpoint]
    SB -->|Sandbox-local tool execution| TOOLS[MCP · Applications · HTTP tools]
    CP -.->|Explicit online broker tools only| TOOLS
```

**The control plane owns lifecycle. The Sandbox runs the Harness.** PostgreSQL persists state and events. Runtime supervises agent processes. Your application owns business identity and user permissions. You can run the control plane locally or host it. A local control plane can use a local BoxLite VM or a cloud Sandbox.

| Build next | Guide |
| --- | --- |
| Add an agent to your backend | [Backend integration](https://docs.hexagon.autos/en/build/backend-integration) · [Use cases and boundaries](https://docs.hexagon.autos/en/start/use-cases) |
| Supply a repository or project | [Project context](https://docs.hexagon.autos/en/build/project-context) |
| Connect tools and handle approvals | [Tool authorization](https://docs.hexagon.autos/en/build/tool-authorization) · [Approvals](https://docs.hexagon.autos/en/build/approvals) |
| Operate and recover your deployment | [Self-hosting](https://docs.hexagon.autos/en/operate/self-host) · [Recovery](https://docs.hexagon.autos/en/build/recovery) · [Backup](https://docs.hexagon.autos/en/operate/backup-restore) |
| Extend the execution stack | [Code boundaries](https://docs.hexagon.autos/en/contribute/codebase) · [Harness integration](https://docs.hexagon.autos/en/integrations/harnesses) |

## Compatibility and verification

The [November 30 clean-installation journey](testing/evidence/2026-11-30-release-readiness-journey.md) covers Console configuration, installed Python and TypeScript SDKs, E2B / Pi 1.5.2 / MiniMax Chat Completions, and real Exa calls. Both SDKs restored files and conversation after pause, completed work while the control-plane process was offline for three minutes, and retrieved results after restart. All three test Sessions were closed and their cloud resources confirmed absent.

The [expanded autonomous matrix](testing/evidence/2026-11-29-expanded-autonomous-matrix.md) records broader Sandbox / Harness / SDK / protocol coverage. Use the [support ledger](docs/release/support.md) to distinguish verified, failed, unverified and unsupported cases. An available integration does not imply every combination is verified. Ordinary model and Tool execution stays inside the Sandbox; it does not require a reverse connection to the control plane.

Source availability is separate from signed distributions and package-registry releases. [Distribution release checks](release-policy.json) retain their review requirements; this repository does not claim a stable-release SLA or universal compatibility.

Pause is distinct from close and does not universally mean zero billing. Recovery may restore files and native conversation without preserving every process. Unknown remote outcomes require [reconciliation](https://docs.hexagon.autos/en/operate/reconciliation), not blind retries. Keep the database and its matching encryption key together; see [security boundaries](SECURITY.md).

## Build with us

Use the contribution options and policies in the [main repository](https://github.com/NexusFox88/Hexagon), and prepare reviewable changes through the contribution guide. Good contributions make the fleet easier to operate: a reproducible provider failure, an adapter with lifecycle tests, a complete SDK journey, or a clearer first-run experience. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and [development setup](https://docs.hexagon.autos/en/contribute/development).

```sh
export TEST_DATABASE_URL='postgres://YOUR_USER@127.0.0.1:5432/hexagon_test'
npm run verify
npm run verify:packages
npm run release:check
```

Use an isolated test database and the documented packaging prerequisites. Deterministic tests and real cloud acceptance are separate; cloud tests consume your resources. See [testing](https://docs.hexagon.autos/en/contribute/testing).

[Apache-2.0](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [All documentation](https://docs.hexagon.autos/en/directory) · [Chinese documentation](https://docs.hexagon.autos/zh-CN) · [Brand assets](brand-assets/README.md)

## Integration guides

- [Embed an agent in an existing application backend](https://hexagon.autos/blog/embed-agents-in-existing-backend/)
- [Understand control plane, harness, and sandbox responsibilities](https://hexagon.autos/blog/agent-control-plane-harness-sandbox/)
- [Recover event streams without duplicating work](https://hexagon.autos/blog/recover-agent-stream-disconnects/)

Star the repository to follow development. Start with a verified combination and check its documented operating boundaries before deployment.

The [autonomous execution matrix](testing/autonomous-execution-matrix.md) revalidates model/Tool execution while the control plane is stopped, result recovery and pause/wake continuity. Historical proxy-era passes do not certify this contract. No reverse credential tunnel or Sandbox callback is required.
