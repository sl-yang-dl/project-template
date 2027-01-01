# AGENTS.md

本仓库面向 AI Agent 与人类协作者的共同约定。**Spec 是依据，Skills 是工作方法，Agents 是执行者。**

> **读者**：AI Agent 全文必读；人通常只需 §0（铁律）、§2（两阶段与门禁）、§5（信息该写在哪）。
> 术语不懂先查 [`GLOSSARY.md`](GLOSSARY.md)；具体命令见 [`USAGE.md`](USAGE.md)。

> **流程规则的唯一权威是本文件。** `README.md` 只做入口与导读，`FRAMEWORK.md` 是历史设计稿（不再随流程更新）。三者冲突时以本文件为准；改流程只改这里。
>
> 机械校验：`npm run ai:check`（要求基线已批准）、`npm run ai:check:ci`（draft 下不因未批准失败），CI 见 `.github/workflows/ai-docs-gate.yml`。以下铁律中可由脚本判定的部分（占位文档、批准前写代码、跳过依赖、偏差未回流、会话未确认而定稿）都会被判 Blocker 并返回退出码 1。

## 0. 铁律

- **先定义、再设计、后编码。文档审核通过之前，不允许进入代码实施阶段。**
- **每份文档由专属 Agent 经多轮会话生成；人编排 Agent，Agent 按 handoffs 流转，偏差必须回流到文档而不是直接改代码。**
- 单一事实来源：业务规则、技术规范和功能需求只维护一个权威版本。
- 人工决策：关键业务规则和技术决策由人确认。
- 不允许猜测：需求不明确时必须提出问题，不擅自补充业务规则。
- 不过度设计：不为追求文档完整而制造无意义的文档。

## 1. 开始工作前

- 先阅读 `README.md`，再读 `docs/project/overview.md`、`docs/project/domain.md`。
- 涉及代码改动时，必须阅读 `docs/architecture/system-architecture.md`、`docs/standards/coding-standards.md`、`docs/standards/testing-standards.md`，以及对应功能的 `docs/features/<feature>/` 下三份文档。
- 检查 `.ai/project-baseline.json` 的 `status`；非 `approved` / `implementing` / `completed` 时不得生成业务源代码。
- 检查 `.ai/workflow.json` 中自己所在节点的 `dependsOn`、`skills`、`doneCriteria` 与 `.ai/sessions/<node>.json` 的会话状态；依赖未 `finalized` 不得启动。
- 遇到文档与代码不一致，先指出差异，不要静默按代码行事。

## 2. 两阶段工作流

### Phase A：Documentation First（不允许生成业务源代码）

| Step | 执行者 | 输出 |
| --- | --- | --- |
| 1 Project Discovery | Product Spec Agent | `docs/project/overview.md`（目标、范围、术语、功能清单） |
| 2 Project Foundation | Product Spec Agent + Architect Agent | `docs/project/domain.md`、`docs/architecture/system-architecture.md`、`docs/standards/` |
| 3 Feature Specification | Product Spec Agent + Architect Agent | 每个功能的 `spec.md`、`design.md`、`tasks.md` |
| 4 Documentation Audit | Reviewer Agent | 审查结论 Pass / Warning / **Blocker（禁止开始开发）** |
| 5 Human Approval | 人工 | 建立文档基线，写入 `.ai/project-baseline.json` |

### Phase B：Code Implementation（Phase A 批准后才可开始）

Implementation Planning → Implementation（Developer Agent，按 Tasks 生成代码与测试）→ Verification（FR/AC 覆盖、架构一致性、测试结果、无关修改）→ Convergence（处理未完成项与偏差）→ Completion（更新 Tasks、文档与交付报告）。

**Verification 必须留档**：每个功能在 `docs/features/<feature>/verification.md` 记录验证结果，格式为逐条 AC 一行——`AC 编号 | 验证方式（测试名 / 手工步骤 / 命令）| 结果（通过 / 失败 / 例外）| 备注`。Phase B 发现的偏差登记到 `.ai/workflow.json` 的 `deviations`，`source` 写 `verification.md#AC-xxx`，把"哪个验收项没过"和"回流到哪份文档"连起来。`verification.md` 是执行记录，不列入必需文档、不计入文档偏离。

### 审批状态机

```text
draft → reviewing → approved → implementing → completed
```

状态由**人工**修改：批准后填写 `approvedAt`、`approvedBy`、`approvedCommit`。文档偏离批准版本时必须重新审批。

文档基线锁的是**规格与设计**：`docs/features/*/tasks.md` 的任务状态属于执行记录，随 Phase B 推进变化，不计入偏离（见 `project-baseline.json` 的 `excludeFromDrift`）；改动 `spec.md` / `design.md` 或项目级文档则必须重新审批基线。

开发前门禁（前两个是硬门禁，必须都过；后两个是巡检工具）：

```bash
node scripts/check-doc-baseline.js   # 必需文档、功能三件套、审批状态、批准版本一致性、提前写码
node scripts/check-workflow.js       # 编排结构、依赖顺序、偏差回流、功能目录与节点双向覆盖
node scripts/check-doc-structure.js  # 文档是否具备 .github/templates 声明的必填章节（起草期告警、批准后 Blocker）

node scripts/check-traceability.js   # 追踪链 BR → 需求 → 设计 → 任务 → AC，默认仅告警
node scripts/status.js               # 进度视图：每节点状态、谁该动、下一步
```

`check-doc-baseline.js` 受 `.ai/project-baseline.json` 配置：`sourceDirs` 指定允许出现业务代码的目录（默认 `src`），`orchestrationHash` 记录批准时的编排 hash（`npm run ai:workflow:hash` 生成），`excludeFromDrift` 排除不计入偏离的文档。

## 3. Agent 角色

| Agent | 职责 | 限制 |
| --- | --- | --- |
| `Product Spec Agent` | 理解目标、分析需求、确定范围、识别角色、梳理流程、领域建模、功能清单、验收标准 | 不生成源码、不擅自补充业务规则、不替用户批准需求 |
| `Architect Agent` | 设计架构、模块边界、数据模型、API，分析依赖与风险，记录 ADR | 不改已批准的需求、不生成业务功能代码、重要决策需人工确认 |
| `Developer Agent` | 按已批准的 Spec/Design/Tasks 顺序实施，生成代码与测试，更新任务状态，报告偏差 | 不改业务规则/架构、不做无关重构、发现设计问题先报告 |
| `Reviewer Agent` | 审查需求覆盖、架构一致性、代码质量、测试覆盖、实现偏差，输出审查报告 | 默认只读、不直接改业务代码、不替用户批准文档 |

定义见 `.github/agents/`，这 4 个是**角色模板**（`role`），文档级 Agent 契约见 §4。不同 Agent 可复用相同 Skills，但职责和权限不同。**人定义编排顺序，Agent 按 `handoffs` 流转，人只在确认点介入**，不设独立 Orchestrator Agent。

Skills 应跨项目复用，不含项目专属业务规则；优先复用 Spec Kit 原生命令，不重复实现其已有功能。自定义 Skill 的薄定义落在 `.github/skills/`；`.specify/memory/constitution.md` 仍由实际 Spec Kit 初始化提供，避免覆盖或重复创建其原生文件。

## 4. 文档级 Agent、会话与编排闭环

**每份文档由一个专业 Agent 通过多轮会话生成；Agent 自带多个 Skills；人定义编排顺序，Agent 按 handoffs 流转，人只在确认点介入。**

### 文档级 Agent

- `.github/agents/` 中 4 个 `*.agent.md` 是角色模板；文档级契约按文档类型定义（`overview`、`domain`、`system-architecture`、`coding-standards`、`testing-standards`、`feature-spec`、`feature-design`、`feature-tasks`、`adr`），功能级契约按 `<feature>` 实例化。
- 每份契约声明 `target-document`、`skills` 组合、`inputs`、`handoffs`；`dependsOn`、`doneCriteria`、`handoff` 在 `.ai/workflow.json` 中。契约是薄配置，共性能力沉淀到共享 Skill。
- `.github/skills/` 提供 9 个自定义 Skill，分两类：**流程类** `document-session`（所有 Agent 必备，多轮会话收敛与状态落盘）、`project-discovery`、`project-foundation`、`feature-specification`、`documentation-audit`；**手艺类** `requirement-interrogation`（需求逼问 / grill-me：角色权限、状态边界、口径、失败路径）、`ui-design`（界面与交互落文档：状态矩阵、交互约定、可访问性）、`api-contract-design`（端点、字段、错误码枚举、幂等、分页、版本兼容）、`test-design`（从 AC 反推用例、分层、状态机覆盖、并发幂等）。**自定义 Skill 落薄定义；Spec Kit 原生命令仍不造文件**，在契约中以 `speckit-commands` 引用。

### 多轮会话

- 一份文档对应一个节点 id 与一份 `.ai/sessions/<node>.json`；状态机 `not-started → in-session → awaiting-approval → finalized`，偏差回流时 `reopened`。
- 每轮会话：恢复状态 → 对照 `doneCriteria` 提问澄清 → 写草稿 → 落盘（`round`、`openQuestions`、`drafts`）→ 确认点由人审阅 → 定稿 → `handoff`。
- 状态迁移走 `npm run ai:session -- <node>`（`--ask` / `--resolve` / `--draft` / `--ready` / `--finalize` / `--reopen`），不手写 `.ai/sessions/*.json`；`confirmedBy` 只能由 `--finalize --as` 从命令行给出，Agent 不得自行定稿。
- 会话必须有实证：`awaiting-approval` / `finalized` 要求 `round ≥ 1` 且 `drafts` 非空，手写状态过不了 `check-workflow.js`。
- Agent 只写自己节点的文档与会话文件，不跨节点覆盖；`dependsOn` 未 `finalized` 不得启动。

### 编排与闭环

- `.ai/workflow.json` 是编排清单：`nodes`（文档 / Agent / Skills / 依赖 / 交接 / 完成标准）、`onDemandNodes`（ADR、文档审查）、`confirmationPoints`、`closedLoop`、`deviations`。
- 确认点由人介入：审核文档与会话状态 → 把 `.ai/project-baseline.json` 置为 `approved`。

### 人只需在三个点出现

理想的协作形态是「人给想法，其余交给 Agent，人在关键判断点落一票」。`workflow.confirmationMode` 决定 Phase A 内部怎么确认：

| 模式 | Phase A 过程 | 人出现次数 |
| --- | --- | --- |
| `per-node` | 每份文档跑完都停下，人逐个审阅定稿 | 文档数 + 1 |
| `batch` | 节点连续跑，全部到 `awaiting-approval` 后汇总一次 | **1** |

`batch` 模式下的三个确认点，其余全部自动流转：

1. **立项范围**——把想法说清（Who / 要解决什么 / 明确不做什么），可在一轮对话里完成，落进 `overview.md`。
2. **`npm run ai:approve`**——一次批准整条 Phase A。脚本会拒绝：还有节点没跑到 `awaiting-approval`、有未解决 `openQuestions`、门禁有 Blocker、文档仍有占位。批准即记录 `approvedBy / approvedAt / approvedCommit / orchestrationHash`，并把全部节点置 `finalized`。
3. **上线验收**——Phase B 由 Developer Agent 按 `tasks.md` 连续实施、自跑门禁与测试，偏差自动登记并回流；人只看交付成果与 `verification.md` 的最终结论。

不支持「Agent 自己批准」：`finalized` 必须有 `confirmedBy / confirmedAt / finalizedCommit`，`approve.js` 用的是人给的 `--as` 或 git 用户名，脚本不会自己发明一个批准人。
- **Phase A 内的返工**：`documentation-audit` 判 Blocker 时，按审查报告把问题文档的会话置 `reopened` 修订，修订后重跑审查。此时基线仍是 `draft` / `reviewing`，不涉及"重新审批"（详见 `.ai/workflow.json` 的 `closedLoop.phaseATrigger`）。Phase A 的返工不登记到 `deviations`——`deviations` 只记 Phase B 中"实现与已批准文档不符"。
- **闭环**：Phase B Verification 发现偏差时不直接改代码打补丁，而是在 `deviations` 登记并回流到 `closedLoop.routes` 指定的文档节点，会话置 `reopened` 修订；下游节点重新确认；文档偏离批准版本则重新审批基线；偏差 `resolved` 且会话 `finalized` 后才允许 `/speckit-converge` 重新实施。
- `check-workflow.js` 对跳过依赖、节点/会话不一致、偏差未回流、上游重开而下游仍 `finalized` 报 Blocker。

## 5. 功能开发流程

按 `spec.md`（做什么）→ `design.md`（怎么做）→ `tasks.md`（拆任务）→ `src/`（实现）的顺序推进。
需求变更先更新 `spec.md`，再同步 `design.md` 与 `tasks.md`；不要直接改代码绕过文档。

### 信息维护边界（同一项规则只在一个地方维护）

| 信息 | 维护位置 |
| --- | --- |
| 项目目标、背景、范围、术语、功能清单 | `docs/project/overview.md` |
| 业务实体与关系、业务规则、状态流转 | `docs/project/domain.md` |
| 系统整体架构、技术选型、代码目录约定、数据架构、通用约束 | `docs/architecture/system-architecture.md` |
| 编码、API 与测试规范 | `docs/standards/` |
| 重要架构决策（背景、方案、决策、影响） | `docs/decisions/ADR-XXX-*.md` |
| 具体功能需求与验收标准 | `docs/features/<feature>/spec.md` |
| 功能技术方案（具体接口、处理流程、实现细节） | `docs/features/<feature>/design.md` |
| 功能开发任务 | `docs/features/<feature>/tasks.md` |
| AI 工作规则与角色定义 | `AGENTS.md`、`.github/agents/`、`.github/copilot-instructions.md` |
| 文档级 Agent 契约与 Skill 组合 | `.github/agents/`、`.github/skills/`、`.ai/workflow.json` |
| 每类文档的章节结构（必填章节） | `.github/templates/` |
| 多轮会话状态（轮次、待澄清、草稿、确认） | `.ai/sessions/<node>.json` |
| 编排依赖、确认点、偏差回流 | `.ai/workflow.json` |
| 文档审批状态与基线 | `.ai/project-baseline.json` |
| 项目不可违反的原则 | `.specify/memory/constitution.md`（由 Spec Kit 初始化） |

**不要把所有内容都写进项目级文档**：架构文档只描述整体架构与通用约束，某功能的具体接口、数据处理流程和实现细节应放在该功能的 `design.md`。

### 需求追踪机制

| 编号 | 含义 |
| --- | --- |
| `BR-xxx` | 业务规则（`domain.md`） |
| `<FEATURE>-xxx` | 功能需求，如 `UM-001`、`OM-001`（`spec.md`；框架通用写法为 `FR-xxx`） |
| `AC-xxx` | 验收标准（`spec.md`） |
| `T-<FEATURE>-xxx` | 实施任务（`tasks.md`） |

追踪链：**需求 → 设计落点 → 任务 → `src/` 代码 → 验证方式**。
每个重要需求都能找到对应设计，每个设计都能找到对应实施任务，每个重要验收标准都能找到验证方式；代码偏离设计时必须报告，需求变化时同步更新文档。

### 推荐文档编写顺序

overview → scope → glossary → domain model → business rules → technology stack → system architecture → project structure → data architecture → standards → constitution → 逐功能规格。
顺序为推荐，可渐进补齐，不要求一次性完成。机器可读的编排顺序（含依赖与交接）以 `.ai/workflow.json` 的 `nodes` 为准。

## 6. 约束

- 遵守 `docs/standards/` 中的编码与测试规范，新增代码需配套测试。
- 重要技术决策（选型、架构调整、引入新依赖）需新增 `docs/decisions/ADR-XXX-*.md`，说明背景、决策与后果，不得只在代码或提交信息中记录；重要决策需人工确认。
- 代码变更后同步更新正式文档，保持文档一致性。
- 偏差回流遵循 `.ai/workflow.json` 的 `closedLoop`：先重开对应文档会话修订并重新批准，再改代码；不得绕过编排直接打补丁。
- 不修改与本任务无关的文档或代码；改动保持最小范围。
- `docs/` 中的占位内容（"待补充"）仅在被明确要求时替换为真实内容，不要臆造业务规则。
- 本地脚本和 Agent 指令不是完整的权限隔离机制；防止绕过还需 GitHub Actions 必需检查、受保护分支、PR 审批及必要的工作区权限隔离。
