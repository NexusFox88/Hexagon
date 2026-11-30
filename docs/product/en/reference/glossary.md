> Credential architecture update (2026-11-21): proxy/ingress instructions on this page are obsolete. Sandboxes call model endpoints directly. Use explicit `credential_mode` (`provider_native` or `sandbox`); see the repository `docs/secret-management.md`. Proxy-based historical results are not verification of the new contract.

# Glossary

This reference defines product terminology. API identifiers, error codes, and code fields remain untranslated. Interpret states by object: Session, Run, Runtime, and cloud resources have distinct state models.

> Version scope: [November 20, 2026 development snapshot](../changelog.md#documentation-snapshot--november-20-2026).

| Term | Chinese equivalent | Meaning and boundary |
| --- | --- | --- |
| [Session](../concepts/sessions-runs-agents.md) | 会话工作上下文 | A durable work-context identity linking pinned configuration, workspace, conversation, and cloud resources. Not a particular machine; recovery can change the resource. |
| [Run](../concepts/sessions-runs-agents.md) | 一次任务执行 | The durable execution record of one submission. A Session allows one active Run; authorization/approval waits remain active. |
| [Agent template](../build/agent-templates.md) | Agent 模板 | Optional reusable configuration with immutable revisions. Direct Session creation requires no template. |
| [Control plane](../concepts/execution-architecture.md) | 控制平面 | The service owning Sessions/Runs, tenant checks, credentials, durable events, and cloud-resource operations. |
| [Sandbox](../integrations/sandboxes.md) | 云执行环境 | A remote isolated environment for task code, supplied by a provider and lifecycle-managed by the platform. Not a Console page. |
| [Sandbox Runtime](../concepts/execution-architecture.md) | Sandbox 内运行服务 | The in-Sandbox supervisor for Harness processes, Tool mailboxes, and execution communication. It does not own cloud-account operations. |
| [Harness](../integrations/harnesses.md) | Agent 执行引擎 | An engine running the model-driven loop, such as Pi/OpenCode; chosen separately from provider and model protocol. |
| [Provider](../integrations/choose.md) | 服务提供方 | An adapter target for a connection kind. Fly Sprites and Fly Machines are distinct; vendor identity does not imply uniform capabilities. |
| [Connection](../build/connection-lifecycle.md) | 连接 | Tenant-owned account configuration, endpoint, and access policy with validation, enablement, and version state. Not a single socket. |
| [Binding](../build/tools.md) | 绑定 | A named Session association, such as an alias-to-connection ID mapping in tools or connections. It does not expand permissions. |
| [ToolBroker](../build/tools.md) | 工具调用管理服务 | The control-plane component managing Tool authorization, approval, dispatch, durable calls, and unknown outcomes. |
| [Agent Tool](../build/tools.md) | Agent 可调用工具 | A named capability discoverable and callable by a Harness through the platform, supplied by HTTP Tools, applications, or Remote MCP. |
| [Authorization](../build/tool-authorization.md) | 授权 | Establishing and maintaining authority to access an account/Tool. A credential does not prove access to every resource. |
| [Approval](../build/approvals.md) | 调用审批 | A decision on executing a specific operation and arguments; not account login or a substitute for upstream permissions. |
| [Secret](../operate/credentials.md) | 受管理密钥 | An encrypted credential resource whose value is not echoed. Rotation/disable and reference-aware deletion apply. |
| [Variable](../concepts/security-boundaries.md) | 变量 | Ordinary guest-readable configuration, not a Secret. Putting a key here does not protect it. |
| [Preflight](../integrations/choose.md) | 预检 | Checks configuration, references, capabilities, and credential delivery before allocation; not proof of live connectivity, quota, or task success. |
| [Validation](../build/connection-lifecycle.md) | 连接验证 | Adapter-specific verification, sometimes only structural/list checks. Inspect its actual scope. |
| [Pinned configuration](../concepts/initialization.md) | 固定配置 | Configuration versions and policy retained by a Session, not silently rewritten by later connection/template edits. |
| [Idempotency key](../build/recovery.md) | 幂等键 | Identifies one logical submission. Preserve key/input after lost responses; use a new key for a new turn. |
| [Durable event](../concepts/events-and-recovery.md) | 持久事件 | A state/activity record persisted before streaming. Disconnect does not cancel execution; cursors resume observation. |
| [Artifact](../build/artifacts.md) | 产物 | An exported downloadable deliverable that may survive close. Arbitrary workspace files are not automatically artifacts. |
| [Private preview](../build/private-preview.md) | 私有预览 | Authorized, expiry-bound access to a running service; not public deployment or a permanent URL. |
| [Pause / suspend](../build/idle-and-wake.md) | 暂停 | An idle state retaining recovery context, not deletion. Memory/filesystem preservation depends on provider strategy. |
| [Provider-managed standby](../concepts/serverless-lifecycle.md) | 供应商自动待机 | Provider-controlled standby whose compute/billing state may not be directly observable. |
| [Resume / wake](../build/idle-and-wake.md) | 恢复 / 唤醒 | Continuing the same Session, possibly by resuming a VM or recreating from filesystem snapshot. |
| [Close](../operate/reconciliation.md) | 关闭 Session | Terminates the Session and coordinates cloud cleanup. Accepted close does not by itself confirm remote deletion. |
| [Cancellation](../build/recovery.md) | 取消 Run | Stops further execution of that Run; cannot undo external writes and is not automatically Session close. |
| [Unknown outcome](../operate/reconciliation.md) | 结果未知 | A remote operation may have happened without a definitive receipt. Not failed and not permission to retry blindly. |
| [Reconciliation](../operate/reconciliation.md) | 对账 | Checking original operations/resources/external records and recording conclusions, not rerunning an action to guess its outcome. |
| [OCI digest](../integrations/harnesses/oci.md) | OCI 内容摘要 | An immutable image-content identity, unlike a mutable tag; preparation can still modify the execution filesystem. |
| [Native session ID](../build/multi-turn.md) | Harness 原生会话标识 | Harness-owned history identity, distinct from Hexagon Session ID and cloud resource ID. |
| [Local / hosted](../operate/self-host.md) | 本地 / 托管控制平面 | Describes control-plane deployment, not local task execution on the user computer; real tasks use cloud Sandboxes. |
| [Verified combination](../integrations/verified-combinations.md) | 已验证组合 | Evidence scoped to exact versions, protocols, SDKs, scenarios, and date; not certification of every catalog capability. |
| [Agent revision](../build/agent-templates.md) | Agent 修订版本 | An immutable version of one Agent template definition, selected when creating a Session. It is not a Harness software version, and revising it does not migrate existing Sessions. |
| [Workspace](../concepts/persistence.md) | 工作区 | Files available to task execution inside the Sandbox. It is not the durable artifact store, and retention depends on the lifecycle strategy. |
| [Model protocol](../integrations/model-protocols.md) | 模型协议 | The request/response wire contract, such as Messages, Chat Completions or Responses. A model/vendor name does not establish protocol compatibility or imply conversion. |
| [Event cursor](../build/stream-events.md) | 事件游标 | A position for reading durable Run events, represented as a numeric string. It is neither an event count nor the internal Runtime cursor; gaps are valid. |
| [Runtime invocation](../concepts/events-and-recovery.md) | Runtime 调用 | The persisted instruction for a Harness process execution managed by Runtime. Reconnecting to an existing invocation is not submitting a new Run. |
| [Resource operation](../operate/reconciliation.md) | 资源操作 | A durable record of a cloud lifecycle operation such as create or delete. Its completion concerns that operation, not the Run result or account-wide cleanup. |
| [Lease / generation](../concepts/events-and-recovery.md) | 租约／代次 | Time-bounded worker ownership plus a fencing generation used to reject stale control-plane writes. It cannot roll back an upstream side effect. |
| [Tenant](../concepts/security-boundaries.md) | 租户 | The ownership boundary used by control-plane resource lookups and bindings. It does not automatically separate every end user in an application sharing one tenant. |

## Avoid ambiguous claims

- “Task completed” requires the actual Run terminal state and deliverable checks, not just model text. “Cleanup completed” additionally requires remote confirmation.
- “Connection works” must specify structural validation, account validation, enablement, or actual invocation. Ready does not prove permission for every operation.
- “Recovery supported” must identify preserved files, conversation, processes, or memory and the exact provider/Harness evidence.

Prefer explicit actions: submit a new Run to the same Session, resume observing the original Run, or close and confirm cleanup. Do not use “restart” interchangeably for recovery, replay, recreation, and deletion.

## Name the operation and the identity you retain

| Intent | Precise wording | What remains the same |
| --- | --- | --- |
| Browser reconnect after a network break | Resume observing the original Run | Run ID and committed event cursor; no new submission |
| Recover a lost submission response | Recover the original submission | Session, input, origin and idempotency key |
| Ask for another change to the same project | Submit a follow-up Run | Session; the new turn gets its own idempotency key |
| Start another project with the same setup | Create a Session from the selected Agent revision | Template ID/revision; workspace and history are separate |
| Continue after idle suspension | Wake the same Session | Session identity; cloud resource identity may change |
| End work and release resources | Close the Session and confirm deletion | Historical records remain queryable within their retention contract |

“Replay” needs an object: replaying durable events is observation; replaying an external write can repeat a side effect. “Retry” likewise needs the original request identity and a stated policy. See [recovery](../build/recovery.md).

## Writing and translation convention

Keep `Session`, `Run`, `Harness`, `Runtime` and API field/state values unchanged in both languages. Chinese prose may introduce the explanatory term in this table, then use the API-facing name for precision. Use “Agent template” when discussing reusable configuration and “Agent revision” for its selected version; a bare “Agent” can otherwise mean the running model-driven engine.

Do not translate `waiting_authorization` or `waiting_approval` into new wire values. UI labels may explain them, but actions come from the related connection, approval and Tool-call records. Likewise, `unknown` is a recorded uncertainty, not a translated synonym for `failed`. The [state reference](events-and-states.md) owns the exact state definitions; this glossary is the terminology entry point.

This page summarizes the linked contracts and implementation explanations; it introduces no API or state values. Next: [object relationships](../concepts/sessions-runs-agents.md), [capabilities and evidence](../concepts/capabilities-and-evidence.md).
