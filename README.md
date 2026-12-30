# project-template

**把「想法 → 和 AI 聊天 → 代码」变成「想法 → 文档 → 人工批准 → 代码」。**

> 流程规则的唯一权威是 [`AGENTS.md`](AGENTS.md)；本文件只负责说明课题、给了什么、怎么开始。

## 课题：从聊天生成代码，到文档驱动 AI 开发

很多想法落地成项目时，做法是和 AI 聊天、让它直接生成代码，全程没有文档。上下文只存在于对话里，会话一结束就丢；需求边聊边变，规则反复重申，代码改了也说不清依据，最后只能靠"看起来能跑"来验收。

这个仓库是换一条路径的**可复用起点**：文档驱动 AI 开发。由人定义目标和规则，AI 把需求、设计、任务写成文档，人审核批准形成文档基线，AI 再严格按已批准的文档生成代码与测试，最后对照验收标准验证实现结果。

**文档不是事后补的说明，而是开发过程的输入、依据和交付物；代码是文档定义的实现结果。**

| | 聊天式生成代码 | 文档驱动 AI 开发 |
| --- | --- | --- |
| 上下文 | 在对话里，会话结束即丢失 | 固化在文档中，可版本化、可复用 |
| 需求 | 靠猜，边聊边变 | 写成规格与验收标准，由人工批准 |
| 审核点 | 只能审代码，发现问题晚 | **先审文档**（早且便宜），再审代码 |
| 变更 | 继续聊天打补丁 | 先改文档、再改代码，全程可追踪 |
| 验收 | 主观判断"能跑" | 对照 AC 与需求追踪链 |
| 人的角色 | 写提示、修 AI 的代码 | 定义目标、规则和验收标准，审核与验收 |

聊天式开发的真正成本不在写代码，而在**缺少一份人与 AI 都能对照的中间契约**。文档就是这份契约。

## 核心理念

> **我定义目标和规则，AI 编写文档和生成代码，我负责审核和验收。**
>
> **先定义、再设计、后编码。文档审核通过之前，不允许进入代码实施阶段。**

由此推出几条不可让步的原则：关键业务规则和技术决策由人确认；需求不明确时 AI 必须提问而不是猜测；需求、设计、任务、代码、测试之间必须可追踪；代码变更后文档必须同步。

## 模板提供什么

| 能力 | 解决的问题 | 对应文件 |
| --- | --- | --- |
| **起项目脚手架** | 一条命令生成 nodes / 会话 / 文档骨架 / draft 基线，不用手工删示例、手写 JSON | `scripts/init-project.js` |
| **分层文档骨架**（Spec） | 项目是什么、业务是什么、系统怎么组织、必须遵守什么、每个功能要做什么、为什么这么决策 | `docs/` |
| **一套填好的示例链路** | 让 AI 知道「好文档长什么样」：BR → 需求 → 设计落点 → 任务 → AC 全链贯通 | `docs/features/*/` |
| **AI 角色与协作约定**（Agents / Skills） | 谁负责写规格、谁负责架构、谁实施、谁审查；各自的输入、输出、限制 | `AGENTS.md`、`.github/agents/`、`.github/skills/` |
| **文档审批门禁**（Quality Gate） | 把"不许提前写代码"变成会返回退出码的机械检查；主干与 PR 分级 | `.ai/project-baseline.json`、`scripts/`、`.github/workflows/` |
| **编排清单与会话状态** | 让「每份文档由专属 Agent 多轮会话生成、人编排成闭环」可运行、可检查 | `.ai/workflow.json`、`.ai/sessions/`、`scripts/check-workflow.js` |
| **追踪链与进度巡检** | 编号闭合（BR → 需求 → 设计 → 任务 → AC）与"现在到哪了"不再靠人肉翻文档 | `scripts/check-traceability.js`、`scripts/status.js` |
| **批量批准（人只出现一次）** | Phase A 连续跑完、人只一次 `ai:approve` 就定稿整条基线；脚本会拒绝未跑完、有悬置问题、有 Blocker、还有占位的批准 | `scripts/approve.js` |
| **门禁自测** | 13 条回归测试覆盖「占位 / 编号解析 / 依赖顺序 / 批量批准 / 提前写码」，防止门禁被改坏后静默失效 | `tests/gate.test.js` |
| **模板漂移检查** | 脚本、AGENTS、Agent 契约、CI 与派生项目逐文件比对，防止"以为在拦、其实跑的是旧门禁" | `scripts/sync-check.js` |

核心关系：**Spec 是依据，Skills 是工作方法，Agents 是执行者，编排清单是它们的运行顺序与状态**。Skills 跨项目复用、不含项目专属业务规则；优先复用 Spec Kit 原生命令，不重复造轮子。

## 工作流一览

```text
想法 → [Phase A] 发现 → 领域/架构/规范 → 逐功能 spec → design → tasks → 文档审查
     → 人工批准基线（status: approved）  ← 门禁在这里
     → [Phase B] 按 tasks 实施 → 代码 + 测试 → 验证 FR/AC（逐条留档 verification.md）→ 偏差回流文档 → 交付
```

审批状态机：`draft → reviewing → approved → implementing → completed`，状态由**人工**修改。节点级细节（依赖、交接、确认点、偏差回流路线、会话状态语义）只在 `AGENTS.md` 与 `.ai/workflow.json` 维护。

## 快速开始

> 逐步操作、命令、高频 Blocker 对照表和真实踩坑见 [`USAGE.md`](USAGE.md)；已知缺口与改进优先级见 [`IMPROVEMENTS.md`](IMPROVEMENTS.md)。
>
> 本仓库自身的基线**刻意保持 `draft`**：它是示例工程，`docs/` 里那套「小型电商下单系统」是用来演示文档密度的样本，不是已批准的交付物。因此模板仓库的主干门禁放行 draft（见 CI 里的 `template: true` 分支）；`init` 生成的派生项目不带该标记，走严格版。

1. **建项目**：`node scripts/init-project.js --name "项目名" --features a,b --dir ../my-project`（一条命令生成骨架，不复制示例业务文档）。手工方式见 `USAGE.md`。
2. **先读示例，再替换**：本仓库 `docs/` 下是一套**填好的示例工程**——「小型电商下单系统」，含 11 条业务规则、2 个功能的完整三件套、2 份 ADR。它同时是「合格文档长什么样」的样板（`init` 生成的新项目不带这套示例）。替换时保持同样的结构与追踪链密度：
   - `docs/project/overview.md`：为什么做、为谁做、边界
   - `docs/project/domain.md`：概念、`BR-xxx` 业务规则、状态流转
   - `docs/architecture/system-architecture.md`：分层、模块、关键流程、数据
   - `docs/standards/`：语言工具链、测试分层与覆盖率门槛
   - `docs/features/<feature>/{spec,design,tasks}.md`：`<FEATURE>-xxx` 需求 + `AC-xxx` 验收标准 + `T-<FEATURE>-xxx` 任务
3. **分配节点**：在 `.ai/workflow.json` 的 `nodes` 为每份文档指定 Agent 契约、Skills、`dependsOn`、`handoff`、`doneCriteria`；功能级节点按 `<feature>` 复制三份。
4. **跑会话**：按依赖顺序发起 Agent 会话，每轮把澄清、草稿、确认落到 `.ai/sessions/<node>.json`。`openQuestions` 非空不得定稿，`finalized` 必须有人填 `confirmedBy` / `approvedAt`。
5. **批准基线**（`workflow.json` 的 `confirmationMode: batch` 时，人只在这里出现一次）：

   ```bash
   npm run ai:approve -- --as "你的名字"   # 一次定稿全部节点 + 写 approvedCommit / orchestrationHash
   ```

   `per-node` 模式则逐份审阅、手工改 `.ai/project-baseline.json`（见 `USAGE.md` Step 5）。**批准前 `src/` 里出现任何源代码，门禁直接 Blocker。**
6. **跑门禁**：

   ```bash
   npm run ai:test         # 门禁脚本回归测试（13 条；用 ai:test 以免盖住项目自己的 npm test）
   npm run ai:check        # 两个都跑（要求基线已批准）
   npm run ai:check:ci     # 同上，但 draft 状态下不因"未批准"失败，供 PR 使用
   ```

   输出 Pass / Warning / **Blocker（退出码 1，禁止实施）**。CI 已配置 `.github/workflows/ai-docs-gate.yml`，建议设为必需检查并保护默认分支。

7. **闭环回流**：Phase B 发现偏差 → 在 `deviations` 登记 → 按 `closedLoop.routes` 回流文档节点、会话置 `reopened` 修订 → 下游重新确认、必要时重新审批基线 → 偏差 `resolved` 且会话 `finalized` 才允许重新实施。不直接改代码打补丁。

> AI Agent 请从 `AGENTS.md` 开始读。

## 目录结构

```
project/
├── README.md                      项目入口（本文件）
├── AGENTS.md                      Agent 工作入口，流程规则的唯一权威
├── FRAMEWORK.md                   [历史设计稿] 设计依据与取舍，不再随流程更新
├── package.json                   门禁脚本入口（ai:check / ai:approve / ai:sync / npm test）
├── USAGE.md                       用法手册：三条路径、命令、高频 Blocker 对照、真实踩坑
├── IMPROVEMENTS.md                改进记录：已落地的 P0/P1/P2 与仍未做的
├── tests/gate.test.js             门禁脚本回归测试（node:test，零依赖）
├── .github/
│   ├── agents/                    4 个角色模板 + 9 份文档级 Agent 契约
│   ├── skills/                    5 个自定义 Skill（document-session 等）
│   └── workflows/ai-docs-gate.yml CI 门禁（PR 与主干分级；模板自身放行 draft）
├── .ai/
│   ├── workflow.json              节点、依赖、交接、确认点、闭环回流
│   ├── project-baseline.json      审批状态、必需文档与功能产物清单
│   └── sessions/                  每份文档的多轮会话状态
├── scripts/
│   ├── check-doc-baseline.js      文档齐全 + 审批基线 + 提前写码 + 偏离/编排 hash
│   ├── check-workflow.js          编排结构 + 依赖 + 会话语义 + 偏差回流 + 功能覆盖
│   ├── check-traceability.js      追踪链 BR → 需求 → 设计 → 任务 → AC（仅告警）
│   ├── status.js                  进度视图：节点状态与下一步
│   ├── approve.js                 批量批准：一次定稿全部节点 + 写基线（人只出现一次）
│   ├── init-project.js            从模板生成新项目骨架（含 tests、.gitignore）
│   └── sync-check.js              对比衍生项目与模板是否漂移（含 CI 与 tests）
├── docs/
│   ├── project/                   overview.md、domain.md
│   ├── architecture/              system-architecture.md
│   ├── standards/                 coding- / testing-standards.md
│   ├── features/                  每功能 spec / design / tasks（含示例）
│   └── decisions/                 ADR-001 数据库、ADR-002 认证
└── src/                           实现代码（基线批准前必须为空）
```

## 边界与取舍

- **不是 Spec Kit 的替代品**，也不是独立 Agent 平台或自动 Orchestrator：复用 Copilot Custom Agents / Agent Skills / Spec Kit 能力，**人定义编排顺序，Agent 按 `handoffs` 流转，人只在确认点介入**。
- **自定义 Skills 落薄定义**（`.github/skills/`，5 个）；`.specify/` 与 Spec Kit 原生命令交由实际初始化过程生成，避免覆盖或重复创建。
- **保持 `docs/features/` 与非编号目录**；`domain.md` 合并领域模型与业务规则，控制项目级文档数量。
- **文档数量不是成功指标**。真正关注的是需求可追踪性、开发遵循度、测试覆盖、文档一致性与 AI 返工率。
- 门禁是**可绕过的**：本地脚本 + CI 检查 + 分支保护 + PR 审批组合起来才有约束力，单靠脚本不是权限隔离。

## 参考

- 怎么用：`USAGE.md`；该改善什么：`IMPROVEMENTS.md`
- 流程规则：`AGENTS.md`；编排清单：`.ai/workflow.json`
- 设计依据（历史）：`FRAMEWORK.md`
- Agent 角色定义：`.github/agents/`
- Spec Kit: https://github.com/github/spec-kit
- VS Code Custom Agents: https://code.visualstudio.com/docs/copilot/customization/custom-agents
- VS Code Agent Skills: https://code.visualstudio.com/docs/copilot/customization/agent-skills
