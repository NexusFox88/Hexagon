# 控制平面、Runtime、Harness 与 Sandbox

Hexagon 把持久任务管理和云端进程执行分开。理解这个边界，可以判断故障应该在哪一层调查，也能避免扩展时让不同 Provider 的逻辑侵入应用接口。

> 适用版本：[2026 年 11 月 20 日开发快照](../changelog.md#文档快照2026-年-11-月-20-日)。

## 责任分工

| 层 | 拥有的责任 | 不由它决定的事 |
| --- | --- | --- |
| 应用 / SDK | 业务权限、提交意图、结果展示 | 云进程是否已经终止 |
| 控制平面 | Session / Run、调度、云资源操作、凭据、事件、产物 | Agent 的具体推理步骤 |
| Sandbox connector | 云创建、查询、文件、执行、私有访问、清理适配 | 业务 Session / Run 语义 |
| Runtime | Sandbox 内进程监督、Harness 调用与工具桥接 | Provider 账户管理 |
| Harness | Agent 逻辑、模型调用、工具选择、对话格式 | 控制平面的租户和审批规则 |

Console 消费同一控制平面 API。它配置、观察和管理工作，不是另一套独立执行后端。关闭 Console 不会关闭后台任务。

## 一次任务的顺序

```mermaid
sequenceDiagram
  participant App as 应用
  participant CP as 控制平面
  participant DB as PostgreSQL
  participant Cloud as 云 Sandbox / Runtime
  participant H as Harness
  App->>CP: 提交 Session 的一次 Run
  CP->>DB: 原子保存 Run 与事件
  CP-->>App: Run ID
  CP->>Cloud: 准备资源与调用
  Cloud->>H: 启动 / 继续 Agent
  H-->>Cloud: 事件、工具请求和结果
  Cloud-->>CP: 执行观察与产物
  CP->>DB: 持久状态、事件、导出内容
  CP-->>App: 查询 / 流式观察
```

工具可能进入授权或审批等待，云操作可能进入未知状态，因此实际流程包含暂停观察和对账分支。图示不是“每个远程请求一定收到响应”的承诺。

## 沿同一个项目任务理解边界

假设你的后端要求 Agent 为上传的项目添加筛选功能、运行测试并导出修改后的文件。业务请求及其与用户的关联由应用后端负责；Session 和 Run 记录由控制平面负责；工作文件与进程位于云 Sandbox；Runtime 监督 Harness，Harness 决定如何执行任务。

```mermaid
flowchart LR
  A[应用后端与 Console] -->|Session 和 Run API| C[控制平面]
  C -->|持久记录与导出产物| D[(PostgreSQL)]
  C -->|云资源创建、检查、清理| S[云 Sandbox]
  S --- R["Runtime / Harness<br/>工作区"]
  C <-->|私有调用与执行观察| R
  R -->|直连模型| M[模型服务]
  R -->|Sandbox 内 Tool 适配器| T[外部 Tool 服务]
```

箭头表达职责和数据流，不代表只有一个监听端口或一条网络连接。控制平面通过供应商通道主动访问 Runtime；Sandbox 不需要反向访问控制平面。Provider connector 运行在控制平面侧，不是 guest 中的 Agent 进程。

对这个任务而言，模型响应成功只是一项观察结果。Harness 仍需完成执行，worker 还要解释输出、捕获导出产物，之后才能完成 Run。当前产物实现将元数据和字节保存到 PostgreSQL。未导出的工作区文件受所选 Sandbox 的持久化行为约束。关闭 Session 会清理云资源，保留的 Run 记录和已导出产物仍可查询。

## 两种部署位置，相同的执行边界

### 本地控制平面

```mermaid
flowchart LR
  subgraph Local[开发者电脑]
    A[应用后端或 Console] --> C[本地控制平面与 PostgreSQL]
  end
  C -->|Provider API 与私有 Runtime 访问| S[运行 Runtime 和 Harness 的云 Sandbox]
  S -->|直连模型与 Tool| U[外部服务]
```

SDK 自动发现本地工作区，guest 在云中执行。无需公开本地端口或凭据入口。控制平面离线后，已经交给 Runtime 的普通任务在云资源有效期内继续运行；新任务调度、云资源对账和结果入库等待控制平面恢复。

### 托管控制平面

```mermaid
flowchart LR
  A[应用后端或 Console] -->|显式地址与鉴权| C[托管控制平面与 PostgreSQL]
  C -->|Provider API 与私有 Runtime 访问| S[运行 Runtime 和 Harness 的云 Sandbox]
  S -->|直连模型与 Tool| U[外部服务]
```

hosted 改变控制平面和持久服务的运行位置，不会把 Harness 执行移到 API 服务器。应用后端仍需校验业务用户权限并保护控制平面 Token。两种部署都需要受支持的 Sandbox／Harness／模型组合；图示不代表目录中的每一项都通过了同样的真实云旅程。

## 资源与凭据分别归谁管理

| 资源或权限 | 归属 / 位置 | 对这个任务的影响 |
| --- | --- | --- |
| 业务用户与请求映射 | 应用后端 | 检查哪个用户可读取或继续此 Session；租户校验不等于业务用户权限 |
| Session、Run、lease、事件游标、资源操作账本 | 控制平面与 PostgreSQL | 使用原 ID 恢复观察；API 响应丢失不能证明云资源不存在 |
| Provider 账户凭据与云资源 ID | 控制平面凭据存储及 connector／操作记录 | guest 不接收账户凭据；清理使用原资源身份 |
| Runtime 进程与 Harness 调用 | Sandbox 内 Runtime，配合控制平面持久化的调用记录 | Runtime 监督进程，不管理 Provider 账户 |
| 工作区与原生对话状态 | Sandbox／Harness，依具体适配器而定 | 连续性取决于具体暂停／恢复契约，不普遍保证内存保留 |
| 导出产物字节与元数据 | 当前实现中的控制平面 PostgreSQL | 完成导出后可独立于 Sandbox 保留；不是全部工作区文件的快照 |
| 模型凭据 | 控制平面加密保存；原厂注入或显式 guest 交付 | 原厂隔离取决于已实现的供应商能力；guest 交付意味着任务代码可读 |
| Tool OAuth 或 API 凭据 | 连接固定的执行策略 | Sandbox 内执行需显式交付凭据；控制平面执行需 broker 在线 |
| Runtime 鉴权 Token | 私有执行通道 | 保护控制平面对 Runtime 的访问，不是模型凭据 |
| 用户普通变量 | 静态加密保存，执行时进入 Harness 环境 | Agent 代码和子进程可读；托管凭据访问应使用受保护连接 |
| 预览票据与 OCI registry 凭据 | 独立的预览和镜像准备路径 | 预览票据授予访问权；registry 鉴权可能交给获准的 Provider builder，不属于普通 Harness 环境 |

模型与普通 Tool 在 Sandbox 内完成调用。Runtime 保存事件和结果，控制平面恢复后主动取回。交付凭据前检查账户授权及操作配置，但无法通过已断开的控制平面即时撤销 guest 已持有的凭据；应在上游轮换或撤销。

控制平面 Tool 是访问企业内网、人工审批等场景的显式例外：worker 主动拉取请求，通过供应商通道交回结果。这条路径依赖控制平面在线，不能宣称自主闭环。暂停在任务边界执行，不普遍承诺执行中审批的进程快照；文件和会话保留依赖具体供应商与 Harness。

## 用边界定位故障

应用断流：先恢复原 Run 的观察。worker 重启：观察持久 lease 和执行恢复。Runtime 不可达：不能推断进程停止。Provider 删除响应丢失：查原操作和资源 ID。模型协议失败：查 Harness 与端点兼容性，而不是更换业务 Session ID 掩盖问题。

读完后，你应能从业务请求追踪到云端执行，指出每类凭据由谁持有，并解释为什么客户端断开不等于取消。下一步：[持久事件与恢复](events-and-recovery.md)、[信任边界](security-boundaries.md)或[贡献者代码地图](../contribute/codebase.md)。

依据：[实现架构](../../../architecture.md)、[执行 worker](../../../../modules/execution/worker.ts)、[Runtime supervisor](../../../../runtime/server.py)、[Tool broker](../../../../modules/tools/broker.ts)、[产物存储](../../../../modules/artifacts/artifacts.ts)。
