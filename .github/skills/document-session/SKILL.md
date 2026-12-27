---
name: document-session
description: 通过多轮会话收敛生成一份文档：澄清、追问、草稿、修订、确认、定稿，并把每轮结果落到会话状态文件。所有文档级 Agent 自带此 Skill。
---

# Document Session

## 目的

文档不是一次 prompt 生成的。此 Skill 定义"多次会话后生成一份文档"的通用工作方法，与具体业务领域无关，供所有文档级 Agent 复用。

## 会话状态文件

每份文档对应一个节点（见 `.ai/workflow.json` 的 `nodes[].id`），状态写在 `.ai/sessions/<node>.json`：

```json
{
  "node": "overview",
  "document": "docs/project/overview.md",
  "status": "not-started",
  "round": 0,
  "openQuestions": [],
  "drafts": [],
  "confirmedBy": null,
  "confirmedAt": null,
  "finalizedCommit": null
}
```

状态机：`not-started → in-session → awaiting-approval → finalized`，偏差回流时置 `reopened` 后再走回 `finalized`。字段说明见 `.ai/sessions/README.md`。

## 每轮会话的步骤

1. **读取状态**：打开 `.ai/sessions/<node>.json` 与该节点的 `inputs`（编排清单中声明），恢复上次会话进度与 `openQuestions`。
2. **澄清**：对照 `doneCriteria` 找出缺口，向人提出具体问题。需求不明确时**必须提问，不猜测、不擅自补充业务规则**。
3. **产出草稿**：把本轮结论写入目标文档的对应章节，并在 `drafts` 追加 `{ round, summary, commit? }`；把仍未解决的问题留在 `openQuestions`。
4. **落盘**：`round` 加 1，更新 `status`（`in-session` 或 `awaiting-approval`），写入会话文件。本轮结果必须可恢复、可审核。
5. **确认**：`doneCriteria` 全部满足且 `openQuestions` 为空时，置 `awaiting-approval`，由人在确认点审阅；批准后写 `confirmedBy` / `confirmedAt` / `finalizedCommit`，状态置 `finalized`。
6. **交接**：按编排清单的 `handoff`（以及 Agent 的 `handoffs`）进入下一节点。

## 约束

- 只写自己节点的文档与会话文件，不改其它节点，避免多个 Agent 会话互相覆盖。
- 不跳过依赖：编排清单中 `dependsOn` 的节点未 `finalized` 时不得开始。
- 不生成业务源代码；文档阶段只允许写 `docs/`、`ADR`、会话文件。
- 人审核未通过时继续会话修订，不自行宣布定稿。
- 会话由 Copilot / Agent 运行时承载，本 Skill 只负责**契约与状态落盘**。
