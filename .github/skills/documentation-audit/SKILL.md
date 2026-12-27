---
name: documentation-audit
description: 审查项目文档是否足以指导 AI 开发，输出 Pass / Warning / Blocker 结论与 documentation-review.md。
---

# Documentation Audit

## 何时使用

Phase A 收口节点（Reviewer Agent），以及闭环回流后重新批准前。

## 检查内容

- 项目目标、范围、功能清单是否明确。
- 业务规则是否明确且编号可引用。
- 每个功能是否都有 Spec / Design / Tasks。
- 重要需求是否都有 AC 验收标准。
- 架构设计是否覆盖需求；数据模型与 API 描述是否一致。
- Tasks 是否覆盖设计；需求、设计、任务、代码、测试的追踪链是否完整。
- 是否存在未解决的关键问题或未 `finalized` 的会话。
- 文档是否偏离批准版本，偏差是否已按 `closedLoop` 回流。

## 输出

`documentation-review.md`（审查报告），结论三选一：

| 结论 | 含义 |
| --- | --- |
| Pass | 可进入人工批准与 Phase B |
| Warning | 不阻断，但需人工确认 |
| **Blocker** | 必须解决，**禁止开始开发** |

同时可运行机械检查：`node scripts/check-doc-baseline.js`、`node scripts/check-workflow.js`。

## 约束

- 默认只读，不直接修改业务代码，不替用户批准项目文档。
- 审查结果只指出问题与依据，修订由对应文档级 Agent 重开会话完成。
