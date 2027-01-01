# 术语表

> 读者：第一次接触这套流程的人（10 分钟）；Agent 遇到歧义时也可对照。
> 只解释流程自身的词，业务术语在各项目的 `docs/project/overview.md` 里维护。

## 核心概念

| 术语 | 一句话定义 | 容易误解成 |
| --- | --- | --- |
| **节点**（node） | 一份文档 + 一个 Agent 契约 + 一份会话状态 + 若干依赖边 | 开发任务。任务在 `tasks.md` 的 `T-xxx`，节点是"写某份文档"这件事 |
| **会话**（session） | `.ai/sessions/<node>.json` 里的状态记录：写到第几轮、还有什么没问清 | 和 AI 的聊天记录。聊过什么不落盘，只落状态与草稿摘要 |
| **草稿**（draft） | 每轮会话结束时的一句话结论，带轮次 | 文档本身。文档在 `docs/`，草稿是它的版本摘要 |
| **定稿**（finalized） | 人确认后，该文档可作为下游节点的依赖 | 代码写完了。它只表示文档被确认 |
| **确认点**（confirmation point） | 必须由人介入的时刻：每份文档定稿、整条基线批准 | "AI 问我一下就算确认"。确认要留下 `confirmedBy` / 时间 / 提交 |
| **文档基线**（baseline） | `.ai/project-baseline.json` 的审批状态与 `approvedCommit` | git tag 或分支。它锁的是"批准了哪一版文档" |
| **门禁**（gate） | 会返回退出码的检查脚本，`Blocker` 即退出码 1 | 建议清单。门禁失败等于禁止进入下一步 |
| **偏差**（deviation） | Phase B 发现"实现与已批准文档不符" | 代码 bug。bug 直接修；偏差要先改文档 |
| **回流**（reopen） | 把对应文档节点置 `reopened`，修订后重走确认点 | 回滚代码。回流改的是文档 |
| **闭环**（closed loop） | 偏差 → 回流文档 → 修订 → 重新确认 → 重新实施 | 一次性修复。闭环要求每一步都留痕 |
| **追踪链** | `BR-xxx` → 需求编号 → 设计落点 → `T-xxx` → `AC-xxx` 的编号闭合 | 需求文档目录。它是编号之间的引用关系 |
| **会话实证** | `round ≥ 1` 且 `drafts` 非空，证明会话真的开过 | 手写状态。没跑过会话却写成"待确认"会被门禁拦 |
| **派生项目** | 用 `init-project.js` 从本模板生成的项目 | 模板分支。派生项目不带 `template: true`，走严格门禁 |

## 编号前缀

| 前缀 | 含义 | 维护位置 |
| --- | --- | --- |
| `BR-xxx` | 业务规则 | `docs/project/domain.md` |
| `<FEATURE>-xxx` | 功能需求（如 `OM-001`） | `docs/features/<f>/spec.md` |
| `AC-xxx` | 验收标准 | `docs/features/<f>/spec.md` |
| `T-<FEATURE>-xxx` | 实施任务 | `docs/features/<f>/tasks.md` |
| `ADR-xxx` | 架构决策 | `docs/decisions/` |
| `DEV-*` | 偏差 | `.ai/workflow.json` 的 `deviations` |

## 三类结论

| 结论 | 含义 | 该怎么做 |
| --- | --- | --- |
| `Pass` | 没有阻断项 | 继续 |
| `Warning` | 不阻断，但有需要人确认的地方 | 看完再决定 |
| `Blocker` | 退出码 1 | 必须修，禁止进入下一步 |

## 两类 Skill

- **流程类**：怎么开会话、怎么写文档、怎么审查（`document-session`、`project-discovery`、`project-foundation`、`feature-specification`、`documentation-audit`）。
- **手艺类**：需求怎么逼问、界面怎么设计、接口契约怎么定、测试怎么设计（`requirement-interrogation`、`ui-design`、`api-contract-design`、`test-design`）。

## 最常被混用的三对词

1. **节点 vs 任务**：节点是"写一份文档"，任务在 `tasks.md`；一个节点会产出多个任务。
2. **会话 vs 聊天**：会话是状态文件，不含对话内容；换一个 AI 也能接着干，靠的就是它。
3. **基线 vs 提交**：基线记录"批准了哪个提交的文档"，提交本身只是代码历史的节点。
