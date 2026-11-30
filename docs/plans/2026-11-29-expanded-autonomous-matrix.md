# 双 SDK、双协议的自主执行矩阵

## 背景与验收边界

此前 E2B/Pi 和 Vercel/OpenCode 的执行结果契约验收仅覆盖 TypeScript/Anthropic 与 Python/OpenAI 两条对角线，不能代表两种 SDK 分别支持两种协议。旧的代理链路和未真正停止控制面的测试也不能替代当前验收。

本轮保持普通模型和工具调用在 Sandbox 内闭环，不引入反向入口，不提交或发布。Daytona 排除。保留用户此前明确暂缓的历史资源争议；本轮新建资源必须独立对账。

## 分类

从当前已注册 Harness 的不可变能力声明及 Sandbox 适配器能力生成计划：

- **明确不支持当前旅程**：供应商没有 OCI 接入；Harness 不支持指定协议；Harness 没有声明工具及会话能力。不能把这些情况称为云端测试失败。
- **未验证**：能力声明允许该组合但尚未有完整真实执行证据；缺注册、缺已验证连接也属于尚未具备验收条件，而非供应商永远不支持。
- **失败**：真实执行过但未达到验收标准，保留阶段、错误、资源清理状态，不自动转为不支持。
- **通过**：同一个 SDK、协议、Harness 版本的完整旅程成功且资源清理确认完成。

Codex 声明 Responses，不支持本轮两个协议中的 Messages 或 Chat Completions。这不代表 Codex 不支持 MiniMax，也不允许用 Responses 静默替换 Chat Completions 后报告通过。Hermes 仅声明 Chat Completions。Aider 没有声明工具能力，不能宣称通过工具调用及会话恢复的完整旅程。

## 执行顺序

1. 明确每个 cell 的 SDK、协议及 Harness 版本，生成完整分类计划。
2. 串行执行可验收组合，真实终止控制面进程组，保留至少 120 秒无观察流量窗口。
3. 要求云端模型及 Exa 工具调用完成时间早于重新连接时间；恢复控制面后经对应 SDK 取回结果，验证初始化、结构化结果、幂等提交及事件游标。
4. 等待自动暂停，再提交新任务自动唤醒，检查文件实际内容及原生会话连续性。
5. 关闭并确认资源清理。未知清理结果保留资源日志并停止继续分配，先对账。
6. 修复失败，再运行同一 cell。保留失败尝试，不能用重跑覆盖失败资源标识。

## 工具和证据

`npm run verify:autonomous -- --plan-only` 只生成分类计划，不创建资源。

`npm run verify:autonomous` 串行执行；`--provider=<provider>` 可限定供应商。单项恢复使用 `npm run verify:serverless -- <provider> <harness> --autonomous --result-contract --protocol=<protocol> --language=<sdk>`。

协议必须显式指定；报告文件按协议分开。日志、资源标识和每次尝试保存在 `.local/autonomous-acceptance/`，公开证据不含凭证或私密资源标识。计划不是执行成功证据。完整结果以实际 journal 为准。

Codex 另设 Responses 补充项，单独标记 supplemental。它不能替代用户要求的两种协议，但用于验证当前已支持的 Codex 实际执行路径，避免仅把两个不匹配协议标为不支持就跳过整个 Harness。

验收命令对不支持的单项请求返回非零退出码。恢复队列前检查连接版本；一次新尝试必须有新的时间戳、成功进程退出和完整证据，不能借用旧报告误报成功。
