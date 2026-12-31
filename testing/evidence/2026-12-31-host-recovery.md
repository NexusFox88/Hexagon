# Host recovery, 31 December 2026

[Linux host acceptance](https://github.com/NexusFox88/Hexagon/actions/runs/52947712484) · [Repository verification](https://github.com/NexusFox88/Hexagon/actions/runs/52947712566) · [Run the examples](../../examples/integrations/README.md)

The test used operator-owned accounts, files and disposable databases. No upstream project has been counted as an adopter. The external host workflow requires no model credentials.

## What ran

| Host | Entry point and fault | Observation |
| --- | --- | --- |
| Paseo 0.23.2 | CLI and daemon with a custom ACP provider, two CLI readers, one disconnected. Restarted the daemon and loaded the same conversation. | Native message IDs survived. The original session answered status and accepted another check. Paperclip opened the same assignment. Only one syntax report existed. |
| Paseo server 0.23.2 | Killed a child in the native MessageReceipts dispatch window before acknowledgement. One recipient committed the write, another had no receipt. | Native replay reported uncertainty. The first case was reconciled from an independent database. The second stayed active. A changed payload conflicted and no replay resent the message. |
| Paperclip server 2026.1221.0 | Installed a packed local adapter using the published plugin loader and an empty plugin store. Used two concurrent wakes, another round, lost cleanup confirmation, operator review, generation change and removal. | Wrong company refused. Duplicate wakes produced one effect per authorized round. A pending approval ran zero times. Changing the generation failed. Verified cleanup allowed reopening without repeating work. Uninstall removed the registry entry. |
| Orca 1.4.328 | Published Linux runtime, real repository and two same-title terminals. Restarted the runtime, delivered an old snapshot, then varied PID and ownership fields in captured records. | Two markers total. Incarnations remained distinct from titles and PIDs. The older snapshot did not replace the current one. Insufficient evidence returned unknown. No process control or automatic resume. |
| Microsoft Agent Governance Toolkit at fff735d | Used its Python approval coordinator. Killed the writer before and after commit, then withheld destination evidence. | The same consumed approval yielded not applied, applied and pending respectively. The negative result used an isolated single writer and authoritative SQLite read after verified exit. |
| DevPilot at 5e73417 | Ran both ReAct and Claude Code on the delivery threshold fixture with the configured model. Killed each worker after its edit, before its tool acknowledgement. | Each repair passed all three checks. ReAct advanced from event 14 to 15 and Claude Code from 5 to 6. Both recorded a failed worker and applied edit. Two fresh readers left bytes and mtime unchanged. The separate pinned XHR parser test also passed. |

The Paseo provider executes one named check and supports a narrow prompt vocabulary. Paperclip's native process scheduler, hosted adapter marketplace and board UI were outside the plugin-loader test. These runs do not establish a fix for a scheduler bug or for mobile draft loss. Orca PID reuse was injected in captured snapshots. No live process was reassigned.

## SDK and infrastructure

- Node 24, PostgreSQL 17 locally and PostgreSQL 16 in Linux CI. Application and owner tokens were distinct. Tests rejected cross-tenant access, stale versions, reused receipts, wrong generations and mixed runner ownership.
- The installed Python wheel and Node archive each recovered a local report. Both installs and both demos took 1.26 seconds together from already-downloaded files with a running server. This excludes downloads and starting the control plane.
- The cloud run used E2B, Pi 1.5.2 and a real model. Both SDKs uploaded a file, started a task, disconnected and killed the isolated control plane and PostgreSQL while the task ran. Repeating the submission returned the same run ID after 2.611 seconds in Python and 2.616 seconds in TypeScript. Each ran another turn, replayed the cursor and closed its session. Python saw 56 and 21 events, TypeScript 66 and 22. All four recorded resource operations completed. Private run and provider references stay outside the repository.
- The E2B test covered recovery and cleanup. It did not repeat every preview, artifact and protected API scenario in the broader acceptance matrix. The separate package verification ran 28 tests, including cross-language interoperability.
- The Console was exercised in Chrome with English at 1320 px and Simplified Chinese at 390 px. Keyboard navigation, approval, revocation, resulting API state and horizontal overflow checks passed.

## Contention and history

The Linux workflow ran 100 rounds of duplicate child notification, consumption, approval, grant and terminal acknowledgement. Both an inbox result and a regular operation were processed per round. It counted 200 granted callbacks. The Paperclip and Paseo checks separately counted actual destination writes.

Each reader fetched 100,000 synthetic events in 200 pages, rebuilding its SDK client 100 times. First pages arrived at 9 and 10 ms and total times were 1,319 and 1,318 ms. Peak sampled RSS of the combined client and server process was 326 MiB. A second pass aborted and reopened the actual HTTP streams every 1,000 records. Each reader saw all 100,000 consecutive events, with first records at 14 and 12 ms and total times of 2,052 and 2,051 ms. These are loopback measurements, not an ACP history benchmark or a production latency guarantee.

## Additional integration coverage

| Scope | Evidence | Remaining boundary |
| --- | --- | --- |
| Hermes | [TestHost](../host-integrations/hermes.py) from the upstream SDK at 262d66c, a new host per call and the installed Python wheel. Wrong chat and stale generation denied. | No live gateway or Kubernetes Pod replacement. |
| Goose 1.64.0 and OpenClaw 2026.12.24 | The released Goose CLI ran the stdio extension. An isolated OpenClaw Gateway served authenticated tool requests on loopback. In one round Goose wrote first. In the next OpenClaw wrote first. Both clients repeated the call and read the receipt. Two rounds produced two reports. | A deterministic chat protocol fixture drove Goose tool selection. The [separate fault test](../host-integrations/tools.mts) used paired MCP transports, a delayed write, lost acknowledgement and a revoked invocation. No model quality or third-party adoption claim. |
| AG-UI, Promptfoo, Open Design | [AG-UI 1.0.9 schemas and provider tests](../host-integrations/readers.mjs) cover duplicate argument fragments, conflicting replay, partial messages, unfinished responses and redacted diagnostics. | Local provider contract only. |
| DeepEval and LangWatch | [Offline readers](../host-integrations/readers.py) used DeepEval 4.3.7 and LangWatch 2.4.0 with an in-memory OpenTelemetry sink. Same arguments gave two calls, replay gave one, intent alone remained unconfirmed and ordinary telemetry gave zero. | No hosted ingestion claim. An independent SQLite outbox retained an uncertain acknowledgement across restart. |
| ADK, Microsoft Agent Framework, CrewAI and nanobot | [Python workflow example](../host-integrations/branches.py) exercised mixed read and write recovery, branch identity and a legitimate second request against Hexagon. | Synthetic host inputs, without running those frameworks. |
| T3 Code 0.1.18 | Verified the macOS arm64 release checksum and used the real server, browser provider settings and thread CLI with the published 0.3.0 SDK. Reopened the same thread after restarting the server. Three replies, one report per round across two rounds. | The first attempt exposed two incompatibilities. Version negotiation and wrapped commands were fixed in the adapter after the SDK tag. No SDK bytes changed. |
| Zed 1.33.0 | [Native Linux editor on Xvfb](https://github.com/NexusFox88/Hexagon/actions/runs/52952303760) started the same ACP program, checked the assigned file, restarted and read the applied result in a new thread. Two sessions and one report. | [Another run](https://github.com/NexusFox88/Hexagon/actions/runs/52952705226) opened a disposable trusted project, restarted the editor and focused the original thread. Both turns had the same ACP session ID. One report. No SSH failure was injected. |
| Langflow, Vercel AI, assistant-ui, LangGraph, Vibe Kanban, CopilotKit and Mastra | Shared checks cover stale decisions, duplicate text, history gaps, sibling isolation, pagination and cancellation. | Shared contract checks do not establish native compatibility with those seven applications. |

The first OpenClaw installation exposed three issues that the registration harness missed. The host needs a synchronous module graph, a manifest naming both tools and an operator path stable across module capture. The corrected installation reported two tools and no diagnostics. A non-owner resolved zero tools. A detached inspection call had no invocation authority. The Gateway tests checked the returned tool content because a successful HTTP request can still contain a tool error.

## Reproduction and rollback

Run the external host workflow on an isolated branch, or follow [.github/workflows/host-acceptance.yml](../../.github/workflows/host-acceptance.yml) with a disposable PostgreSQL instance. `npm run check`, `npm run verify:packages` and the release archive audit are separate gates. The cloud and live model tests are separate from public CI. Do not publish their operator profiles.

Stop new work first. Reconcile active grants before switching adapters. Remove the provider entry or local plugin and revoke dedicated tokens. Preserve evidence and database migrations. Older control planes can reject a database with newer migrations. Roll back clients while keeping a compatible server. Never silently start an old binary against the upgraded database.
