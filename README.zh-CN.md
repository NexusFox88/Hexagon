# Hexagon

**面向应用、可自托管的 Agent 控制平面。** 通过 Python、TypeScript 或 REST 创建有状态的 Session，在本机 BoxLite 或云 Sandbox 执行 Agent 任务，读取持久事件，并获取结果与产物。Console 管理连接和执行，所选 Harness 在 Sandbox 内运行 Agent。

[**访问官网 ↗**](https://hexagon.autos) · [**在本机运行 →**](https://docs.hexagon.autos/zh-CN/start/local) · [GitHub 主仓库](https://github.com/NexusFox88/Hexagon) · [English](README.md) · [产品文档](https://docs.hexagon.autos/zh-CN) · [第一个 Session](https://docs.hexagon.autos/zh-CN/start/first-session) · [编程 Agent 指南](https://docs.hexagon.autos/zh-CN/agents)

Hexagon 是开源、自托管的 Agent 控制平面，采用 [Apache-2.0](LICENSE)，并保留适用的[第三方声明](THIRD_PARTY_NOTICES.md)。请按所选 Sandbox、Harness、模型协议和 SDK 查看[兼容性与验收证据](docs/release/support.md)；集成存在不代表所有组合都已验证。

## 可以构建什么

给 Agent 一个 Web 项目，让它实现筛选功能，检查实际测试输出和私有预览，下载修改文件，再在同一工作区继续对话。Hexagon 管理任务周围的执行生命周期：

| 应用负责的动作 | Hexagon 提供的能力 |
| --- | --- |
| 创建工作上下文并提交任务 | 固定的 Session 配置与 Run 状态 |
| 展示进度并处理重连 | 持久事件与基于游标的重放 |
| 接入外部 Tools | 作用域受限的账户访问、授权与写入审批 |
| 交付结果并结束工作 | 导出产物、支持情况下的私有预览、资源清理与对账 |

业务身份、用户权限和应用自己的任务记录仍由应用管理。详见[适用场景与边界](https://docs.hexagon.autos/zh-CN/start/use-cases)。

```mermaid
flowchart LR
  A[应用 / SDK] --> C[控制平面]
  B[Console] --> C
  C --> S[Sandbox: Runtime + Harness]
  S -->|直连调用| E[模型端点与普通 Tools]
```

## 接入已有的任务或工作站

[用 Python 或 TypeScript 在新终端里查看原任务](https://docs.hexagon.autos/zh-CN/build/existing-worker)。读取端断开时，Worker 仍在校验导入数据。重新连接后，找出出错的那一行，无需再运行一次任务。启动 Hexagon 工作区即可，无需配置沙箱或模型服务。

已有任务队列或 Agent 循环时，可以直接[记录运行过程并在断线后恢复](docs/external-runs.md)，无需开通沙箱或更换模型服务。需要在自己的机器上执行时，可以[配对工作站并授权指定任务](docs/connected-runner.md)。[可运行示例](examples/external-runs/paired_job.py)演示关闭观察端后执行任务、恢复结果和撤销设备。工作站配对示例需要同一版本的预览源码和 SDK。

[安装 Python 或 TypeScript SDK](docs/agent-sdk.md#install-the-sdk) · [接入 DevPilot](examples/devpilot/README.md)

已有自己的 Agent 执行循环？[用三行代码接入 Hexagon](docs/agent-sdk.md)，在浏览器或 React Native 应用中恢复任务，并为已审批的提交创建 GitHub 草稿 PR。[DevPilot 验收示例](testing/devpilot_live/README.md)使用了上游的 ReAct 和 Claude Code 两个执行入口。

在 **基础设施 → 执行设备** 中可以[审查店铺免运费规则的修改](docs/connected-runner.md#review-a-change-in-the-console)，复核边界测试、申请修复，再选择保留补丁、提交、撤销或推送。示例使用隔离的本地 Git 远端。

## 在本机运行 Hexagon

本地使用遥测默认开启。启动前设置 `HEXAGON_TELEMETRY=0` 可临时关闭，运行 `./hexagon telemetry disable` 可持续关闭。[查看采集字段、隐私设置与统计限制](docs/telemetry.md)。

在支持 KVM 的 Linux x86_64 或 Apple 芯片的 Mac 上[安装并启动 Hexagon](https://docs.hexagon.autos/zh-CN/start/local)。API 启动后，终端会打印控制台地址。浏览工作区无需注册云沙箱账号。

执行任务时，在控制台选择已保存的连接，或接入你使用的模型服务。虚拟机可读取你提供的密钥。服务商可能收到文件和任务内容，并按用量收费。

## 从源码启动

准备 Node.js 22.19+、已创建的专用 PostgreSQL 数据库；Python 客户端需要 Python 3.10+。无需临时凭证隧道，Provider 专属依赖见[安装指南](https://docs.hexagon.autos/zh-CN/start/install)。

```sh
git clone https://github.com/NexusFox88/Hexagon.git
cd Hexagon
npm ci
# 替换为已存在的专用数据库及本机认证配置。
export DATABASE_URL='postgres://YOUR_USER@127.0.0.1:5432/hexagon'
npm run local -- doctor
npm run local -- start
npm run local -- status
```

已有源码检出时直接在仓库根目录执行，无需再次克隆。打开[本地 Console](http://127.0.0.1:8787/console/)。本地 Console 与 `Hexagon.local()` 使用工作区发现，hosted 客户端使用显式凭据。以上命令不会创建 PostgreSQL 或数据库。执行云任务前，按[安装指南](https://docs.hexagon.autos/zh-CN/start/install)准备数据目录和 SDK。

然后完成[第一个 Session](https://docs.hexagon.autos/zh-CN/start/first-session)：接入、验证并显式启用一个 Sandbox 和模型，选择兼容 Harness，提交任务，检查结果与产物，关闭 Session 并验证产物保留。不必先保存 Agent，也不需要先接入 Tools 或 OAuth。云资源与模型调用使用你的账户，可能产生费用。

教程提供完整的 [Python](examples/documentation/first-session.py) 和 [TypeScript](examples/documentation/first-session.ts) 程序，保留私有执行记录并检查清理。按教程配置依赖和连接 ID 后运行，不应脱离前置条件直接执行。Console 的 API Playground 也可以根据所选连接生成调用。

[2026-11-30 干净安装验收](testing/evidence/2026-11-30-release-readiness-journey.md)覆盖 GUI 配置、Python／TypeScript SDK、E2B／Pi 1.5.2／MiniMax Chat Completions 与真实 Exa 调用。两种 SDK 均验证暂停唤醒、文件与会话恢复、控制面进程离线三分钟期间继续执行、重启后取回结果；三个测试 Session 及云资源已全部清理。更多组合见[系统验收矩阵](testing/evidence/2026-11-29-expanded-autonomous-matrix.md)，失败、未验证与不支持的情况分别记录。

公开源码与发行包、包仓库发布是不同事项；[发行检查](release-policy.json)仍保留相应审查要求，不承诺所有组合兼容或稳定版 SLA。

## 继续构建产品

| 目标 | 指南 |
| --- | --- |
| 接入业务后端 | [后端集成](https://docs.hexagon.autos/zh-CN/build/backend-integration) |
| 提供项目并检查结果 | [项目上下文](https://docs.hexagon.autos/zh-CN/build/project-context)、[产物](https://docs.hexagon.autos/zh-CN/build/artifacts) |
| 处理授权、审批与失败 | [Tool 授权](https://docs.hexagon.autos/zh-CN/build/tool-authorization)、[审批](https://docs.hexagon.autos/zh-CN/build/approvals)、[恢复](https://docs.hexagon.autos/zh-CN/build/recovery) |
| 维护自己的控制平面 | [自托管](https://docs.hexagon.autos/zh-CN/operate/self-host)、[网络](https://docs.hexagon.autos/zh-CN/operate/networking)、[备份恢复](https://docs.hexagon.autos/zh-CN/operate/backup-restore) |
| 查找全部已有文档 | [完整目录](https://docs.hexagon.autos/zh-CN/directory) |

## 执行与安全边界

Local 与 hosted 描述控制平面，真实执行使用云 Sandbox。Runtime 监督 Harness，普通模型与 Tool 调用在 Sandbox 内闭环。Sandbox 管理凭据留在控制平面；模型采用已实现的原厂注入或显式 guest 交付，带鉴权的本地 Tool 需要显式 guest 交付。需要人工审批或访问企业内网的 Tool 可选择控制平面执行，但依赖其在线。无需反向凭据隧道。数据库与匹配加密密钥一起保护，参见[安全说明](SECURITY.md)。

断开事件流不取消 Run。不再使用的 Session 需要显式关闭并确认清理。暂停不统一等于免费，部分过期与清理机制依赖控制平面持续在线。远程结果未知时先[对账](https://docs.hexagon.autos/zh-CN/operate/reconciliation)，不能盲重试。

镜像承载、模型协议、Tool bridge 与恢复能力因组合而异。查阅[集成选择](https://docs.hexagon.autos/zh-CN/integrations/choose)与[带日期的验证证据](https://docs.hexagon.autos/zh-CN/integrations/verified-combinations)。配方、注册或 catalog 卡片不等于实云通过；Daytona 不在当前目录。产品文档仍在补齐与复核，进度见[覆盖台账](docs/product/coverage.json)，变化见[更新记录](https://docs.hexagon.autos/zh-CN/changelog)。

## 参与贡献

从[开发环境](https://docs.hexagon.autos/zh-CN/contribute/development)、[代码边界](https://docs.hexagon.autos/zh-CN/contribute/codebase)和 [CONTRIBUTING.md](CONTRIBUTING.md)开始。使用[主仓库](https://github.com/NexusFox88/Hexagon)实际提供的贡献入口与规则；这些指南说明仓库的工程要求。

安装开发依赖后，使用隔离测试数据库：

```sh
export TEST_DATABASE_URL='postgres://YOUR_USER@127.0.0.1:5432/hexagon_test'
npm run verify
npm run verify:packages
npm run release:check
```

两个验证门禁都要求测试数据库；安装包验证还需要 Python 打包工具。不配置数据库而只运行 `npm test` 可能缺少数据库覆盖。确定性检查与显式、可能计费的实云验收分开。按[测试指南](https://docs.hexagon.autos/zh-CN/contribute/testing)记录实际结果并保留失败证据。

[发布清单](docs/release/checklist.md) · [支持范围与证据](docs/release/support.md) · [第三方声明](THIRD_PARTY_NOTICES.md)。发布检查不会执行发布，公开发布前置条件仍未完成。

[自主执行矩阵](testing/autonomous-execution-matrix.md)重新验证控制平面停止期间的模型／Tool 执行、结果取回和暂停唤醒连续性。历史代理架构的通过记录不能证明这一新契约。
