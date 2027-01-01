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

**[Try a failed save in your browser](https://hexagon.autos/try/event-replay/#saved)** · Your app saw eight events and saved six. Can you get all twelve back without running the job twice? No account or model needed.

[Check your own reader offline](https://hexagon.autos/try/event-replay/Hexagon-Replay-Kit.zip) · [Compare Stop with closing a tab](https://hexagon.autos/try/stop-or-disconnect/) · [See how a worker recovered](https://hexagon.autos/try/worker-recovery/)

## From a prompt to an operated fleet

An agent needs more than a model call. It needs a workspace, a runtime, permissions, continuity and a way to see what happened.

- **Choose your execution stack.** Bind a Sandbox, a versioned Harness and a model endpoint per Session. Register custom OCI Harness images where the provider supports them.
- **Keep the conversation alive.** Continue work in the same Session, inspect its pinned initialization, and reuse that definition in SDK code or the Playground.
- **Treat execution as infrastructure.** Observe Runs, reconnect to persisted events, cancel work explicitly, and reconcile uncertain cloud operations.
- **Give agents scoped access.** Connect remote MCP, applications and HTTP tools. Sandbox management credentials stay in the control plane. Model and ordinary Tool calls execute directly in the Sandbox with explicit credential delivery; approval-dependent Tools are an opt-in online broker path.
- **Deliver more than text.** Retrieve answers and exported artifacts. Inspect private previews where supported. Retain exported artifacts after workspace closure.
- **Let idle workspaces rest.** Pause and automatic wake follow provider-specific strategies. Session identity survives supported idle transitions; recovery scope depends on the stack.

If your existing job queue, agent SDK and sandbox already handle task identity, observation and cleanup, keep that simpler path. Hexagon is an open-source, self-hosted Agent control plane; evaluate its operating cost and the compatibility evidence for your chosen stack.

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

Already have a job queue or agent loop? [Record a run and resume its timeline](docs/external-runs.md) without provisioning a sandbox or changing model providers. For work on a machine you control, [pair a runner](docs/connected-runner.md) and grant a named task. The [self-contained example](examples/external-runs/paired_job.py) closes the viewer, runs a validation job and restores the results. These interfaces ship in the source preview and require the matching SDK.

[Install the Python or TypeScript SDK](docs/agent-sdk.md#install-the-sdk) · [Mount the DevPilot adapter](examples/devpilot/README.md)

Already have an agent stream? [Connect it in three lines](docs/agent-sdk.md), reopen the job in a browser or React Native app, and request a GitHub draft for the exact reviewed commit. The [DevPilot exercise](testing/devpilot_live/README.md) runs the upstream ReAct and Claude Code handlers.

Use **Infrastructure → Runners** to [review a shop change](docs/connected-runner.md#review-a-change-in-the-console), fix a failing boundary test and choose whether to keep the patch, commit, revert or push. The example uses an isolated local Git remote.

## Run Hexagon locally

Local usage telemetry defaults on. Set `HEXAGON_TELEMETRY=0` before starting, or run `./hexagon telemetry disable`. [See the fields, privacy controls and limits](docs/telemetry.md).

[Install and start Hexagon](https://docs.hexagon.autos/en/start/local) on Linux x86_64 with KVM or a Mac with Apple silicon. The launcher starts the API and prints the Console URL. You can explore the workspace without a cloud sandbox account.

To run a task, select a saved connection or connect your model provider in the Console. The VM can read the key you provide. Your provider may receive your files and charge for requests.

## Launch your first Session

**1. Start the control plane.** You need Node.js 22.19+, a dedicated PostgreSQL database and Python 3.10+ if using the Python SDK. No public credential ingress is required; see [installation prerequisites](https://docs.hexagon.autos/en/start/install).

```sh
git clone https://github.com/NexusFox88/Hexagon.git
cd Hexagon
npm ci

# Use an existing dedicated database and your PostgreSQL credentials.
export DATABASE_URL='postgres://YOUR_USER@127.0.0.1:5432/hexagon'
npm run local -- doctor
npm run local -- start
```

If you already have a source checkout, run from its root instead of cloning again. Full data-directory and SDK preparation is in the [installation guide](https://docs.hexagon.autos/en/start/install).

**2. Connect your infrastructure.** Open [Console](http://127.0.0.1:8787/console/), validate and explicitly enable one Sandbox and one model connection, then choose a compatible Harness in API Playground. Local Console and `Hexagon.local()` discover workspace access automatically—no manual API token. Hosted clients use explicit credentials.

**3. Submit from your application.** Install the [TypeScript SDK](https://www.npmjs.com/package/@hexagon_ai/sdk) in your application directory. For [Python](https://pypi.org/project/hexagon-agent-sdk/), run `python -m pip install hexagon-agent-sdk` and follow the [SDK guide](docs/agent-sdk.md#install-the-sdk).

```sh
npm install @hexagon_ai/sdk
```

```ts
import { Hexagon } from '@hexagon_ai/sdk';

const hexagon = await Hexagon.local();
const session = await hexagon.createSession({
  harness: { id: 'pi', version: '1.5.2' },
  sandbox_connection_id: 'YOUR_SANDBOX_CONNECTION_ID',
  model_connection_id: 'YOUR_MODEL_CONNECTION_ID',
  credential_mode: 'provider_native', // Requires a verified native-injection adapter.
  env: { APP_ENV: 'development' },
});

const run = await hexagon.submit(
  session.id,
  'Create hello.txt in the supplied Run artifact directory, then explain it.',
  crypto.randomUUID(), // Keep this key when retrying the same submission.
);

console.log({ session: session.id, run: run.id });
// Inspect execution in Console, or query hexagon.run(run.id).
```

Submission returns a Run, not a completed answer. Use the complete [Python](examples/documentation/first-session.py) or [TypeScript](examples/documentation/first-session.ts) journey to wait for completion, download and verify artifacts, close the Session and check retention. Those programs keep a private recovery journal. API Playground also generates programs for your selected connections.

**[Follow the full first-Session walkthrough →](https://docs.hexagon.autos/en/start/first-session)**

Cloud execution uses your provider and model accounts. The source startup commands above require an existing PostgreSQL database. Close unused Sessions and confirm cleanup; a disconnected client does not stop a Run.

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

**The control plane owns lifecycle. The Sandbox runs the Harness.** PostgreSQL persists state and events. Runtime supervises agent processes. Your application owns business identity and user permissions. Local versus hosted describes the control plane; agent execution uses cloud Sandboxes.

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
