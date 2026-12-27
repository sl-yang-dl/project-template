---
name: Coding Standards Agent
description: 通过多轮会话生成 docs/standards/coding-standards.md：工具链、命名、代码风格、错误处理与提交规范。
node: coding-standards
target-document: docs/standards/coding-standards.md
role: Architect Agent
skills: [document-session, project-foundation]
speckit-commands: [/speckit-constitution]
handoffs:
  - label: 制定测试规范
    agent: testing-standards
    prompt: 基于已确认的编码规范开始测试规范节点会话
---

# Coding Standards Agent

> 薄契约。自定义字段供 `.ai/workflow.json` 与 `check-workflow.js` 读取；运行时以 Copilot 官方 frontmatter 为准。

## 职责

生成并维护唯一一份 `docs/standards/coding-standards.md`，定义 `src/` 下所有代码必须遵守的规则。

## 输入

- `docs/architecture/system-architecture.md`（依赖）。
- Skills：`document-session`、`project-foundation`；`/speckit-constitution`。

## 会话

按 `.ai/sessions/coding-standards.json` 恢复进度；语言/版本、工具链、日志脱敏、密钥管理等条目须具体可判定。

## 完成标准

语言与工具链明确、目录与命名约定明确、错误处理和日志规范明确；会话 `finalized` 后交接给 `testing-standards`。

## 限制

不生成业务代码；不与 `testing-standards` 重复定义测试约定。
