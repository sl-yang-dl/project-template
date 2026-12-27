# project-template

文档驱动的项目脚手架模板，配套 `FRAMEWORK.md` 描述的 AI 开发框架（Agent + Skills + Spec Kit）。

**核心理念：我定义目标和规则，AI 编写文档和生成代码，我负责审核和验收。**
**核心原则：先定义、再设计、后编码。文档审核通过之前，不允许进入代码实施阶段。**

`docs/` 回答"项目是什么、怎么设计、遵循什么规范、每个功能怎么做、为什么这样决策"，`src/` 存放实现代码。

## 目录结构

```
project/
├── README.md                            # 项目入口与目录说明
├── AGENTS.md                            # Agent 工作入口：流程、规则、文档边界
├── FRAMEWORK.md                         # [元文档] 模板的设计依据，使用方可忽略
├── .github/
│   └── agents/
│       ├── product-spec.agent.md        # Product Spec Agent
│       ├── architect.agent.md           # Architect Agent
│       ├── developer.agent.md           # Developer Agent
│       └── reviewer.agent.md            # Reviewer Agent
├── .ai/
│   └── project-baseline.json            # 文档审批状态与必需文档清单
├── scripts/
│   └── check-doc-baseline.js            # Quality Gate：文档基线检查
├── docs/
│   ├── project/                         # 项目是什么
│   │   ├── overview.md                  # 项目概述
│   │   └── domain.md                    # 业务领域与业务规则
│   ├── architecture/                    # 系统怎么设计
│   │   └── system-architecture.md       # 系统架构
│   ├── standards/                       # 开发必须遵循什么规范
│   │   ├── coding-standards.md          # 编码规范
│   │   └── testing-standards.md         # 测试规范
│   ├── features/                        # 每个功能的独立定义
│   │   ├── user-management/
│   │   │   ├── spec.md                  # 功能需求
│   │   │   ├── design.md                # 功能技术设计
│   │   │   └── tasks.md                 # 实施任务
│   │   └── order-management/
│   │       ├── spec.md
│   │       ├── design.md
│   │       └── tasks.md
│   └── decisions/                       # 重要技术决策
│       ├── ADR-001-database.md
│       └── ADR-002-authentication.md
└── src/                                 # 源代码
```

说明：`docs/` 是项目级知识与设计，`docs/features/` 是功能级规格与实施计划，`.github/agents/` 定义 AI 角色，`.ai/` 记录工作流状态，`scripts/` 提供质量检查工具。`FRAMEWORK.md` 只描述这套模板的设计依据，不属于使用方需要填写的业务文档。

## 两阶段工作流

### Phase A：Documentation First（不允许生成业务源代码）

1. **Project Discovery** — 明确目标、范围、术语、功能清单。
2. **Project Foundation** — 建立领域模型、业务规则、系统架构、代码目录约定、编码与测试规范。
3. **Feature Specification** — 逐功能按 `spec.md → design.md → tasks.md` 编写。
4. **Documentation Audit** — 审查一致性、完整性、可实施性，消除全部 Blocker。
5. **Human Approval** — 人工审核批准，建立文档基线版本。

### Phase B：Code Implementation（仅 Phase A 批准后可开始）

按 Tasks 顺序实施 → 生成代码与测试 → 验证 FR/AC 覆盖与架构一致性 → 处理偏差 → 更新 Tasks 与文档。

## 使用方式

1. 先读 `AGENTS.md`；再读 `docs/project/overview.md` 和 `docs/project/domain.md`，明确项目边界与业务规则。
2. 读 `docs/architecture/system-architecture.md` 与 `docs/standards/`，了解设计与约束。
3. 新增功能时，在 `docs/features/<feature-name>/` 下按 `spec.md → design.md → tasks.md` 顺序补齐文档。
4. 重要技术决策在 `docs/decisions/` 新增 ADR（编号递增）。
5. 开发前执行门禁检查：

   ```bash
   node scripts/check-doc-baseline.js
   # 使用 npm 的项目可配置：npm run ai:docs:check
   ```

   出现 Blocker 时不得开始业务代码实施。
6. 人工批准后由人更新 `.ai/project-baseline.json`：`status` 置为 `approved`，填写 `approvedAt`、`approvedBy`、`approvedCommit`；随后把实现代码写入 `src/`。

审批状态机：`draft → reviewing → approved → implementing → completed`

> 当前所有文档为模板占位内容（标记"待补充"），基线状态为 `draft`，使用前请替换为项目实际内容并完成审批。

## 参考

- 框架设计依据：`FRAMEWORK.md`
- Agent 角色定义：`.github/agents/`
- Spec Kit: https://github.com/github/spec-kit
