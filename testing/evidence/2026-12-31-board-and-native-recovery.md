# What happens after the worker edits the file?

These are integration trials run by the Hexagon team. They establish behavior in the listed environments. Adoption requires separate evidence from the host project.

## Paperclip Server 2026.1221.0

The self-hosted server used an isolated PostgreSQL database, a local board user and the external adapter. Its worker used the published TypeScript SDK 0.3.0 against a separate Hexagon server. I used the board API to create the company, agent and issues. I used the Chrome UI to promote the first assigned issue from Backlog to Todo, request a retry, review results and close the tasks.

| Task | Observation |
| --- | --- |
| Delivery fee at the free-shipping threshold | The [DevPilot test shop](https://github.com/itsmeavanish/Neo--DevPilot-Agent/blob/830263f6474df500c1cc90379b0d7e18e98b08e8/tests/fixture_repo.py) charged 40 rupees for an order of 500. The first test run had two passes and one failure. The approval gate left the checkout unchanged. A trusted worker applied the preselected one-line patch and all three tests passed. |
| Review [the proposed DevPilot revision](https://github.com/itsmeavanish/Neo--DevPilot-Agent/pull/60/commits/d05dbb70050907a351f314e570260a851973edec) | The assigned worker ran the eleven replay tests on the actual checkout. A status-only handoff returned HTTP 422. Specifying a human reviewer fixed the transition. An earlier attempt to reuse the issue ID hit a receipt conflict. I reconciled that handoff against its recorded activity. The test report stayed unchanged. |
| Check the full backend | The first synchronous attempt failed without producing the required report. After confirming it had stopped and no report existed I opened a new round. The asynchronous worker kept the server responsive, ran 951 passing tests and handed the issue to the named reviewer. I verified a successful heartbeat, an applied handoff receipt and the final Done status. |

### Interrupting the first task

1. After the test run wrote its receipt, I killed the isolated Paperclip process before it acknowledged the write. The operation remained active. On restart Paperclip recorded `process_lost`. A regular wake was refused with `execution_reconciliation_required`.
2. I checked the old process had exited, matched the saved generation, intent and resulting file digest, inspected the Git diff and ran the three tests again. I resolved the original operation using the recorded evidence.
3. The board's Retry control queued a person-authorized retry. It ran after Paperclip finished its execution checks. That heartbeat contained `taskRetryRequestId`. The issue was still in progress. Two successful `issue_disposition_repair` wakes shared one `recoveryActionId` and pointed to different prior runs. The file and receipt retained their original inode and modification time.
4. On the second issue three `issue_recovery_action_restored` wakes had different recovery IDs. The binding used an operator-assigned round across these attempts. The [updated adapter](../../examples/integrations/paperclip/README.md) can move verified work to a named person and confirm that exact change in issue activity. A board handoff has its own operation, separate from the write and cleanup.

The [Linux board test](../host-integrations/board.mjs) uses a small deterministic check. It covers installation, scheduling, one receipt, reviewer assignment, completion and removal. The [other adapter tests](../host-integrations/paperclip.mjs) cover concurrent wakes, a new round, the wrong company, stale approval and a lost cleanup acknowledgement. Both [passed on Linux](https://github.com/NexusFox88/Hexagon/actions/runs/52961753000). The local browser crash exercise above is separate. The built-in process adapter's pause/resume behavior was outside this test.

## DevPilot

[Native handoff and worker interruption](https://github.com/NexusFox88/hexagon-recovery-examples/actions/runs/52958465863) used the released Python wheel, real HTTP routes and PostgreSQL with deterministic provider responses. Retrying a lost submission against the native run after a backend restart left one tool call. The separate interrupted ReAct and Claude Code edit scenarios each produced one edit. [The backend suite on Python 3.12 and 3.14](https://github.com/NexusFox88/hexagon-recovery-examples/actions/runs/52958465942) checked compatibility without the optional SDK.

## Native recovery tests

The [manual CI workflow](../../.github/workflows/native-host-recovery.yml) uses the released 0.3.0 SDK artifacts, checks their hashes and starts disposable services. No model credentials are needed. Each row states where the upstream code runs.

| Host | Exercise and result |
| --- | --- |
| Hermes Agent 262d66c | [Three Python processes](https://github.com/NexusFox88/Hexagon/actions/runs/52962613795) opened the gateway's local SessionStore and the native plugin tool handler. The transcript survived a restart. A different session could not read the receipt. A new worker could not spend an earlier grant. A second decision produced one file, and the last process read the same receipt. The registrar and local identity were supplied by the test. No hosted chat account was connected. |
| Google ADK 2.17.1, Microsoft Agent Framework Core 1.29.0, CrewAI 1.15.56, nanobot-ai 0.5.1 | Each runtime dispatched its own Python tool. A retry returned the first receipt. A new order with identical arguments produced a second receipt. A different branch could not consume the saved batch. |
| LangGraph 1.3.6 | Two interrupted threads used separate approvals. Replaying the old checkpoint after the first transfer raised HTTP 409 with `approval_unavailable`. The sibling still completed separately. This uses an in-memory checkpointer. |
| Langflow's lfx 1.14.1 | The checkpoint runtime restored one decision without consuming a pending sibling. An earlier paid operation returned its original receipt. |
| Vercel AI 7.1.23 and assistant-ui | An interrupted UI message stayed streaming. A split replay boundary produced the stored and live bytes separately. After expiration the upstream assistant-stream Redis store refused the old cursor. An incomplete Hexagon history failed the continuity check. |
| Vibe Kanban | A local WebSocket delivered the same prefix twice. Applying a full set of JSON Patch adds on top of the previous snapshot duplicated the first entry. A fresh snapshot with a checked prefix retained both entries in order and the original pending approval. This exercises the upstream patch reader with a loopback transport. It does not change the mobile client. |
| CopilotKit and AG-UI 1.0.9 | After overlap validation the connection replay handler saw one tool start. Its resulting message and the tool argument fragments referred to the same call. |
| Mastra 1.91.0 | A workflow suspended to LibSQL. The application could not approve it. After owner approval, a new process resumed the workflow. The local command exited before an inherited output pipe closed. Separate stop and output records confirmed exit code zero and the final bytes. |
| Open Design and Promptfoo 0.128.0 | The upstream diagnostic classified a refused endpoint. The projected summary omitted the private marker. The Promptfoo CLI distinguished two real calls from a repeated delivery of one synthetic receipt. |

These checks use controlled inputs. They exercise the host libraries, local services and the specified production entry points. They do not establish live provider behavior, every GUI path, or an upstream merge.
