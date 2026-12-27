# AGENTS.md

本仓库面向 AI Agent 与人类协作者的共同约定。

## 开始工作前

- 先阅读 `README.md`，再读 `docs/project/overview.md`、`docs/project/domain.md`。
- 涉及代码改动时，必须阅读 `docs/architecture/system-architecture.md`、`docs/standards/coding-standards.md`、`docs/standards/testing-standards.md`，以及对应功能的 `docs/features/<feature>/` 下三份文档。
- 遇到文档与代码不一致，先指出差异，不要静默按代码行事。

## 功能开发流程

按 `spec.md`（做什么）→ `design.md`（怎么做）→ `tasks.md`（拆任务）→ `src/`（实现）的顺序推进。
需求变更先更新 `spec.md`，再同步 `design.md` 与 `tasks.md`；不要直接改代码绕过文档。

## 约束

- 遵守 `docs/standards/` 中的编码与测试规范，新增代码需配套测试。
- 重要技术决策（选型、架构调整、引入新依赖）需新增 `docs/decisions/ADR-XXX-*.md`，说明背景、决策与后果，不得只在代码或提交信息中记录。
- 不修改与本任务无关的文档或代码；改动保持最小范围。
- `docs/` 中的占位内容（"待补充"）仅在被明确要求时替换为真实内容，不要臆造业务规则。
