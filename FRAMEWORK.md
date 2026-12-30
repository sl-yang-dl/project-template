> **历史设计稿，不再随流程更新。** 流程规则的唯一权威是 [`AGENTS.md`](AGENTS.md)，用法见 [`USAGE.md`](USAGE.md)。本文件保留设计初期的取舍与论证，供理解"为什么这样设计"参考；与 `AGENTS.md` 冲突时以后者为准。

# AI Development Framework — 设计依据（历史）

> **状态：历史设计稿（冻结于 2026-12-27）。不再随流程变化更新。**
> **现行流程规则的唯一权威是 `AGENTS.md`；本文件与新流程冲突时一律以 `AGENTS.md` 为准。**
> 保留它的价值只有一个：说明这套流程为什么长这样、放弃了哪些设计（§11 设计原则、§12 取舍）。
> 本文件是 project-template 仓库自身的元文档，用模板创建的项目可以删除或忽略。
> 来源：`ideas/AI-Development-Framework.md`、`ideas/PROJECT-DOCUMENTATION-STRUCTURE.md`（精简合并）。

## 1. 愿景与核心理念

建立一套可复用的 AI 开发框架，让 AI 根据预先定义和审核通过的项目文档生成代码。

**我定义目标和规则，AI 编写文档和生成代码，我负责审核和验收。**

**核心原则：先定义、再设计、后编码。文档审核通过之前，不允许进入代码实施阶段。**

期望的工作方式：描述想法 → AI 分析需求生成文档 → 业务建模与架构设计 → 逐功能生成规格/设计/任务 → 人工审核批准文档 → AI 按批准文档生成代码与测试 → 对照需求和验收标准检查实现结果。

## 2. 技术方案

| 组件 | 技术选型 | 职责 |
| --- | --- | --- |
| AI Runtime | GitHub Copilot | AI 执行环境 |
| Agents | Copilot Custom Agents | 定义 AI 角色和职责 |
| Skills | Agent Skills | 定义可复用的工作方法 |
| Spec Workflow | Spec Kit | 规格定义、设计、任务和实施流程 |
| Documents | Markdown | 项目知识和技术定义 |
| Repository | GitHub | 版本管理和协作 |
| Quality Gate | Node.js + GitHub Actions | 文档检查和审批控制 |

第一阶段不开发独立 Agent 平台，优先利用现有 Copilot 和 Spec Kit 能力。**Spec Kit 作为唯一的规格驱动开发流程工具，不同时引入 OpenSpec**，也不重复实现 Spec Kit 原生提供的功能。

官方项目：
- Spec Kit: https://github.com/github/spec-kit
- VS Code Custom Agents: https://code.visualstudio.com/docs/copilot/customization/custom-agents
- VS Code Agent Skills: https://code.visualstudio.com/docs/copilot/customization/agent-skills

## 3. 核心架构：Spec / Skills / Agents

| 能力 | 定义 | 内容 |
| --- | --- | --- |
| **Spec** | 定义事实，是 AI 开发的事实来源（Source of Truth） | 项目目标与范围、业务领域与规则、系统架构、技术设计、功能规格、数据模型与 API、实施任务、验收标准 |
| **Skills** | 定义方法，告诉 AI 如何完成某项工作 | 需求分析、领域建模、编写规格、架构设计、任务拆分、生成代码、审查代码；应当跨项目复用，不含项目专属业务规则 |
| **Agents** | 定义角色，明确职责、输入、输出和权限 | 不同 Agent 可复用相同 Skills，但职责和权限不同 |

核心关系：**Spec 是依据，Skills 是工作方法，Agents 是执行者。**

## 4. Agent 设计（第一版四个）

| Agent | 职责 | 主要输出 | 关键限制 |
| --- | --- | --- | --- |
| Product Spec Agent | 理解目标、分析需求、确定范围、识别角色、梳理流程、领域建模、功能清单、验收标准 | Overview / Scope / Feature Catalog / Domain Model / Business Rules / Feature Specification | 不生成源码、不擅自补充业务规则、不替用户批准需求 |
| Architect Agent | 阅读已确认文档、设计架构/模块边界/数据模型/API、分析依赖与风险、记录决策 | System Architecture / Project Structure / Data Model / API Design / Technical Design / ADR | 不改已批准的需求、不生成业务功能代码、重要决策需人工确认 |
| Developer Agent | 阅读已批准的 Spec/Design/Tasks，按任务顺序实施，生成代码与测试，更新任务状态，报告偏差 | `src/` 代码 + 测试 | 不改业务规则/架构、不做无关重构、发现设计问题先报告 |
| Reviewer Agent | 审查需求覆盖、架构一致性、代码质量、测试覆盖率、实现偏差 | Documentation Review / Code Review / Verification Report | 默认只读、不直接改业务代码、不替用户批准文档 |

**人定义编排顺序，Agent 按 `handoffs` 流转，人只在确认点介入**，不急于开发独立 Orchestrator Agent。

这 4 个是**角色模板**（`role`）。模板落地时进一步细化为「每份文档一个专业 Agent」：文档级 Agent 契约是薄配置，声明 `target-document` 与 `skills` 组合，功能级契约按 `<feature>` 实例化，见 §6。角色定义见 `.github/agents/`；`tools` 等运行时字段以实际 Copilot 版本为准，避免覆盖原生配置。

## 5. Skills 设计

自定义核心 Skills（**跨项目复用；本模板落薄定义供 Agent 组合引用，Spec Kit 原生命令仍不造文件**）：

| Skill | 目的 | 主要输出 |
| --- | --- | --- |
| `project-discovery` | 理解项目和整理需求：背景资料、用户目标、范围、角色、核心业务对象、业务流程、需求缺失与冲突、功能清单 | `overview.md`、`scope.md`、`glossary.md`、`feature-catalog.md` |
| `project-foundation` | 建立项目级基础文档：领域模型、业务规则、架构、模块边界、数据模型、API 规范、编码/测试规范 | `domain-model.md`、`business-rules.md`、`system-architecture.md`、`project-structure.md`、`data-model.md`、`api-design.md`、`coding-standards.md`、`testing-standards.md` |
| `documentation-audit` | 审查文档是否足以指导 AI 开发：目标/范围/功能清单/业务规则、每个功能是否有 Spec、重要需求是否有 AC、架构是否覆盖需求、数据模型与 API 是否一致、Tasks 是否覆盖设计、是否存在未解决的关键问题 | `documentation-review.md`；结论 Pass / Warning / **Blocker（禁止开始开发）** |
| `document-session` | **所有文档级 Agent 必备**：定义多轮会话收敛方法（澄清 → 草稿 → 落盘 → 确认 → 定稿 → 交接），把每轮结果写入会话状态文件 | `.ai/sessions/<node>.json` 的 `round` / `openQuestions` / `drafts` / 状态 |
| `feature-specification` | 功能规格与验收标准、任务拆分：需求编号、AC、Given/When/Then、任务依赖与 DoD | `spec.md` / `design.md` / `tasks.md`（优先复用 Spec Kit 原生命令） |

优先复用 Spec Kit 原生命令：`/speckit-constitution`、`/speckit-specify`、`/speckit-clarify`、`/speckit-plan`、`/speckit-checklist`、`/speckit-tasks`、`/speckit-analyze`、`/speckit-implement`、`/speckit-converge`。

## 6. 核心工作流程

> 已迁移：现行流程、节点依赖、会话状态与闭环回流规则见 `AGENTS.md` §2、§4 与 `.ai/workflow.json`。本节不再维护。

## 7. 文档审批 Gate

> 已迁移：现行门禁见 `AGENTS.md` 与 `scripts/check-doc-baseline.js`、`scripts/check-workflow.js`、`.github/workflows/ai-docs-gate.yml`。本节不再维护。

## 8. 需求追踪机制

重要需求需建立从文档到代码、测试的追踪关系：

```text
FR-001
  ├── Design: UserService（design.md 中的设计落点）
  ├── Task: T-001（tasks.md）
  ├── Implementation: src/.../user.service.ts
  └── Verification: AC-001.test.ts
```

目标：每个重要 FR 能找到对应设计；每个设计能找到对应实施任务；每个重要 AC 能找到验证方式；代码偏离设计时必须报告；需求变化时同步更新文档。

本模板中的编号约定：`BR-xxx` 业务规则、`<FEATURE>-xxx` 功能需求（如 `UM-001`、`OM-001`）、`T-<FEATURE>-xxx` 任务、`AC-xxx` 验收标准，统一由 `AGENTS.md` 维护。

## 9. 文档维护边界与编写顺序

维护边界见 `AGENTS.md` 的"信息维护边界"表：同一项规则只在一个地方维护，避免重复和冲突。**不要把所有内容都写进项目级文档**——系统架构只描述整体架构与通用约束，某功能的具体接口、数据处理流程和实现细节放对应功能的 `design.md`。

推荐编写顺序：overview → scope → glossary → domain model → business rules → technology stack → system architecture → project structure → data architecture → standards → constitution → 逐功能规格。可按实际需要渐进补齐，不要求一次性完成。

## 10. 实施路线图与质量指标

| Milestone | 目标 | 交付物 |
| --- | --- | --- |
| 1 基础框架 | 验证 AI 能否根据想法生成合格的项目文档 | 初始化 Spec Kit、目录、4 Agent、3 Skill、项目级文档、一个功能的 Spec/Design/Tasks |
| 2 完整开发闭环 | 验证 AI 能否严格按文档生成代码 | 文档质量审查、审批 Gate、Developer 实施、Reviewer 验证、文档与代码同步 |
| 3 框架标准化 | 形成可复用的 AI Development Framework | 通用 Agent/Skill 模板、统一文档模板、项目初始化模板、GitHub Actions 质量检查、推广到其他项目 |

不以 Agent / Skill 数量衡量成功，关注：文档完整性、需求可追踪性、设计可追踪性、开发遵循度、测试覆盖、文档一致性、AI 返工率。

## 11. 核心设计原则

1. 文档优先：项目文档审核通过之前，不进入代码实施。
2. 单一事实来源：业务规则、技术规范和功能需求只维护一个权威版本。
3. 职责分离：Spec 定义事实，Skill 定义方法，Agent 定义责任。
4. 人工决策：关键业务规则和技术决策由人确认。
5. 不允许猜测：需求不明确时 AI 必须提出问题。
6. 可追踪：需求、设计、任务、代码和测试建立关联。
7. 持续同步：代码和正式文档必须保持一致。
8. 能力复用：Agent 和 Skills 尽可能跨项目复用。
9. 渐进式建设：先跑通一个项目，再增加自动化。
10. 不过度设计：不为追求文档完整而制造无意义的文档。

## 12. 本模板的落地状态与取舍

| 框架要素 | 本模板状态 |
| --- | --- |
| 项目级 / 功能级 / 规范级 / 决策级文档分层 | 已落地（`docs/`、`AGENTS.md`） |
| 4 个 Agent 角色定义 | 已落地占位（`.github/agents/`，运行时字段待按 Copilot 版本补全） |
| 文档级 Agent 契约（一文档一 Agent，自带 Skills 组合） | 已落地 9 份薄契约（`.github/agents/`），功能级按 `<feature>` 实例化 |
| 5 个自定义 Skills | 已落地薄定义（`.github/skills/`），`document-session` 为所有 Agent 必备 |
| 编排清单、人工确认点、闭环回流规则 | 已落地（`.ai/workflow.json`） |
| 多轮会话状态 | 已落地 11 个初始状态文件（`.ai/sessions/`，全部 `not-started`） |
| 审批状态机与必需文档清单 | 已落地（`.ai/project-baseline.json`，初始 `draft`） |
| Quality Gate 机械检查 | 已落地骨架（`scripts/check-doc-baseline.js`、`scripts/check-workflow.js`） |
| 两阶段工作流、追踪链、维护边界、编写顺序 | 已落地（`AGENTS.md`、`README.md`） |
| `.specify/memory/constitution.md`、Spec Kit 原生命令 | **未生成占位文件**，由实际的 Spec Kit 初始化提供，避免覆盖或重复创建其原生文件；原生命令在契约中以 `speckit-commands` 引用 |
| `specs/` 目录、`01~05` 编号前缀、`plan.md`、`checklists/`、ADR 四位编号 | **未采用**，见下方取舍 |
| GitHub Actions 必需检查、受保护分支、PR 审批 | 后续动作（Milestone 2/3） |

取舍理由：框架设计稿建议 `specs/<NNN-feature>/` 与 `docs/01-project/` 等编号目录，本模板保持用户既定的 `docs/features/` 与非编号目录；`domain.md` 合并领域模型与业务规则，`design.md` 对应框架中的 `plan.md`/Technical Design，ADR 平铺在 `docs/decisions/`。这样项目级文档数量可控，符合原则 10「不过度设计」。若后续需要完整对齐 Spec Kit 原生结构，应在初始化 Spec Kit 时统一迁移，而不是在模板里同时维护两套。

Skills 的取舍有调整：原先「暂不造占位文件」是为了避免与运行时初始化冲突；但「Agent 自带多个 Skills」需要可引用的组合契约，因此本模板落 5 个**自定义 Skill 薄定义**（`.github/skills/`），而 Spec Kit 原生命令依旧只登记不造文件。文档级 Agent 也只用薄配置 + 共享 Skill 组合，不写重复的大段提示词，以维持原则 8「能力复用」与原则 10。

## 13. 最终目标

```text
提供项目想法 → AI 分析需求 → 生成项目文档 → 生成业务模型 → 生成系统架构
→ 生成所有功能规格 → 生成技术设计和开发任务 → 文档质量审查 → 人工批准文档基线
→ AI 根据文档生成代码 → 自动测试和代码审查 → 交付
```

我负责定义目标、业务规则和验收标准；AI 负责理解、分析、设计、实施和验证。文档是 AI 开发的依据，代码是文档定义的实现结果。
