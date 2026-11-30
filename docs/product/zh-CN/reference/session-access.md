# Session 环境与授权

这些接口读取有效环境、比较固定配置和当前连接授权、撤销单个 Session 的 Tool 绑定。它们不修改 Session 初始化配置，不签发代理凭据。路径包含 `/v1`，要求 owner 身份并检查租户归属。

## 有效环境

`GET /v1/sessions/{id}/environment` 返回 `200`、`{env:{...},scope:"agent_process",mutable:false}`，使用 `Cache-Control:no-store`。值是用户主动注入的普通变量，不包含模型或 Tool 凭证。响应应私有保存；只需变量名称时使用 `/initialization`。此接口不支持修改环境。

## 当前授权

`GET /v1/sessions/{id}/authorization` 返回 `200`、`{session_id,connections:[...]}`。这是本地授权状态检查，不会请求供应商验证凭证。

连接信息包含 `id`、`name`、`kind`、`pinned_version`、`current_version`、可空的 `secret:{id,name}`、`execution`、`raw_secret_in_sandbox`、`revocation_scope`、`revoked_at` 和 `state`。不返回 Secret 值。显式选择 guest 交付的模型或 Sandbox Tool，其 `raw_secret_in_sandbox` 为 true。

状态按优先级判断：Session 绑定撤销 → `revoked`；连接删除 → `deleted`；连接或 Secret 禁用、不可用 → `unavailable`；非 Tool 或 Sandbox Tool 版本与固定版本不同 → `changed`；否则 `ready`。显式控制面 Tool 使用当前连接并在调度前检查。Sandbox Tool 的凭证版本不能在已有 Session 中静默替换。

模型和 Sandbox Tool 的撤销范围为 `future_invocations`，显式控制面 Tool 为 `before_dispatch`。撤销不能从正在运行的 guest 中收回已交付的凭证，也不能取消已经发出的外部请求。需要立即阻断时应撤销供应商凭证或终止相应资源。

## 撤销 Tool 绑定

`DELETE /v1/sessions/{id}/connections/{connectionId}` 撤销该 Session 的绑定，随后返回当前授权。仅允许该租户 Session 已绑定的 Tool。

## 已移除的代理授权

`POST/GET /v1/sessions/{id}/access` 和 `DELETE /v1/access/{id}` 已移除。HTTP 请求使用 Tool 连接，模型直连真实上游；通过 `credential_mode` 明确选择供应商原生保护或 Sandbox 内凭证交付。详见仓库的 `docs/secret-management.md`。
