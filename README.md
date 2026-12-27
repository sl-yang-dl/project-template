# project-template

**把「想法 → 和 AI 聊天 → 代码」变成「想法 → 文档 → 人工批准 → 代码」。**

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

落到实现上，这个模板不实现任何业务，也不实现 AI 框架本身，而是先把「项目知识该写在哪里、AI 按什么规则工作、什么时候才允许写代码」定好：上下文固化成文档（单一事实来源）→ 人工批准形成基线 → 才允许进入代码实施，且每一步都能从需求追踪到设计、任务、代码和测试。配套框架的设计依据见 `FRAMEWORK.md`（Agent + Skills + Spec Kit）。

## 核心理念

> **我定义目标和规则，AI 编写文档和生成代码，我负责审核和验收。**
>
> **先定义、再设计、后编码。文档审核通过之前，不允许进入代码实施阶段。**

由此推出几条不可让步的原则：关键业务规则和技术决策由人确认；需求不明确时 AI 必须提问而不是猜测；需求、设计、任务、代码、测试之间必须可追踪；代码变更后文档必须同步。

## 模板提供什么

| 能力 | 解决的问题 | 对应文件 |
| --- | --- | --- |
| **分层文档骨架**（Spec） | 项目是什么、业务是什么、系统怎么组织、必须遵守什么、每个功能要做什么、为什么这么决策 | `docs/`、`AGENTS.md` |
| **AI 角色与协作约定**（Agents / Skills） | 谁负责写规格、谁负责架构、谁实施、谁审查；各自的输入、输出、限制 | `AGENTS.md`、`.github/agents/` |
| **文档审批门禁**（Quality Gate） | 把"不许提前写代码"从口头约束变成可机械检查的状态 | `.ai/project-baseline.json`、`scripts/check-doc-baseline.js` |
| **编排清单与会话状态** | 让「每份文档由专属 Agent 多轮会话生成、人编排成闭环」可运行、可检查 | `.ai/workflow.json`、`.ai/sessions/`、`scripts/check-workflow.js` |

核心关系：**Spec 是依据，Skills 是工作方法，Agents 是执行者，编排清单是它们的运行顺序与状态**。Skills 跨项目复用、不含项目专属业务规则；优先复用 Spec Kit 原生命令，不重复造轮子。

## 工作流：从想法到交付

```text
提供项目想法
      ↓
[Phase A: Documentation First —— 不允许生成业务源代码]
  Project Discovery      目标、范围、术语、功能清单
        ↓
  Project Foundation     领域模型、业务规则、架构、编码与测试规范
        ↓
  Feature Specification  逐功能 spec → design → tasks
        ↓
  Documentation Audit    一致性 / 完整性 / 可实施性审查
        ↓
  人工审核批准 ──────────── 文档基线（status: approved）
      ↓  ← 这里是门禁：node scripts/check-doc-baseline.js
[Phase B: Code Implementation]
  按 Tasks 顺序实施 → 代码 + 测试 → 验证 FR/AC 覆盖与架构一致性
        → 处理偏差 → 更新 Tasks 与文档 → 交付
```

每份文档由 `.github/agents/` 中的**文档级 Agent 契约**生成，Agent 自带 `.github/skills/` 里的 Skills 组合，经多轮会话收敛出一份文档；人按 `.ai/workflow.json` 编排节点，Agent 按 `handoffs` 流转，人只在确认点介入。Verification 的偏差按 `closedLoop` 回流到对应文档节点重新修订，形成闭环而不只是单向流水线。

审批状态机：`draft → reviewing → approved → implementing → completed`（状态由**人工**修改）。

`FRAMEWORK.md` 记录这套流程的设计依据、Agent/Skill 详细设计与路线图，是本仓库的元文档，用模板创建的项目可以删除或忽略它。

## 快速开始

1. **用模板建仓库**：GitHub 上 "Use this template"，或直接 clone 后清空 `.git` 重新初始化。`src/README.md` 只是占位文件，有真实源码后可删除。
2. **替换示例功能**：`docs/features/user-management/` 与 `order-management/` 是结构示例，替换为你自己的功能目录，按 `spec.md → design.md → tasks.md` 编写。
3. **按编排清单发起 Agent 会话**：`.ai/workflow.json` 的 `nodes` 定义每份文档的专属 Agent、Skills 组合、依赖 `dependsOn`、交接 `handoff` 与完成标准 `doneCriteria`。人按依赖顺序发起会话，Agent 按 `handoffs` 流转；功能级契约按 `<feature>` 实例化。
4. **多轮会话收敛一份文档**：每轮的澄清、草稿、确认结果落到 `.ai/sessions/<node>.json`（`not-started → in-session → awaiting-approval → finalized`），Agent 只写自己节点的文档与会话文件。项目级文档推荐顺序：`overview` → 范围/术语 → 领域模型/业务规则 → 技术选型/架构/目录约定/数据架构 → 规范 → 逐功能规格，模板内已合并到 `docs/project/overview.md`、`docs/project/domain.md`、`docs/architecture/system-architecture.md`、`docs/standards/`。占位内容标记"待补充"，**不要留着占位就批准**。
5. **按追踪链组织内容**：`BR-xxx` 业务规则 → `<FEATURE>-xxx` 需求 → `design.md` 设计落点 → `T-<FEATURE>-xxx` 任务 → `AC-xxx` 验收标准 → 代码与测试。完整约定见 `AGENTS.md`。
6. **审查后跑门禁**（两个都跑）：

   ```bash
   node scripts/check-doc-baseline.js   # 文档齐全 + 审批基线
   node scripts/check-workflow.js       # 编排结构 + 依赖顺序 + 偏差回流
   # 使用 npm 的项目可配置：npm run ai:docs:check / ai:workflow:check
   ```

   输出 Pass / Warning / **Blocker（退出码 1，禁止实施）**。
7. **人工批准**：填写 `.ai/project-baseline.json` 的 `status: approved`、`approvedAt`、`approvedBy`、`approvedCommit`，此时 `src/` 才允许出现业务代码。
8. **闭环回流**：Phase B 发现偏差 → 在 `.ai/workflow.json` 的 `deviations` 登记 → 按 `closedLoop.routes` 回流到对应文档节点、会话置 `reopened` 修订 → 下游重新确认、必要时重新审批基线 → 偏差 `resolved` 且会话 `finalized` 后才允许重新实施。不直接改代码打补丁。

> AI Agent 请从 `AGENTS.md` 开始读，它定义了工作入口、铁律、信息维护边界与约束。

## 目录结构

```
project/
├── README.md                      项目入口（本文件）
├── AGENTS.md                      Agent 工作入口：流程、规则、文档边界
├── FRAMEWORK.md                   [元文档] 模板的设计依据，使用方可忽略
├── .github/
│   ├── agents/                    4 个角色模板 + 9 份文档级 Agent 契约
│   └── skills/                    5 个自定义 Skill（document-session 等）
├── .ai/
│   ├── workflow.json              编排清单：节点、依赖、交接、确认点、闭环回流
│   ├── project-baseline.json      审批状态、必需文档与功能产物清单
│   └── sessions/                  每份文档的多轮会话状态
├── scripts/
│   ├── check-doc-baseline.js      Quality Gate：文档与审批基线
│   └── check-workflow.js          编排结构、依赖顺序、偏差回流
├── docs/
│   ├── project/                   项目是什么（overview.md、domain.md）
│   ├── architecture/              系统怎么设计（system-architecture.md）
│   ├── standards/                 必须遵守什么（coding- / testing-standards.md）
│   ├── features/                  每个功能独立：spec.md / design.md / tasks.md
│   └── decisions/                 重要技术决策（ADR-XXX-*.md）
└── src/                           实现代码
```

## 边界与取舍

- **不是 Spec Kit 的替代品**，也不是独立 Agent 平台或自动 Orchestrator：第一阶段直接复用 Copilot Custom Agents / Agent Skills / Spec Kit 能力，**人定义编排顺序，Agent 按 `handoffs` 流转，人只在确认点介入**。
- **自定义 Skills 落薄定义**（`.github/skills/`，5 个），让 Agent 的 `skills` 组合有可引用的契约；**`.specify/` 与 Spec Kit 原生命令仍不造文件**，交由实际初始化过程生成，避免覆盖或重复创建。文档级 Agent 只用薄契约 + 共享 Skill 组合，不为每份文档写一套提示词。
- **保持 `docs/features/` 与非编号目录**，未采用框架设计稿中的 `specs/`、`01~05` 编号与 `plan.md` 命名；`domain.md` 合并领域模型与业务规则。目的是让项目级文档数量可控。
- **文档数量不是成功指标**。真正关注的是需求可追踪性、开发遵循度、测试覆盖、文档一致性与 AI 返工率；不为追求文档完整而制造无意义的文档。
- 本地脚本与 Agent 指令**不是完整的权限隔离机制**；要防止绕过还需 GitHub Actions 必需检查、受保护分支与 PR 审批（后续动作）。

## 参考

- 框架设计依据：`FRAMEWORK.md`
- Agent 角色定义：`.github/agents/`
- Spec Kit: https://github.com/github/spec-kit
- VS Code Custom Agents: https://code.visualstudio.com/docs/copilot/customization/custom-agents
- VS Code Agent Skills: https://code.visualstudio.com/docs/copilot/customization/agent-skills
