# 凭据与执行信任边界

Sandbox 供应商管理凭据始终留在控制平面。这不等于模型和 Tool 的凭据始终对 Agent 不可见。

## 凭据位置

| 凭据 | 执行边界 |
| --- | --- |
| 应用 API Token | 鉴权控制平面请求，与 Agent 身份提示词无关 |
| Sandbox 账户密钥 | 由控制平面 connector 使用，不进入 guest 环境 |
| 模型密钥：`provider_native` | 由已实现的原厂出站策略注入；不支持的供应商在执行前拒绝 |
| 模型密钥：`sandbox` | 显式交付到 guest，Harness 及其子进程可读、可复制 |
| Sandbox 内 Tool 凭据 | 显式 guest 交付；OAuth 只交付 access token，不交付 refresh token |
| 控制平面 Tool 凭据 | 保留在 broker；每次派发依赖控制平面在线 |
| OCI registry 凭据 | 可能交给受支持的供应商镜像构建器，不属于 Harness 普通环境变量 |
| Runtime Token | 保护经供应商通道访问 Runtime 的请求，不是模型或管理凭据 |
| 预览票据 | 授予预览访问权限，不应公开票据 URL |

Managed Secret 是加密存储与元数据管理。它不会让已交付到 Sandbox 的值对任务代码不可见。连接验证和单次云任务通过，也不等于完整的隔离审计。

## 普通执行

```mermaid
flowchart LR
  C[控制平面] -->|供应商操作及私有 Runtime 访问| S[Sandbox Runtime 与 Harness]
  S -->|直连模型| M[模型服务]
  S -->|本地 Tool 适配器| T[Tool 服务]
```

没有 Hexagon 凭据代理、反向隧道或公共凭据监听器。只有原厂能力确实实现了隔离，才可以承诺原始密钥不进入 guest。模型原生注入不代表 Tool 原生注入；后者尚未接入。

Sandbox 内 Tool 的操作选择约束托管适配器，不约束已经拿到凭据的任意任务代码。应使用上游账户权限限制凭据。当地执行不支持逐次人工审批，会在执行前拒绝，不会默默跳过审批。

控制平面 Tool 是访问私有服务、人工审批等场景的显式例外。worker 主动拉取邮箱并通过供应商通道交回结果，Sandbox 不反向连接控制平面。这条路径不承诺控制平面离线后的自主执行。

## 撤销与轮换

| 操作 | 效果 | 限制 |
| --- | --- | --- |
| 撤销应用 Token | 后续鉴权失败 | 不自动取消已接受的 Run 或云资源 |
| 禁用或改变连接、Managed Secret | 阻止后续交付，要求重新验证并检查版本 | 无法使 guest 已复制的密钥失效 |
| 撤销 Sandbox Tool 绑定 | 后续 invocation 不再交付该绑定 | 当前 invocation 保留已交付权限 |
| 撤销控制平面 Tool 绑定 | 后续 broker 派发被拒绝 | 已发送的外部写入仍可能完成 |
| 在上游撤销或轮换凭据 | 由上游执行 | 没有上游证据不能声称立即生效 |
| 取消 Run 或关闭 Session | 请求终止执行或清理云资源 | 响应丢失需要对账；接受请求不是终止证明 |

原厂策略可能保留到被替换或资源删除。不承诺离线即时撤销或逐请求模型审计。已退役的 Session access-grant API 不能作为替代路径。

## 授权与不可信内容

资源查询和绑定均要求租户所有权检查。业务用户权限仍由应用后端负责。Agent 身份及系统指令是行为上下文，不是权限授予。Tool 返回、文档和网页是不可信内容，不能替用户批准操作或扩张上游权限。

Runtime 调用记录来自 guest，不是不可篡改的安全审计。结果可能包含敏感业务数据；日志不能包含凭据值。外部写入结果不明时必须先对账，不能盲目重放。

参阅[凭据交付](../../../secret-management.md)、[Sandbox 执行](../../../sandbox-execution.md)、[轮换](../operate/credentials.md)和[对账](../operate/reconciliation.md)。
