# 会话状态目录

每份文档对应一个节点（`.ai/workflow.json` 的 `nodes[].id`），状态写在 `<node>.json`。**一个 Agent 会话只写自己节点的文件**，避免多轮会话并发时互相覆盖。

## 字段

| 字段 | 含义 |
| --- | --- |
| `node` | 编排清单中的节点 id，必须与文件名一致 |
| `document` | 目标文档路径，必须与编排清单一致 |
| `status` | 见下方状态机 |
| `round` | 已完成的会话轮次 |
| `openQuestions` | 待澄清问题；非空时不得定稿 |
| `drafts` | 每轮草稿记录 `{ round, summary, commit? }` |
| `confirmedBy` / `confirmedAt` | 人工确认者与确认时间 |
| `finalizedCommit` | 定稿对应的提交 |

## 状态机

```text
not-started → in-session → awaiting-approval → finalized
                  ↑                                  │
                  └────────── reopened ←─────────────┘  （偏差回流）
```

- `not-started`：节点未启动。
- `in-session`：多轮会话进行中，每轮结束落盘（见 `document-session` Skill）。
- `awaiting-approval`：`doneCriteria` 满足、`openQuestions` 为空，等待人在确认点审阅。
- `finalized`：人已确认，可作为下游节点依赖与 Phase A 审查依据。
- `reopened`：Phase B 发现偏差，按 `.ai/workflow.json` 的 `closedLoop.routes` 回流，重开会话修订后再回到 `finalized`。

## 与编排、门禁的关系

- 编排清单定义依赖 `dependsOn` 与交接 `handoff`；Agent 按 `handoffs` 流转，人只在 `confirmationPoints` 介入。
- `scripts/check-workflow.js` 校验节点/会话一致性、依赖顺序、偏差回流。
- `scripts/check-doc-baseline.js` 校验文档齐全与审批状态；两者都通过才允许进入 Phase B。

会话本身由 Copilot / Agent 运行时承载；这里只保存**可恢复、可审核、可编排的状态**。
