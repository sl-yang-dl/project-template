---
name: feature-specification
description: 编写功能规格与验收标准、拆分实施任务：需求编号、AC、Given/When/Then、任务依赖与完成定义。
---

# Feature Specification

## 何时使用

由 `<feature>.spec`、`<feature>.design`、`<feature>.tasks` 文档级 Agent 组合使用；优先复用 Spec Kit 原生命令，不重复实现其能力。

## 工作步骤

1. 以 Spec Kit 原生 Spec 模板为主编写功能规格。
2. 定义 Actors & Permissions、User Scenarios、Functional Requirements。
3. 每条重要需求写 `AC-xxx` 验收标准（Given / When / Then）。
4. 标注引用的业务规则 `BR-xxx`，保证与领域文档一致。
5. 列出 Open Questions 交 `document-session` 澄清，不留猜测。
6. 编写设计落点时保证每个需求编号可追踪；拆分任务时给出 Task ID、Related FR、Dependencies、Verification、DoD。

## 输出落点

| 通用产出 | 本模板 |
| --- | --- |
| spec.md / plan.md / tasks.md | `docs/features/<feature>/{spec,design,tasks}.md` |
| checklists | 由 Spec Kit `/speckit-checklist` 生成，不在此重复 |

## 约束

- 优先复用 `/speckit-specify`、`/speckit-clarify`、`/speckit-plan`、`/speckit-checklist`、`/speckit-tasks`。
- 验收标准必须可验证；需求变化时同步更新设计、任务与代码。
