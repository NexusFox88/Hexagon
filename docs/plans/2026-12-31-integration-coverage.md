# 第三方集成需求与验收对照表

[返回开发计划](2026-12-31-integration-recovery.md) · 2026-12-31 · 规划态

51 个仓库、124 个公开议题。每行只承诺表内的验收方式。试点需要在产品里走完整流程，适配需要验证实际扩展入口，样例需要可独立运行，回归需要可复现的输入和判定条件。涉及宿主实现的限制必须保留。已关闭或已有修复的事项用于兼容性验证。表中没有任何一行代表上游已经接入。

每个议题后的 C 编号对应主计划的验收用例。P0 交付四项，其中三个产品试点和一个对照样例。P1、P2 的行业样例和回归可共享夹具，不能把跑过共享夹具写成跑过目标产品。

## P0

| 仓库 | 交付 | 公开需求与用例 | 需要验证的行为 | 宿主职责及约束 |
|---|---|---|---|---|
| getpaseo/paseo | 试点 | [#9654](https://github.com/getpaseo/paseo/issues/9654) C01/C02 · [#12692](https://github.com/getpaseo/paseo/issues/12692) C01/C02/C03 · [#8997](https://github.com/getpaseo/paseo/issues/8997) C01/C02 · [#2574](https://github.com/getpaseo/paseo/issues/2574) C03/C09 · [#5951](https://github.com/getpaseo/paseo/issues/5951) C05/C08 · [#6522](https://github.com/getpaseo/paseo/issues/6522) C03 | 同一消息断线后跨端核对。先读原生确认，再查目的端，缺证保留未知。长历史分段读取 | 上游管理草稿、provider 受理证明和内存。不能凭录入文字确认投递 |
| paperclipai/paperclip | 试点 | [#26455](https://github.com/paperclipai/paperclip/issues/26455) C01/C05 · [#23036](https://github.com/paperclipai/paperclip/issues/23036) C08/C15 · [#14672](https://github.com/paperclipai/paperclip/issues/14672) C05/C15 · [#21972](https://github.com/paperclipai/paperclip/issues/21972) C02 · [#22535](https://github.com/paperclipai/paperclip/issues/22535) C08 · [#23147](https://github.com/paperclipai/paperclip/issues/23147) C05/C07 · [#23667](https://github.com/paperclipai/paperclip/issues/23667) C08/C15 · [#27243](https://github.com/paperclipai/paperclip/issues/27243) C08/C15 · [#4684](https://github.com/paperclipai/paperclip/issues/4684) C01/C02 | 仅在自托管安装外部适配器。重复唤醒、迟到交接、进程退出和清理分开验收 | 宿主管租约与连接器回执。云托管安装受限。Slack 按内部查询处理 |
| stablyai/orca | 试点 | [#56849](https://github.com/stablyai/orca/issues/56849) C05/C13 · [#60429](https://github.com/stablyai/orca/issues/60429) C05 · [#8086](https://github.com/stablyai/orca/issues/8086) C09/C13 · [#40439](https://github.com/stablyai/orca/issues/40439) C09/C10 · [#55802](https://github.com/stablyai/orca/issues/55802) C07 · [#85994](https://github.com/stablyai/orca/issues/85994) C05/C14 | 两实例重叠时只读识别当前持有者。升级后原操作可查，换设备只交接下一步任务 | 原子关闭、席位重绑、工作树与上下文迁移须由宿主提供 |
| microsoft/agent-governance-toolkit | 样例 | [#4617](https://github.com/microsoft/agent-governance-toolkit/issues/4617) C02/C06/C12 | 同一审批状态下分别观察写入前后退出。用第三组证据缺失显示未知 | 审批消费由微软执行，程序故障不能成为再批准的理由 |

## P1

| 仓库 | 交付 | 公开需求与用例 | 需要验证的行为 | 宿主职责及约束 |
|---|---|---|---|---|
| openclaw/openclaw | 适配 | [#119222](https://github.com/openclaw/openclaw/issues/119222) C01/C02/C05/C10 · [#149430](https://github.com/openclaw/openclaw/issues/149430) C01/C02 · [#65486](https://github.com/openclaw/openclaw/issues/65486) C06 | 一个带独立回执的写工具。前一次未停止时禁止同一操作重入，模型切换不改变业务 ID | 只覆盖已接入工具。已关闭的旧审批问题只作回归 |
| NousResearch/hermes-agent | 适配 | [#156184](https://github.com/NousResearch/hermes-agent/issues/156184) C05/C06 · [#141364](https://github.com/NousResearch/hermes-agent/issues/141364) C03/C06 · [#164357](https://github.com/NousResearch/hermes-agent/issues/164357) C03 · [#2971](https://github.com/NousResearch/hermes-agent/issues/2971) C03/C06 | 换 Pod 时恢复待处理意图和历史，旧许可失效，主动重新申请。跨端只读状态可查 | 审批归 Hermes，新进程不得复用旧同意，展示问题由客户端修 |
| pingdotgg/t3code | 适配 | [#32279](https://github.com/pingdotgg/t3code/issues/32279) C07/C09 · [#44499](https://github.com/pingdotgg/t3code/issues/44499) C06/C15 | 同一子任务结果恢复后只唤醒一次，未读通知不丢。通过 ACP 跑一条外部任务 | 只验证客户端兼容性，不能修改宿主的调度或延长 MCP 授权 |
| aaif-goose/goose | 适配 | [#13739](https://github.com/aaif-goose/goose/issues/13739) C02/C10 · [#11808](https://github.com/aaif-goose/goose/issues/11808) C01/C02 · [#12132](https://github.com/aaif-goose/goose/issues/12132) C04/C06 | 终端退出后先查接收端。Stop 终结待批动作，丢流只取消观察 | 原生会话修剪和状态机由宿主修复。复用已有贡献者的复现 |
| langwatch/langwatch | 样例 | [#8589](https://github.com/langwatch/langwatch/issues/8589) C11 · [#8804](https://github.com/langwatch/langwatch/issues/8804) C11 · [#8805](https://github.com/langwatch/langwatch/issues/8805) C11 · [#8808](https://github.com/langwatch/langwatch/issues/8808) C07/C11 | 两次连接只生成一条会话，分支和 PR 可追溯，工具统计能识别重放 | 已关闭的 Copilot 工作只验证兼容。缺失模型和费用不推断 |
| promptfoo/promptfoo | 样例 | [#12192](https://github.com/promptfoo/promptfoo/issues/12192) C11/C12 · [#13155](https://github.com/promptfoo/promptfoo/issues/13155) C11/C12 | 自定义 provider 断言真实工具顺序和次数，普通遥测属性不能生成工具调用 | 不注入上游私有字段，合成参数只用于测试 |
| zed-industries/zed | 适配 | [#61702](https://github.com/zed-industries/zed/issues/61702) C03/C09 · [#59394](https://github.com/zed-industries/zed/issues/59394) C03/C09 | 加载同一远程会话，测历史回放量和重连峰值。执行进程与客户端分离 | 编辑器内存和 SSH 断线由宿主管理。无法完整加载时不声明加载能力 |
| google/adk-python | 样例 | [#8894](https://github.com/google/adk-python/issues/8894) C01/C02/C10 · [#7811](https://github.com/google/adk-python/issues/7811) C07/C14 · [#8923](https://github.com/google/adk-python/issues/8923) C11/C12 | 查单与下单同批恢复，先读远端任务。回放保持并行工具及最终答案边界 | 框架决定哪些工具允许重放和远端任务 API 支持范围 |
| microsoft/agent-framework | 样例 | [#9204](https://github.com/microsoft/agent-framework/issues/9204) C02/C10 · [#9031](https://github.com/microsoft/agent-framework/issues/9031) C01/C07 | MCP 写入丢确认后先核对。后台轮询同一任务不得触发二次写入 | 由服务端提供操作级结果，客户端停止重试不代表已知结果 |
| langflow-ai/langflow | 回归 | [#17249](https://github.com/langflow-ai/langflow/issues/17249) C06/C14 · [#17488](https://github.com/langflow-ai/langflow/issues/17488) C02/C14 | 并行两个审批只批准一个。兄弟分支已产生的费用不重复记账 | 图快照和节点恢复顺序由宿主修复 |
| HKUDS/nanobot | 样例 | [#5749](https://github.com/HKUDS/nanobot/issues/5749) C01/C10 · [#5511](https://github.com/HKUDS/nanobot/issues/5511) C03/C14 · [#7389](https://github.com/HKUDS/nanobot/issues/7389) C05/C06 | 工具拿到可复用操作 ID，网关重启后只恢复所属任务 | 稳定 ID 依赖宿主透传，避免重复实现其任务板 |
| nexu-io/open-design | 样例 | [#5489](https://github.com/nexu-io/open-design/issues/5489) C08/C11 · [#9086](https://github.com/nexu-io/open-design/issues/9086) C01/C09 | 从原生事件生成脱敏失败摘要。对话与运行使用不同标识 | 只映射可读字段，不能恢复未公开诊断 |
| confident-ai/deepeval | 样例 | [#3141](https://github.com/confident-ai/deepeval/issues/3141) C11/C12 | 两个合法同参数调用分别计数，重复投递只算一次 | 工具参数评分仅对显式合成输入启用 |
| vercel/ai | 回归 | [#25545](https://github.com/vercel/ai/issues/25545) C03/C08 · [#22288](https://github.com/vercel/ai/issues/22288) C03 · [#20813](https://github.com/vercel/ai/issues/20813) C14 | 半段响应落库后恢复，缺终态保持未完成，重连不重复文本片段 | 工作流内部工具循环和文本合并归框架 |
| assistant-ui/assistant-ui | 回归 | [#12040](https://github.com/assistant-ui/assistant-ui/issues/12040) C03/C08 | Redis 流过期显式报缺口，无法补齐不标完成 | 源历史已删除时无法补造 |
| langchain-ai/langgraph | 回归 | [#10154](https://github.com/langchain-ai/langgraph/issues/10154) C06/C14 · [#10375](https://github.com/langchain-ai/langgraph/issues/10375) C07/C14 | 过期检查点拒绝新决定，两个并发子图不串用回执 | 框架维护检查点命名与分支 |
| crewAIInc/crewAI | 样例 | [#5802](https://github.com/crewAIInc/crewAI/issues/5802) C01/C02/C10 | 同一写工具在任务重试时复用 ID，允许用户明确发起第二笔 | 不能靠工具名和参数相似度去重 |
| BloopAI/vibe-kanban | 回归 | [#3227](https://github.com/BloopAI/vibe-kanban/issues/3227) C03/C08 · [#3247](https://github.com/BloopAI/vibe-kanban/issues/3247) C03/C06 | 手机切回前台恢复有序消息，审批期间换页不丢待办 | 不接管前端导航 |
| CopilotKit/CopilotKit | 回归 | [#6822](https://github.com/CopilotKit/CopilotKit/issues/6822) C03 · [#8899](https://github.com/CopilotKit/CopilotKit/issues/8899) C06/C09 | 按运行窗口分页恢复，审批表单可关联原工具 | 卡片渲染及组件交互由宿主负责 |
| ag-ui-protocol/ag-ui | 适配 | [#1524](https://github.com/ag-ui-protocol/ag-ui/issues/1524) C03/C09 · [#2515](https://github.com/ag-ui-protocol/ag-ui/issues/2515) C03/C09 · [#3262](https://github.com/ag-ui-protocol/ag-ui/issues/3262) C06/C07 | 重放工具开始与增量参数不重复，子任务确认返回正确分支 | 不能从协议事件推断业务已生效 |
| mastra-ai/mastra | 回归 | [#19252](https://github.com/mastra-ai/mastra/issues/19252) C05/C06 · [#31463](https://github.com/mastra-ai/mastra/issues/31463) C08/C14 · [#33207](https://github.com/mastra-ai/mastra/issues/33207) C03/C15 | 多进程下保留审批所有者，挂起后查询沙箱命令退出和输出状态 | 回调闭包、停止条件和原生挂起依赖框架 |

## P2

| 仓库 | 交付 | 公开需求与用例 | 需要验证的行为 | 宿主职责及约束 |
|---|---|---|---|---|
| google/adk-go | 回归 | [#1658](https://github.com/google/adk-go/issues/1658) C06/C14 | 人答复只唤醒原暂停节点，其余已确认写入不重做 | 通过 HTTP 契约验证，不承诺新增 Go SDK |
| langgenius/dify | 回归 | [#48362](https://github.com/langgenius/dify/issues/48362) C06/C14 · [#38432](https://github.com/langgenius/dify/issues/38432) C03/C08/C14 | 旧暂停记录恢复只消费一次表单，已保存输出在重连后仍可见 | 旧表单迁移和界面显示由宿主维护 |
| bytedance/deer-flow | 回归 | [#9653](https://github.com/bytedance/deer-flow/issues/9653) C06/C14 · [#7633](https://github.com/bytedance/deer-flow/issues/7633) C06/C14 · [#9879](https://github.com/bytedance/deer-flow/issues/9879) C06/C07 · [#10096](https://github.com/bytedance/deer-flow/issues/10096) C07/C14 | 初始化审批、拒绝、重复通知和第二条指令互不吞掉 | 仅回归事件关联，宿主拥有启动流程和子任务队列 |
| CherryHQ/cherry-studio | 回归 | [#16642](https://github.com/CherryHQ/cherry-studio/issues/16642) C02/C14 · [#23552](https://github.com/CherryHQ/cherry-studio/issues/23552) C01/C05 · [#26958](https://github.com/CherryHQ/cherry-studio/issues/26958) C08 | 恢复时区分完成、未决和仅宣布的工具。截断不能标成功 | 不同运行时分别复验。不得据此声称修好计费或模型续写 |
| OrchestratorInc/agent-orchestrator | 回归 | [#6695](https://github.com/OrchestratorInc/agent-orchestrator/issues/6695) C05 · [#9058](https://github.com/OrchestratorInc/agent-orchestrator/issues/9058) C07 · [#12534](https://github.com/OrchestratorInc/agent-orchestrator/issues/12534) C07 · [#12023](https://github.com/OrchestratorInc/agent-orchestrator/issues/12023) C08 · [#13270](https://github.com/OrchestratorInc/agent-orchestrator/issues/13270) C02 · [#3921](https://github.com/OrchestratorInc/agent-orchestrator/issues/3921) C05/C15 | 守护程序重启后识别 PID 复用，PR 反馈有投递回执，异常退出可见 | Go 内置能力需团队同意，原生并发限制和工作树回收归宿主 |
| kirodotdev/KiroCrew | 回归 | [#3278](https://github.com/kirodotdev/KiroCrew/issues/3278) C13 · [#59803](https://github.com/kirodotdev/KiroCrew/issues/59803) C06 | 远端命名任务可观察，休眠后超时的决定不能继续执行 | 遵守团队自行设计要求，只做外部样例。没有任意进程迁移 |
| RunMaestro/Maestro | 样例 | [#891](https://github.com/RunMaestro/Maestro/issues/891) C09/C10 | 验证可编辑的 CLI 能力描述和启动参数，不兼容的协议明确拒绝 | 等待可执行的扩展点，注册成功不等于可运行 |
| langfuse/langfuse | 样例 | [#19741](https://github.com/langfuse/langfuse/issues/19741) C03/C11 · [#19930](https://github.com/langfuse/langfuse/issues/19930) C07/C11 | 工作区改名不重复导出，子 Agent 关联保留 | 以稳定会话标识为准，不能靠文件路径推断身份 |
| agno-agi/agno | 回归 | [#9955](https://github.com/agno-agi/agno/issues/9955) C06/C14 | 循环第 N 步拒绝后不重做已确认的前 N-1 步 | 框架保留循环检查点 |
| OpenHands/OpenHands | 回归 | [#19502](https://github.com/OpenHands/OpenHands/issues/19502) C05/C15 · [#17619](https://github.com/OpenHands/OpenHands/issues/17619) C03 · [#18980](https://github.com/OpenHands/OpenHands/issues/18980) C07/C08 | 沙箱重连后新事件锚点单调推进，未决消息不重发 | 已修复租约问题作为对照，未证实所有重启均从头运行 |
| OpenHands/software-agent-sdk | 回归 | [#7221](https://github.com/OpenHands/software-agent-sdk/issues/7221) C02/C14 · [#5074](https://github.com/OpenHands/software-agent-sdk/issues/5074) C05/C07 | 并行多工具和子任务恢复逐个核对，不能只处理第一个 | 对外部动作给证据，SDK 内部状态仍由原项目恢复 |
| cline/cline | 回归 | [#12975](https://github.com/cline/cline/issues/12975) C01/C14 · [#15632](https://github.com/cline/cline/issues/15632) C05 | 恢复不重跑已完成命令，扩展宿主换代后旧进程不可接管 | 已有原生修复先复测 |
| slopus/happy | 回归 | [#1123](https://github.com/slopus/happy/issues/1123) C06 · [#1208](https://github.com/slopus/happy/issues/1208) C03/C06 | iOS 与 Android 换会话、后台恢复和权限超时分别验收 | 移动端 RPC 绑定和缓存属于宿主 |
| MervinPraison/PraisonAI | 回归 | [#6709](https://github.com/MervinPraison/PraisonAI/issues/6709) C01 · [#7093](https://github.com/MervinPraison/PraisonAI/issues/7093) C01/C08 · [#7290](https://github.com/MervinPraison/PraisonAI/issues/7290) C02/C14 | 流式降级不重复写操作，继续任务可复用稳定 ID | 已有原生合并，作为正向兼容基准 |
| 0xPlaygrounds/rig | 样例 | [#2118](https://github.com/0xPlaygrounds/rig/issues/2118) C03/C09/C10 | 交互式编码代理只订阅已存在的运行并查询工具状态 | 路线图信号，先用 HTTP 契约，无 Rust SDK 承诺 |
| Arize-ai/openinference | 样例 | [#2123](https://github.com/Arize-ai/openinference/issues/2123) C10/C11 | 区分上下文传播与实际工具执行，只有确有记录时产生工具 span | 缺少服务端观测时不能合成调用 |
| Arize-ai/phoenix | 样例 | [#16799](https://github.com/Arize-ai/phoenix/issues/16799) C07/C11 · [#19237](https://github.com/Arize-ai/phoenix/issues/19237) C02/C11 | 异步子任务保留 span links，区分导出请求已受理和已持久化 | 外部接收端的持久化需要对方证明 |
| ThinkFlowLab/OpenDirector | 样例 | [#1418](https://github.com/ThinkFlowLab/OpenDirector/issues/1418) C02/C08/C14 | 按 turn 分别显示中断、已知写入和待核对结果 | RFC 仅作验收需求，不推断产品采用 |
| QwenLM/qwen-code | 回归 | [#12380](https://github.com/QwenLM/qwen-code/issues/12380) C09/C13 · [#13269](https://github.com/QwenLM/qwen-code/issues/13269) C04/C05 · [#18667](https://github.com/QwenLM/qwen-code/issues/18667) C06/C10 | 受管与外接任务边界一致。冷启动停止、重连审批不继承 | 原生执行权限由宿主把关，接入不能绕开 |
| agent-of-empires/agent-of-empires | 回归 | [#5052](https://github.com/agent-of-empires/agent-of-empires/issues/5052) C05/C08 | 区分操作错误、执行进程离线与未知结果，恢复不重发输入 | 运行时重建由宿主控制 |
| code-yeongyu/oh-my-openagent | 回归 | [#15221](https://github.com/code-yeongyu/oh-my-openagent/issues/15221) C07/C09 | 不同命令操作同一条线程时保持统一父子标识 | 不替换原有线程 API |
| langchain-ai/deepagents | 回归 | [#3008](https://github.com/langchain-ai/deepagents/issues/3008) C06/C14 · [#4833](https://github.com/langchain-ai/deepagents/issues/4833) C02/C14 | 嵌套中断仅恢复目标步骤，不把已执行过的写入再运行一次 | 框架负责恢复 eval 内部执行点，无法自动快照任意代码 |
| n8n-io/n8n | 回归 | [#44778](https://github.com/n8n-io/n8n/issues/44778) C05/C07 | 多主恢复竞争只允许一个后续动作，父任务不能永久悬空 | 原生调度与锁由宿主维护 |
| open-webui/open-webui | 回归 | [#36792](https://github.com/open-webui/open-webui/issues/36792) C04/C06 | 批量审批中停止后，余下卡片不得复活运行 | 客户端仍需清理旧按钮 |
| openbot-hub/openbot | 回归 | [#8255](https://github.com/openbot-hub/openbot/issues/8255) C07/C08 | 子任务失败或暂停必须向父任务给出明确可查询状态 | 由宿主决定何时解除等待 |
| siteboon/claudecodeui | 回归 | [#1368](https://github.com/siteboon/claudecodeui/issues/1368) C03/C08 · [#1536](https://github.com/siteboon/claudecodeui/issues/1536) C01/C05 · [#2012](https://github.com/siteboon/claudecodeui/issues/2012) C01/C14 | 后台已有进程时恢复查询，配额刷新不重复投递 | CLI 生命周期和配额归宿主 |
