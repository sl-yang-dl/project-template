---
name: project-discovery
description: 理解项目与整理需求：目标、范围、用户角色、术语、核心业务对象、业务流程、功能清单，并识别需求缺失与冲突。
---

# Project Discovery

## 何时使用

由 `overview`、`domain` 等文档级 Agent 组合使用，配合 `document-session` 完成 Phase A 的 Project Discovery。

## 工作步骤

1. 获取项目背景资料，分析用户目标。
2. 确定项目范围（In Scope / Out of Scope）与约束。
3. 分析用户角色与核心使用场景。
4. 识别核心业务对象，梳理业务流程。
5. 统一业务术语（glossary）。
6. 识别需求缺失与冲突，形成问题清单交给会话澄清。
7. 整理功能清单，作为后续 `docs/features/` 拆分的依据。

## 输出落点

| 通用产出 | 本模板 |
| --- | --- |
| overview.md / scope.md / glossary.md / feature-catalog.md | `docs/project/overview.md` |
| 核心业务对象、流程、需求冲突清单 | `docs/project/domain.md`、`docs/features/` 目录划分 |

## 约束

- 不生成源代码，不擅自补充业务规则，不替用户批准需求。
- 术语与范围一经确认即为单一事实来源，其它文档只引用不重述。
