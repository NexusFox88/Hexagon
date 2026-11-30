# Hexagon 产品文档唯一收尾清单

> 2026-11-20 · 收尾执行基线。本文是剩余工作的唯一执行清单；原架构任务书保留为要求来源，旧 inventory / coverage / audit 是历史台账，不另生成竞争的待办列表。仅在每个批次结束统一更新这些台账。禁止 git commit 和发布。

## 范围与判定

依据 [原内容架构任务书](2026-11-19-documentation-content-architecture.tmp.md)的 82 项资产及第 4、6–10 节。旧台账有 26 项资产、28 组 partial；这些数字是复核入口，不是新的验收要求。未完成项包括下文逐项表和全站门禁。已 proven 的 56 项在批次三按当前正文/证据适用性抽取并全量核对映射；发现反证必须回到本文记录，不能静默通过。

**证据复用规则：** 确认记录对象、版本/源码差异、示例文件、执行结果与清理范围仍适用即可复用；文件哈希不同先看差异，不机械重跑。一个真实旅程可以覆盖多篇文章；Python 与 TypeScript 的独立执行仍须分别有证据。源码审阅/模拟/真实 HTTP/实云/视觉审阅各自只证明对应要求。

**纠正扩大化，不降低要求：** 不要求每篇文章新跑实云、不要求每 API 新跑端到端、不要求所有 OS/所有应用/所有 Provider 全矩阵；不为 B01 建生产登录平台、两套数据库与分布式调度器；O02 只需一种实际部署方式；D01 不重复 S03 安装；D03 不要求新增 Provider；D05 允许契约证据且明示真实账户未验证；I21 原要求的风险说明不自动扩大成全套实云故障注入；O08 不额外强求正式发布版，但真实版本/修订对和已验证流程不能省略。

## 0. 先收束 Agent 模板修改

已检查 B12 中英文正文、Python/TypeScript 独立程序与既有实云记录。两个程序哈希与 `2026-11-20-template-revisions-docs-cloud.json` 一致；两份私有 journal 均为 `closed_and_history_checked`，unexpected Sessions 均为 0。记录含 A/B revision 1、C revision 2、独立工作区命令、归档后两版本拒绝新建、六 Session 关闭和删除完成。当前 Python AST 与 TypeScript strict 检查通过。只清理正文多余空行，未发现需续跑的 Agent 操作；不将历史日志当活进程，也不再次创建模板或资源。旧 SDK 示例记录中“B12 partial”是早期范围结论，批次一结尾由较新实云证据明确替代，保留原始记录。

## 1. 逐项收尾表

批次一先完成标为 1 的正文与示例，批次二合并执行标为 2 的真实旅程，所有图示/双语/呈现统一进入批次三。每项的原文、已有证据链接和完成判据如下。

### E02 · 仓库 README（批次 2）

**原要求：**
- 示例与验收：不复制完整安装手册和兼容性矩阵；所有徽章可追溯真实检查；干净检出用户可沿链接走完 S04。

**已有证据：** [2026-11-20-homepage-readme-review.json](../../testing/evidence/2026-11-20-homepage-readme-review.json)。

**当前缺口：** 干净检出到 S04 的入口路径；外链资产需在呈现批次确认。

**下一步：** 与 S03 合并一个隔离工作区安装旅程；复用双 SDK 首次任务证据。

**完成判据：** 新检出按 README 可到达实际安装、首个任务与清理；徽章不作无证据承诺。

**状态：** 批次二统一复核：仍未完成，具体原因见下方批次边界。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### S03 · 安装并启动本地控制平面（批次 2）

**原要求：**
- 必写：实际支持的系统和 Node / 数据库等前提、启动命令、数据与密钥位置、Console 与健康检查、本地 SDK 发现、停止 / 重启；云 Sandbox 和模型账户是另外的前提。
- 示例与验收：从干净环境执行真实命令；启动后验证数据库、worker 与凭据入口；重启后配置可用；不要把已有依赖环境的结果标成全新安装成功。

**已有证据：** [2026-11-20-installation-content-review.json](../../testing/evidence/2026-11-20-installation-content-review.json)；[2026-11-20-docs-bilingual-worked-change-review.json](../../testing/evidence/2026-11-20-docs-bilingual-worked-change-review.json)。

**当前缺口：** 干净安装、组件就绪和重启保留未闭环；系统支持措辞需按真实实现界定。

**下一步：** 在隔离目录执行当前已有启动方式，记录前提、就绪、重启；不扩展为所有 OS 实测。

**完成判据：** 一套明确系统/版本的干净安装闭环，其他系统只按已知支持范围描述。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### B01 · 将 Agent 接入你的后端（批次 1）

**原要求：**
- 示例与验收：提供一个最小后端闭环，重启后按已保存标识继续查询而非新建任务；明确示例数据库部分与 SDK 部分；Token 不发送到浏览器；同一次提交重试不会产生第二个 Run。

**已有证据：** [2026-11-20-backend-intents-example.json](../../testing/evidence/2026-11-20-backend-intents-example.json)；[2026-11-20-backend-guide-review.json](../../testing/evidence/2026-11-20-backend-guide-review.json)；[2026-11-20-current-diagram-review.json](../../testing/evidence/2026-11-20-current-diagram-review.json)；[2026-11-20-backend-artifact-delivery-review.json](../../testing/evidence/2026-11-20-backend-artifact-delivery-review.json)；[2026-11-20-backend-cleanup-review.json](../../testing/evidence/2026-11-20-backend-cleanup-review.json)。

**当前缺口：** 14 项 SQLite 检查已覆盖持久化/重试/查询/交付/清理；仍需核对最小后端完整入口与图示。

**下一步：** 引用现有 backend-intents 示例，核对最小闭环并补入口；不新建生产登录系统或要求两套数据库实现。

**完成判据：** 按原要求可运行最小后端，重启复查同 Run、重试不重复、服务端凭据与业务归属清晰；图示批次三检查。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### B04 · 将 Run 事件显示到你的应用（批次 1）

**原要求：**
- 示例与验收：一个服务端转发和客户端状态更新示例，主动断开再恢复，证明没有新 Run、无漏事件和重复 UI 条目；不把每次流断开显示为任务失败。

**已有证据：** [2026-11-20-event-checkpoint-example.json](../../testing/evidence/2026-11-20-event-checkpoint-example.json)；[2026-11-20-event-delivery-guide-review.json](../../testing/evidence/2026-11-20-event-delivery-guide-review.json)。

**当前缺口：** 已有转发与投影 helper，需合并成可实际走查的服务端到客户端恢复示例。

**下一步：** 复用 event-delivery 与 checkpoint，补最小运行入口；批次二一次断开恢复。

**完成判据：** 同一 Run、完整事件集合、UI 无重复，断流不显示任务失败。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### B10 · 让空闲 Session 休眠并自动唤醒（批次 2）

**原要求：**
- 示例与验收：写入文件、等待真实空闲行为、提交下一轮并验证文件和对话；逐项记录进程 / 内存是否保留；只对实测组合写通过。

**已有证据：** [2026-11-20-configuration-lifecycle-editorial.json](../../testing/evidence/2026-11-20-configuration-lifecycle-editorial.json)；[2026-11-20-idle-recovery-guide-review.json](../../testing/evidence/2026-11-20-idle-recovery-guide-review.json)；[2026-11-20-sdk-lifecycle-resolution-examples-review.json](../../testing/evidence/2026-11-20-sdk-lifecycle-resolution-examples-review.json)。

**当前缺口：** 文件/对话有记录；进程和内存的状态说明需逐项可追溯。

**下一步：** 审阅现有指定组合证据，缺少的进程/内存项标未验证；仅正文承诺保留时补实测。

**完成判据：** 真实空闲后文件和对话通过；进程/内存各有明确实测或未验证结论，不外推其他组合。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I09 · 接入 Agent37（批次 2）

**原要求：**
- 示例与验收：写入受管理目录并唤醒验证；用明确反例说明 `/tmp` 不具有相同保留保证；Provider 保留路由与 Runtime 健康检查分别说明。

**已有证据：** [2026-11-20-agent37-boat-freestyle-guide-review.json](../../testing/evidence/2026-11-20-agent37-boat-freestyle-guide-review.json)。

**当前缺口：** 受管理目录与 /tmp 的配对恢复证据需查明。

**下一步：** 先查 Agent37 已有记录，确实缺少时做单次配对检查并清理。

**完成判据：** 受管理目录写入/唤醒有证据；/tmp 反例和路由/Runtime 健康边界明确。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I10 · 接入 Boat（批次 2）

**原要求：**
- 示例与验收：确认未自动继承账户 secrets；停止后再验证删除完成，不能只看 compute stopped；保存未知创建结果的对账标识。

**已有证据：** [2026-11-20-agent37-boat-freestyle-guide-review.json](../../testing/evidence/2026-11-20-agent37-boat-freestyle-guide-review.json)。

**当前缺口：** 账户环境隔离及停止与删除的已有证据需合并。

**下一步：** 复用 Boat 删除/对账记录；仅缺失的非敏感账户 marker 隔离检查补测。

**完成判据：** 默认不继承账户 secrets 有依据，停止不等于删除，未知创建标识可恢复。

**状态：** 批次二统一复核：仍未完成，具体原因见下方批次边界。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I11 · 接入 Freestyle VMs（批次 2）

**原要求：**
- 示例与验收：上传文件后 Harness 能读取，验证暂停恢复与清理；不把文件 API 成功但执行用户无权读取当完成；内存保持只对当前策略和证据描述。

**已有证据：** [2026-11-20-agent37-boat-freestyle-guide-review.json](../../testing/evidence/2026-11-20-agent37-boat-freestyle-guide-review.json)。

**当前缺口：** 执行用户读文件、暂停恢复、清理证据需串联。

**下一步：** 复用 Freestyle 真实旅程，缺口补一次权限/唤醒检查。

**完成判据：** Harness 实际读到上传文件，暂停恢复与清理可追溯；内存仅按实证描述。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I15 · 注册并运行 OCI Harness（批次 2）

**原要求：**
- 示例与验收：一套真实可拉取镜像完成注册 → 预检 → 双 SDK 运行 → 清理；未支持 Provider 在分配前失败；构建 recipe 不自动发布，也不标成通过。

**已有证据：** [2026-11-20-harness-distribution-editorial.json](../../testing/evidence/2026-11-20-harness-distribution-editorial.json)；[2026-11-20-harness-guides-review.json](../../testing/evidence/2026-11-20-harness-guides-review.json)。

**当前缺口：** 已有 OCI 双 SDK 历史记录；需核对镜像/文章与分配前拒绝是否仍适用。

**下一步：** 匹配现有固定 digest 与代码差异；复用真实旅程，补缺失预检即可。

**完成判据：** 真实可拉取镜像注册/预检/双 SDK 执行/清理和不支持组合分配前拒绝均有适用证据。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I16 · 使用自定义 source-package Harness（批次 2）

**原要求：**
- 示例与验收：最小 Python Harness 从注册到真实执行，覆盖重复版本和错误结果；标明 legacy / 兼容状态需按产品决策确认，不自行宣称弃用日期。

**已有证据：** [2026-11-20-harness-distribution-editorial.json](../../testing/evidence/2026-11-20-harness-distribution-editorial.json)；[2026-11-20-harness-guides-review.json](../../testing/evidence/2026-11-20-harness-guides-review.json)。

**当前缺口：** 已有最小 package；重复版本数据库检查与真实执行证据待合并。

**下一步：** 复用最小 Harness，与 D04 合并执行；补版本冲突检查。

**完成判据：** 最小 Python Harness 注册到真实运行，重复版本及错误结果有证据，不虚构弃用日期。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I19 · 接入应用连接器（批次 1）

**原要求：**
- 示例与验收：每个注册应用锚点必须含配置、支持操作、权限、示例、限制和证据等级；只做契约测试的应用明确标注。完整 OAuth 示例使用获准测试账户；不推断整个第三方 API 都可调用。

**已有证据：** [2026-11-20-application-directory-review.json](../../testing/evidence/2026-11-20-application-directory-review.json)。

**当前缺口：** 37 个应用条目已有 schema 示例；需核对完整 OAuth 例子与证据分级。

**下一步：** 保留每应用配置/操作/权限/示例/限制，寻找并复用一个获准账户 OAuth 例子。

**完成判据：** 每条目完整且等级准确；一个完整 OAuth 示例符合原要求，不要求所有应用实测。

**状态：** 批次二统一复核：仍未完成，具体原因见下方批次边界。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I20 · 连接受保护的 HTTP API（批次 2）

**原要求：**
- 示例与验收：一个只读操作与一个可对账写操作；证明原始凭据不进入 Sandbox，批准前无写入，丢失响应不自动二次写入。

**已有证据：** [2026-11-20-http-mcp-editorial.json](../../testing/evidence/2026-11-20-http-mcp-editorial.json)；[2026-11-20-http-mcp-guide-review.json](../../testing/evidence/2026-11-20-http-mcp-guide-review.json)。

**当前缺口：** 已有 read/write 与审批历史证据，需按当前契约校验适用性。

**下一步：** 与 D05 和主旅程合并，复用可控服务及原记录，仅补缺失分支。

**完成判据：** 只读/可对账写入、凭据边界、批准前零写、丢失响应不二写均可证明。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### I21 · 连接 Remote MCP 服务（批次 1）

**原要求：**
- 示例与验收：可控的真实 MCP 服务从发现到调用；权限缺失、连接失效和重复写风险各有说明；注明协议版本与传输验证范围。

**已有证据：** [2026-11-20-http-mcp-editorial.json](../../testing/evidence/2026-11-20-http-mcp-editorial.json)；[2026-11-20-http-mcp-guide-review.json](../../testing/evidence/2026-11-20-http-mcp-guide-review.json)。

**当前缺口：** 发现/调用有真实记录；版本与传输范围及失败说明需最后核对。

**下一步：** 从现有记录确认协议/传输，补权限缺失/连接失效/重复写风险说明。

**完成判据：** 可控真实 MCP 发现到调用有证据，三类风险写清；原文未要求全部风险再做实云故障注入。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### O02 · 自托管控制平面（批次 2）

**原要求：**
- 示例与验收：选择一种真实存在的部署方式完成安装、云端任务、重启与清理；没有已验证 Docker / Kubernetes 发布物时不能虚构一键部署；高可用与多副本只写已有支持证据。

**已有证据：** [2026-11-20-deployment-guides-review.json](../../testing/evidence/2026-11-20-deployment-guides-review.json)。

**当前缺口：** 旧台账额外要求 hosted 拓扑；原要求是一种真实存在的部署方式。

**下一步：** 将已编译本地自托管部署和隔离安装/重启/实云证据拼成一条路径。

**完成判据：** 一套真实部署方式安装、实云任务、重启、清理闭环，不额外要求远程服务器或 K8s。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### O03 · 配置网络入口、代理与受保护凭据通道（批次 2）

**原要求：**
- 示例与验收：请求流向图加故障定位表；从真实云 Sandbox 验证通道可用；只把设计要求暴露的入口开放，不能让管理 API 随凭据 tunnel 无意公开。

**已有证据：** [2026-11-20-deployment-guides-review.json](../../testing/evidence/2026-11-20-deployment-guides-review.json)。

**当前缺口：** 真实云凭据通道已有记录；图示可读性及端口边界需收口。

**下一步：** 复用指定部署拓扑的实云通道；批次三看流向图。

**完成判据：** 云 Sandbox 通道可用、管理入口不被 tunnel 意外公开、图示与排障表一致。

**状态：** 批次二统一复核：仍未完成，具体原因见下方批次边界。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### O04 · 管理身份、权限与应用 Token（批次 2）

**原要求：**
- 示例与验收：应用 Token 完成允许的执行操作，管理操作被拒绝；撤销后访问失败；跨租户标识不能访问或绑定；不编造团队角色和登录提供商能力。

**已有证据：** [2026-11-20-identity-credentials-guide-review.json](../../testing/evidence/2026-11-20-identity-credentials-guide-review.json)。

**当前缺口：** 新凭据/提交 HTTP 记录尚未映射到旧权限台账。

**下一步：** 复用真实数据库 Token 创建/撤销/租户隔离和提交检查，核对绑定拒绝缺口。

**完成判据：** 应用允许执行、管理拒绝、撤销失效、跨租户查询/绑定拒绝均有对应证据。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### O05 · 管理和轮换受保护凭据（批次 2）

**原要求：**
- 示例与验收：轮换测试连接并验证新任务；旧 Session 的固定配置与新授权的关系按真实契约说明；加密主密钥轮换若无工具则明确缺口，不能给未经支持的手工替换步骤。

**已有证据：** [2026-11-20-identity-credentials-guide-review.json](../../testing/evidence/2026-11-20-identity-credentials-guide-review.json)。

**当前缺口：** 凭据版本/连接变更已有检查，轮换后真实任务待确认。

**下一步：** 与主旅程合并一项专用连接轮换，不改变用户共享连接。

**完成判据：** 轮换测试连接后新任务通过；旧 Session 固定配置及授权说明准确，主密钥无工具则明示缺口。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### O06 · 观察运行并诊断故障（批次 2）

**原要求：**
- 示例与验收：从一个失败 Run 定位执行阶段，再关联云操作；脱敏日志不包含任意上游响应体；不把不存在的 Prometheus / OpenTelemetry 接口当标准能力。

**已有证据：** [2026-11-20-observability-reconciliation-review.json](../../testing/evidence/2026-11-20-observability-reconciliation-review.json)。

**当前缺口：** 已有失败与资源操作记录；缺少一条完整的正文关联案例。

**下一步：** 选择已有失败 Run，按阶段/资源操作串成脱敏案例；不为了文档再造同类故障。

**完成判据：** 失败 Run 到执行阶段到云操作能追溯，脱敏检查有据，不编造监控端点。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### O08 · 升级版本与迁移数据（批次 2）

**原要求：**
- 示例与验收：使用真实版本对做升级演练，核对连接、已完成结果和新任务；无法安全回退时给恢复备份路径；没有版本化发布记录前只发布已验证流程。

**已有证据：** [2026-11-20-upgrade-backup-guide-review.json](../../testing/evidence/2026-11-20-upgrade-backup-guide-review.json)。

**当前缺口：** 真实版本对/修订对适用性待查；旧台账额外要求正式已发布版本对。

**下一步：** 检查现有实际升级/恢复记录，采用可追溯真实 revision 对；无发布体系则按原文限制只写已验证流程。

**完成判据：** 连接、历史结果、新任务核对及备份恢复有依据，不虚构发布物，不承诺无依据回滚。

**状态：** 批次二统一复核：仍未完成，具体原因见下方批次边界。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### R01 · HTTP API 参考（批次 1）

**原要求：**
- 必写：基础 URL、鉴权、版本、通用错误、分页和幂等；按实际路由盘点连接 / 能力、预检、Harness、Agent 模板、Session、文件、Run、事件、Tools / 授权 / 审批、产物、预览、凭据 / Token、资源操作与部署配置。不存在的资源 API 不补写。
- 示例与验收：每个 operation 有方法 / 路径、权限、输入输出 schema、默认值、错误、状态影响、幂等 / 副作用语义、curl；规范覆盖与实际路由清单比对，不仅验证 OpenAPI 语法。内部端点与公共端点分开。

**已有证据：** [2026-11-20-runs-http-reference-review.json](../../testing/evidence/2026-11-20-runs-http-reference-review.json)；[2026-11-20-session-http-followup-review.json](../../testing/evidence/2026-11-20-session-http-followup-review.json)；[2026-11-20-run-replay-reference-review.json](../../testing/evidence/2026-11-20-run-replay-reference-review.json)；[2026-11-20-sdk-connection-examples-review.json](../../testing/evidence/2026-11-20-sdk-connection-examples-review.json)；[2026-11-20-sdk-access-examples-review.json](../../testing/evidence/2026-11-20-sdk-access-examples-review.json)；[2026-11-20-sdk-operations-examples-review.json](../../testing/evidence/2026-11-20-sdk-operations-examples-review.json)；[2026-11-20-sdk-lifecycle-resolution-examples-review.json](../../testing/evidence/2026-11-20-sdk-lifecycle-resolution-examples-review.json)；[2026-11-20-credential-http-contract-review.json](../../testing/evidence/2026-11-20-credential-http-contract-review.json)；[2026-11-20-monitoring-http-contract-review.json](../../testing/evidence/2026-11-20-monitoring-http-contract-review.json)；[2026-11-20-resource-review-http-contract-review.json](../../testing/evidence/2026-11-20-resource-review-http-contract-review.json)；[2026-11-20-run-observation-http-contract-review.json](../../testing/evidence/2026-11-20-run-observation-http-contract-review.json)；[2026-11-20-artifact-http-contract-review.json](../../testing/evidence/2026-11-20-artifact-http-contract-review.json)；[2026-11-20-preview-management-http-review.json](../../testing/evidence/2026-11-20-preview-management-http-review.json)。

**当前缺口：** 79 路由已映射；缺逐操作正文/示例完整性最终对照，提交检查未并入正文。

**下一步：** 一次性核对全部路由的字段/权限/状态/错误/副作用/curl；复用已有 HTTP 记录。

**完成判据：** 每 operation 的原要求字段齐全、与当前源码相符；不要求每 operation 新做云旅程。

**状态：** 批次一已收束。本项原要求缺口关闭，仍受全站门禁约束。 详见[批次记录](../../testing/evidence/2026-11-20-docs-closeout-batch1.json)。

### R02 · Python SDK 参考（批次 1）

**原要求：**
- 示例与验收：每个公共方法有参数、返回类型、异常、最小上下文示例；示例可执行，接口名从 Python 源码取，不能照译 TypeScript 命名；完整旅程独立验收。

**已有证据：** [2026-11-20-sdk-pagination-reference-review.json](../../testing/evidence/2026-11-20-sdk-pagination-reference-review.json)；[2026-11-20-sdk-credential-examples-review.json](../../testing/evidence/2026-11-20-sdk-credential-examples-review.json)；[2026-11-20-sdk-connection-examples-review.json](../../testing/evidence/2026-11-20-sdk-connection-examples-review.json)；[2026-11-20-sdk-oauth-examples-review.json](../../testing/evidence/2026-11-20-sdk-oauth-examples-review.json)；[2026-11-20-sdk-agent-examples-review.json](../../testing/evidence/2026-11-20-sdk-agent-examples-review.json)；[2026-11-20-sdk-access-examples-review.json](../../testing/evidence/2026-11-20-sdk-access-examples-review.json)；[2026-11-20-sdk-operations-examples-review.json](../../testing/evidence/2026-11-20-sdk-operations-examples-review.json)；[2026-11-20-sdk-lifecycle-resolution-examples-review.json](../../testing/evidence/2026-11-20-sdk-lifecycle-resolution-examples-review.json)；[2026-11-20-sdk-example-callsite-inventory.json](../../testing/evidence/2026-11-20-sdk-example-callsite-inventory.json)；[2026-11-20-sdk-method-navigation-review.json](../../testing/evidence/2026-11-20-sdk-method-navigation-review.json)；[2026-11-20-doc-example-setup-syntax-review.json](../../testing/evidence/2026-11-20-doc-example-setup-syntax-review.json)；[2026-11-20-product-doc-code-syntax.json](../../testing/evidence/2026-11-20-product-doc-code-syntax.json)。

**当前缺口：** 已有全部方法导航和示例 callsite；旧 reason 仍称缺全量示例。

**下一步：** 按真实 Python 导出逐方法查参数/返回/异常/最小上下文；引用独立示例，补真正缺口。

**完成判据：** 每公共方法有完整契约与可执行上下文；Python 完整云旅程引用适用既有记录。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### R03 · TypeScript SDK 参考（批次 1）

**原要求：**
- 示例与验收：每个方法具备参数、返回、错误和上下文示例；类型检查和运行检查分开；不默认支持所有浏览器或 edge runtime；完整旅程独立验收。

**已有证据：** [2026-11-20-sdk-pagination-reference-review.json](../../testing/evidence/2026-11-20-sdk-pagination-reference-review.json)；[2026-11-20-sdk-credential-examples-review.json](../../testing/evidence/2026-11-20-sdk-credential-examples-review.json)；[2026-11-20-sdk-connection-examples-review.json](../../testing/evidence/2026-11-20-sdk-connection-examples-review.json)；[2026-11-20-sdk-oauth-examples-review.json](../../testing/evidence/2026-11-20-sdk-oauth-examples-review.json)；[2026-11-20-sdk-agent-examples-review.json](../../testing/evidence/2026-11-20-sdk-agent-examples-review.json)；[2026-11-20-sdk-access-examples-review.json](../../testing/evidence/2026-11-20-sdk-access-examples-review.json)；[2026-11-20-sdk-operations-examples-review.json](../../testing/evidence/2026-11-20-sdk-operations-examples-review.json)；[2026-11-20-sdk-lifecycle-resolution-examples-review.json](../../testing/evidence/2026-11-20-sdk-lifecycle-resolution-examples-review.json)；[2026-11-20-sdk-example-callsite-inventory.json](../../testing/evidence/2026-11-20-sdk-example-callsite-inventory.json)；[2026-11-20-sdk-method-navigation-review.json](../../testing/evidence/2026-11-20-sdk-method-navigation-review.json)。

**当前缺口：** 已有全部方法导航及部分类型检查；需完整映射复核。

**下一步：** 按 TypeScript 导出逐方法核对，保留类型与运行证据分离，引用独立示例。

**完成判据：** 参数/返回/错误/上下文完整；运行环境边界准确；独立 TS 完整旅程有证据。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### D01 · 搭建开发环境并提交第一个改动（批次 1）

**原要求：**
- 示例与验收：一个不需要云凭据的小改动走完整检查；创建云资源的步骤独立标明，不能让常规开发测试隐式消耗账户。

**已有证据：** [2026-11-20-contributor-entry-review.json](../../testing/evidence/2026-11-20-contributor-entry-review.json)。

**当前缺口：** 旧台账将 S03 干净安装要求重复加到贡献小改动。

**下一步：** 核对已有无云文档改动和对应完整检查，链接 S03 环境前提。

**完成判据：** 一个无需云凭据的小改动完成相关检查；不要求再做第二套干净安装。

**状态：** 批次一已收束。本项原要求缺口关闭，仍受全站门禁约束。 详见[批次记录](../../testing/evidence/2026-11-20-docs-closeout-batch1.json)。

### D03 · 添加一个 Sandbox 连接器（批次 1）

**原要求：**
- 示例与验收：最小实现骨架链接现有参考连接器；无资源 / 多资源 / 响应丢失测试；双 SDK 真实完整旅程和清理后才提升验证状态；不静默弱化不支持策略。

**已有证据：** [2026-11-20-sandbox-contributor-editorial.json](../../testing/evidence/2026-11-20-sandbox-contributor-editorial.json)；[2026-11-20-extension-guides-review.json](../../testing/evidence/2026-11-20-extension-guides-review.json)。

**当前缺口：** 旧台账额外要求实现并实云验证一个全新连接器。

**下一步：** 核对现有参考连接器骨架和无资源/多资源/丢响应测试，写明提升证据等级的双 SDK 条件。

**完成判据：** 贡献者可依骨架与测试实施；未验证不得提升状态，不以本次新增 Provider 作为文档完成条件。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### D04 · 添加一个 Harness 适配器（批次 2）

**原要求：**
- 示例与验收：最小 Harness 完成两轮、Tool 调用、产物、取消和异常结果；提供模型协议验证要求；OCI 与 source package 的实现契约分别引用。

**已有证据：** [2026-11-20-harness-contributor-editorial.json](../../testing/evidence/2026-11-20-harness-contributor-editorial.json)；[2026-11-20-extension-guides-review.json](../../testing/evidence/2026-11-20-extension-guides-review.json)。

**当前缺口：** 最小 Harness 全功能演练待合并。

**下一步：** 与 I16 共用同一最小 Harness，执行两轮/Tool/产物/取消/异常结果，模型协议及分发契约引用已有页。

**完成判据：** 所有原要求行为有适用证据，不为教程和贡献指南分别运行同一套任务。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

### D05 · 添加 Tool 或应用连接器（批次 1）

**原要求：**
- 示例与验收：一个只读和一个写操作，拒绝时零调用、重复决定不重复写、外部响应丢失可调查；契约测试通过仍注明真实账户未验证。

**已有证据：** [2026-11-20-tool-contributor-editorial.json](../../testing/evidence/2026-11-20-tool-contributor-editorial.json)；[2026-11-20-extension-guides-review.json](../../testing/evidence/2026-11-20-extension-guides-review.json)。

**当前缺口：** read/write 故障 fixture 证据需核对；旧台账多加真实账户验收。

**下一步：** 复用 broker 测试和 I20 服务，核对拒绝零调用/重复决定/响应丢失调查。

**完成判据：** 只读和写入示例及三个分支有证据；契约测试可明确真实账户未验证，不强求外部账户。

**状态：** 批次二统一复核：本项原要求缺口已有对应证据，仍受全站门禁约束。 [合并证据与范围](../../testing/evidence/2026-11-20-docs-closeout-batch2.json)。

## 2. 全站收尾门禁（同样属于未完成清单）

| 编号 | 原要求与当前缺口 | 已有证据 | 下一步与完成判据 |
| --- | --- | --- | --- |
| G01 内容结构与逐篇完整性 | 第 4 节要求目标、范围、前提、正文、结果、失败与下一步；82 资产有稿不等于满足 | inventory、coverage、结构检查 | 批次一全量核对 82 任务与规范页归属；每个必填项有正文落点，不用机械 frontmatter 代替内容 |
| G02 示例与规范一致 | 可运行上下文、两种 SDK、真实字段/错误；语法通过不等于运行 | SDK map、callsite、类型/语法记录、独立 examples | 批次一输出逐操作/逐方法映射，缺口补到规范页或引用已有示例；批次二复用双 SDK 旅程 |
| G03 事实来源与迁移 | 第 6–7 节单一事实来源、旧文档迁移、示例组织 | 现有 product 目录、README、贡献指南和任务书迁移表 | 批次一核对入口/规范/维护材料引用；不删除历史证据；历史计划不冒充最新能力 |
| G04 合并真实旅程 | 第 8–10 节真实成功、恢复、清理与证据范围 | first-session/project/artifact-retention/template-revisions cloud 记录及 11-15/16/18 旅程 | 批次二按下述共享旅程覆盖；只有确实未覆盖的动作补测；保留私有 ID 与清理结果 |
| G05 双语与术语 | 中英文等价覆盖、版本范围、稳定导航 | 96 对正文、双语链接结构和代码对照记录 | 批次三逐页对照关键信息/代码/限制/下一步，禁止一边承诺另一边否认 |
| G06 页面与图示呈现 | 阅读路径、图示、截图可读，内容导航可用 | 已有 42 图渲染及 C02/C03/C04 范围内视觉记录 | 只补未审阅/已改变的图和页面；桌面与窄屏检查，长表/代码/图可读；最终站点未实现则明确审阅载体，不新增站点发布任务 |
| G07 链接、命令与交付声明 | 第 9–10 节链接有效、示例来源、状态准确 | links/structure/code-syntax 记录 | 批次三运行一次最终适用检查；汇总未支持/未验证能力；最终声明必须匹配证据，不以不存在的全矩阵作为完成门槛 |

## 3. 三批连续执行顺序与共享验证

1. **API / SDK 正文与示例：** 先合并本轮已执行但中断未入文的 Run submission 27 项 HTTP 记录；完整对照 R01 79 路由及 R02/R03 方法；复用 Agent/后端/事件/产物独立示例；收口 I19/I21、D01/D03/D05；核对 G01–G03。批次结束统一写一次 inventory、coverage、audit，逐项标明关闭或转入第二批的具体缺口。
2. **合并真实旅程验证：** J1 隔离安装/重启/云任务共用 E02/S03/O02/O03；J2 主双 SDK 应用旅程共用 B01/B04/O04/O05/O06/I20，已有 first/project 记录优先；J3 生命周期只补 B10/I09/I10/I11 供应商特有缺口；J4 Harness 共用 I15/I16/D04；J5 升级/恢复共用 O08 与既有 O09。I19 仅在确实无获准 OAuth 例子时需要账户流程。每个 J 先做证据适用性判断，后决定最小补测集合，不再按文章重新运行。批次结束统一更新台账。
3. **全站中英文与呈现审阅：** G05–G07，以及所有文章图示和任务路径；复用已审阅图，补未覆盖视图。完成最终逐要求审计与交付说明；不发布、不 commit。批次结束统一更新台账，只有原要求全部有适用证明才关闭目标。

## 4. 真正需要用户提供的条件

目前没有已证实必须新增的用户输入，不请求重复授权，也不要求重新提供已有凭据。先使用当前工作区、已有获准连接、私有 journal 和历史证据；不得打印秘密。

只有以下条件经批次二检查确实缺失时才提出具体请求：①一个原要求必须演示的 OAuth 测试账户需要用户交互同意；②某供应商特有未覆盖行为无法由现有账户权限验证，需相应账户能力；③需要外部账户恢复/费用操作且超出现有授权。请求时给出具体任务 ID、缺失证据及最小操作，不笼统要求所有账户。

没有正式发布版本、远程自托管机器、全 OS 测试平台、完整 SaaS 账户集合本身不构成新增前提；应遵循任务书的范围与降级说明。必要条件若缺失，只阻塞对应项，继续其余批次。

## 5. 批次记录

- 初始整理：26 项旧 partial 资产 + G01–G07 全站门禁全部纳入本文；28 个原要求组原文保留。Agent 模板现有修改已复核收束。尚未更新旧台账的完成计数。
- 批次一：进行中。已将中断前实际完成的 Run submission 27 项记录合并到中英文规范页，复核源码哈希一致，未重新运行。Agent 模板收束后无需重复实云。API/SDK 全量语义对照仍在继续；尚未刷新旧台账。
- 批次二：待批次一形成共享验证缺口集合。
- 批次三：待前两批事实与示例稳定后进行。

### 批次一当前检查点（不是批次完成结论）

- Python/TypeScript 方法索引已按当前源码重新生成，各 76 个公开方法/构造入口，导航映射无缺失或过期方法；这仅证明索引一致，不代替逐方法语义审阅。
- 本地结构检查通过：82 资产、193 篇产品 Markdown；链接检查通过：195 个页面（含根 README）、4,046 个本地目标、213 个锚点。
- 代码围栏语法检查通过：Python 114 块、TypeScript 114 块；不将语法检查标为类型/运行通过。
- 临时结果保存在 `.local/docs-content-checks/closeout-{structure,links,code-syntax}.json`，不在批次中途改写历史全局台账。
- 下一执行点：按 SDK 方法导航与 HTTP 规范页完成字段/返回/错误/上下文语义对照，再收束本批 I19/I21/D01/D03/D05 和 B01/B04 的正文入口。无需再次整理清单或重启 Agent 模板旅程。

- 批次一语义对照推进：完成 catalog / OCI / source-package 三个接口及 OAuth 六个管理接口的输入、返回、权限、错误和副作用源码对照。补齐双语镜像引用格式与主要 registry/protocol 错误；OAuth 无需新增重复代码。局部记录：`.local/docs-content-checks/closeout-catalog-oauth-review.json`。R01 仍需其余接口族最终对照，不提前关闭。

- D05 正文已改为明确复用既有 registry / application broker / 双 SDK authorization-denial / cancellation 测试，并逐项对应读写、批准前零调用、重复派发和未知结果。无需为了共享 broker 再实现报告服务。仅审阅现有断言，不将数据库跳过测试误计为通过；批次二共享证据核对时检查已有执行记录。

- 批次一对照继续：连接管理 10 个、Session 配置/访问 6 个、审批/Tool 对账 5 个路由已按源码审阅输入/投影/权限/错误/副作用和现有示例。补正访问授权签发与使用检查的区别，列明 Run 允许状态及 managed Secret 检查时机。局部记录 `.local/docs-content-checks/closeout-connections-access-approvals-review.json`；未签发凭据、未读取环境明文、未运行外部写入。下一 API 对照范围为 Agent/Session 定义与生命周期、部署；其余族复用已匹配的 HTTP 记录并做统一合并，随后完成 SDK 语义映射。

- R01 对照已合并：Agent 7、Session 9、部署 4 个接口完成源码/正文核对；补齐生命周期错误与 Runtime restoring 边界。七份已执行 HTTP 记录的源码哈希全部匹配，未重跑。79 个管理路由统一映射至 `.local/docs-content-checks/closeout-http-contract-matrix.json`，逐项区分源码审阅与实际 HTTP 检查，不外推为实云。批次一下一重点转到 R02/R03 全方法返回/异常/上下文及剩余指南入口，待整个批次结束统一刷新台账。

- SDK 收口检查点：76 对公共方法/构造入口已核对源码签名、规范契约链接和中英文精确示例章节调用点。记录 `.local/docs-content-checks/closeout-sdk-method-review.json` 明确区分调用点存在与运行验证。双语 TypeScript 页补齐 preflightAgent bindings 宽类型、Run / RunEvent 响应字段缺漏和 any 的边界，不新增重复示例。完整独立程序及其现有执行证据继续按共享旅程复核；批次台账尚未更新。

### 批次一完成边界

已统一更新 inventory、coverage、audit；原要求组现为 {'proven': 221, 'partial': 25}。79 路由与 76 对方法的正文/契约/示例映射已完成；事件示例已补可运行 SSE 服务与浏览器入口，真实本机 HTTP 检查通过，明确模拟事件范围。结构、4,064 个本地目标/213 锚点及双语各 114 个代码围栏语法检查通过。所有页面仍为 draft，未宣称全站交付。

**下一批执行顺序：** 先做 J1–J5 历史证据适用性映射，合并 R02/R03/B01/B04/I19/I21/D03/D05 的执行缺口；只对确实缺失的行为补测。B04 需要浏览器断开恢复观察，I19 需要一个获准 OAuth 完整例子；两者不能用模拟传输或目录存在代替。当前尚未确认需要用户补充账户条件。

### 批次二收束边界

原要求组现为 241 proven / 5 partial；已统一更新 inventory、coverage、audit。proven 仅对应该要求组，82 篇资产仍为 draft，不能据此声称全站完成。

- E02：最终 README 阅读路径／资产与新主仓库 clone 入口在第三批复核。
- O03：实际凭据路径已有云证据，请求流向图可读性进入 G06。
- I10：Boat 账户 marker 不继承仍缺实际观察；不得以 noEnv 源码代替。
- I19：真实 OAuth 例子等待已提出的测试应用／账户选择；当前部署 OAuth client 与连接均为零。
- O08：流程实例及留存构建有证据，但云任务早于最终包，精确执行版本对尚未绑定，继续保持未完成。

第三批现在执行 G05–G07；I10/I19/O08 的缺口仍保留在本清单，不因开始呈现审阅而消失。主仓库统一为 https://github.com/NexusFox88/Hexagon；不 commit、不发布。


### 批次三当前检查点（语言修复后，尚未关闭批次）

- 已核对 192 篇中英文正文的当前哈希与各自语义审阅记录；首页语言入口、Feishu 名称与 HTTP 权限表的五篇变更单独关联语言修复记录，没有直接沿用旧哈希。记录：`.local/docs-content-checks/closeout-semantic-current-hashes.json`、`closeout-language-fix.json`。
- 42 个当前 Mermaid 源码均已匹配对应的既有视觉审阅范围；图示映射记录为 `.local/docs-content-checks/closeout-diagram-visual-map.json`。复用的是具体图示证据，不据此推断最终站点或每篇完整页面均已视觉通过。
- 语言修复后实际重跑：82 资产结构检查通过；195 页面中 4,112 个本地目标、213 个锚点检查通过；Python 114 / TypeScript 114 个代码围栏语法检查通过。这些检查不证明外链可用、运行成功或真实云验收。
- E02 的规范主仓库干净 clone 已完成，入口和六个安装/SDK 源码文件与既有安装记录匹配；当前未提交文档不在远端。记录：`.local/docs-content-checks/closeout-remote-clone.json`。README 已有局部桌面/窄屏审阅，剩余呈现检查仍按 G06 收束。
- 下一执行点：完成 README 剩余截图/长内容呈现检查，核对 G05–G07 后统一更新批次台账；I10 的实际环境隔离、I19 的获准账户 OAuth、O08 的精确执行版本对仍保持未完成。不得将语言修复或图示映射视为这些实证缺口的替代。

- README 呈现补查：展开两处详情，检查 Harness 图片与说明及 Session 原图；中英文完整窄屏视图未出现页面横向溢出。发现内嵌图片缩小后文字难读，已为三张英文 README 截图增加原图链接和说明，并实际点击 Playground 原图验证。更新后 4,115 个本地目标 / 213 锚点检查通过。记录 `.local/docs-content-checks/closeout-readme-expanded-review.json` 保留临时载体表格断词、截图取景偏差与横向内容检查的限制，未将其扩展为最终站点通过；浏览器与预览服务已清理。


### 批次三统一检查点

已统一更新 inventory、coverage、audit，并保存 `testing/evidence/2026-11-20-docs-closeout-batch3.json`。E02 的主仓库 clone / 入口 / README 图片与 O03 的流向图缺口关闭；原要求组为 **243 proven / 3 partial**。三项未完成保持 I10 / I19 / O08，具体完成判据沿用上表。192 页语义审阅与 42 图映射仅按各记录范围成立；本地载体审阅不等于最终站点认证，外链与全局完成声明仍须最终适用性审计。82 资产仍为 draft，无 commit 或发布。

后续从三个真实缺口与全局最终审计继续，不再重复已完成的逐页语义核对或按文章重跑实云。原表中的批次二状态是历史检查点，以本节及 batch3 记录为准。


### I10 实证补齐边界

Boat 实测完成：默认账户环境 passSecrets=true、safeForThirdParties=false，非敏感唯一标记写入后经回读确认；当前连接器创建与 stop/resume 后 shell 均未继承标记。原目标删除回执 completed、资源不存在、原创建 operation 查询零匹配；标记移除，原环境内容哈希恢复。账户版本历史保留。中英文正文同步引用 `testing/evidence/2026-11-20-docs-boat-marker-isolation.json`，私有 journal 留存原 ID。未读取或输出真实 secret 值，未运行模型或重复双 SDK 主旅程。

I10 关闭后原要求组为 **244 proven / 2 partial**；剩余 I19 获准账户 OAuth、O08 精确运行升级版本对，以及全局最终适用性审计。inventory、coverage、audit 在此补测结束统一更新，资产仍为 draft，不 commit、不发布。


### O08 精确升级构建对补测结束

实际运行 `beta-delivery`（6f3262ed…）→ `docs-upgrade-20261120`（6977b069…）：两目录完整内容指纹匹配清单，健康 PID / PID 文件 / OS 进程入口 / cwd 绑定到各自构建。隔离恢复后核对 2 Session、4 completed Run、2 产物、3 连接；源停止并生成配套备份；目标启动后历史一致，一个新的 Modal / OpenClaw Python 任务完成、产物校验与关闭后保留通过，删除操作 completed。目标服务停止、隔离数据库删除，备份与私有 journal 留存。未重新启动用户工作区。正式记录 `testing/evidence/2026-11-20-docs-upgrade-pair.json`，双语 O08 同步说明范围；不是正式发布或全版本矩阵。

补测结束统一更新 inventory / coverage / audit：**245 proven / 1 partial**。剩余原要求为 I19 获准账户 OAuth 示例；全局最终适用性审计尚未关闭。资产仍为 draft，无 commit 或发布。


### 全局适用性审计：版本范围修正

原任务书 4.1 要求每页开头标明适用版本。最终审计发现部分正文虽有能力边界，缺少开头版本范围；已在中英文更新记录页集中说明 2026-11-20 开发快照、基础 Git revision 与未提交改动的区别，并给其余 190 页添加短版本链接。`testing/evidence/2026-11-20-docs-source-snapshot.json` 保存 193 个产品源码/依赖文件哈希，范围以文件列表为准，不声明发布或全部实云通过。两份更新记录保留 SDK 0.1.0 不足以定位快照的说明。

共享文字变更已与 192 页既有语义审阅明确关联，图示与示例代码未变；结构、4,313 本地目标 / 405 锚点、双语 Python / TypeScript 各 114 围栏语法检查通过。记录：`testing/evidence/2026-11-20-docs-version-scope-review.json`。全局审计尚未结束，不将该检查点更新为整体完成。I19 的测试应用/账户及现有 OAuth client 条件已再次以明确问题提出，等待用户输入；其他审计继续。


### 最终仓库内容审计检查点

已保存 `testing/evidence/2026-11-20-docs-global-closeout-audit.json`。G01–G03、G05–G07 在明确的仓库内容／本地审阅载体范围内已审阅；G04 只剩 I19 的真实获准账户 OAuth 示例。当前 **81 reviewed / 1 draft（I19）**，原要求组 **245 proven / 1 partial**，整体未完成。不得将 reviewed 解读为已发布。

本轮补齐旧路径映射 `docs/product/migration.json`（24 行、30 个旧路径），SDK README、手动验收 README / QUICKSTART 增加规范教程入口，全部新入口目标存在。公开仓库、官网和三个静态徽章只读请求均 HTTP 200；没有将可访问误当作最终站点呈现验收。任务书旧哈希不匹配已单独审计：246 条原要求原文全部保留，新增 3.6 / 4.6 的全局编辑要求已纳入审阅；不以盲目刷新哈希掩盖变更。192 页语义记录与 193 个源码快照文件均匹配当前内容。

**唯一待提供条件：** 已通过异步问题请求 I19 的获准测试应用／账户，以及是否已有 OAuth client。需要用户完成真实授权同意；不得用连接器机制说明或模拟 OAuth 代替。收到后执行最小只读调用、撤销与清理，更新 I19 及最终状态。其余已完成项不重跑、不另开待办清单。
