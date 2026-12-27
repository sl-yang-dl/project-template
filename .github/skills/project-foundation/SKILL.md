---
name: project-foundation
description: 建立项目级基础文档：领域模型、业务规则、系统架构、模块边界、数据模型、API 规范、编码与测试规范。
---

# Project Foundation

## 何时使用

由 `domain`、`system-architecture`、`coding-standards`、`testing-standards`、`*.design`、`adr` 等文档级 Agent 组合使用。

## 工作步骤

1. 建立业务领域模型，定义业务规则（`BR-xxx`）与状态流转。
2. 设计系统架构，定义模块边界与依赖方向。
3. 设计数据模型与 API 规范，保证二者一致。
4. 定义代码目录约定、编码规范与测试规范。
5. 分析技术风险；重要技术决策交由人工确认后写入 ADR。

## 输出落点

| 通用产出 | 本模板 |
| --- | --- |
| domain-model.md / business-rules.md | `docs/project/domain.md` |
| system-architecture.md / project-structure.md / data-model.md / api-design.md | `docs/architecture/system-architecture.md` |
| coding-standards.md / api-standards.md / testing-standards.md | `docs/standards/` |
| Technical Design | `docs/features/<feature>/design.md` |
| ADR | `docs/decisions/ADR-XXX-*.md` |

## 约束

- 不擅自修改已批准的业务需求，不生成业务功能代码。
- 架构文档只写整体架构与通用约束；功能的具体接口与处理流程放 `design.md`。
- 重要技术决策需人工确认，不得自行拍板。
