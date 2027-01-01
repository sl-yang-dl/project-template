# project-template

**把「和 AI 聊天直接生成代码」换成「想法 → 文档 → 人工批准 → 代码」的模板仓库。**

> **读者**：第一次接触这套流程的人，5 分钟决定要不要用。术语（节点 / 会话 / 基线 / 回流）见 [GLOSSARY.md](GLOSSARY.md)。
>
> 流程规则的唯一权威是 [AGENTS.md](AGENTS.md)；本文件只讲怎么用。操作步骤与常见 Blocker 见 [USAGE.md](USAGE.md)。

## 这是什么

一个可复用的项目起点：AI 先把需求、设计、任务写成文档，你批准后 AI 再严格按文档生成代码与测试。门禁脚本会把「文档没批准就写代码」「会话自己批准自己」「跳过依赖定稿」判成 Blocker 并返回退出码 1。

三条不让步的规则：

- **先定义、再设计、后编码**。文档审核通过之前，不进入代码实施阶段。
- **关键业务规则和技术决策由人确认**。需求不明确时 AI 必须提问，不猜测。
- **全程可追踪**。需求 → 设计落点 → 任务 → 代码 → 验证方式，编号要闭合。

## 快速开始

### 起一个新项目

```bash
node scripts/init-project.js --name "项目名" --features a,b --dir ../my-project
cd ../my-project
npm run ai:status
```

生成骨架：门禁脚本、规则、Agent 契约、`docs/` 章节结构、节点与会话（基础 5 + 功能数 × 3）、`draft` 基线。**不复制示例业务文档**，编号由各节点会话按真实需求写。

### 日常命令

| 命令 | 用途 |
| --- | --- |
| `npm run ai:status` | 现在到哪了、下一步该谁动 |
| `npm run ai:check` | 两个硬门禁（要求基线已批准） |
| `npm run ai:check:ci` | 同上，但 `draft` 下不因「未批准」失败 |
| `npm run ai:trace` | 追踪链断链清单（默认仅告警） |
| `npm run ai:structure` | 文档是否具备结构模板声明的必填章节 |
| `npm run ai:test` | 门禁脚本自测（24 条） |
| `npm run ai:session -- <node> --prompt` | 输出本轮开场 prompt（`--prompt/--ask/--draft/--ready/--finalize`） |
| `npm run ai:approve -- --as "你的名字"` | Phase A 收口：一次定稿全部节点并批准基线 |
| `npm run ai:sync -- --all ..` | 检查派生项目与模板是否漂移 |

## 开发流程

```text
Phase A（只写文档）  发现 → 领域 → 架构 → 规范 → 逐功能 spec/design/tasks → 文档审查
                     ↓ 人批准基线（status: approved）
Phase B（写代码）    按 tasks 实施 → 测试 → 逐条 AC 验证 → 偏差回流 → 交付
```

状态机 `draft → reviewing → approved → implementing → completed`，由人修改。

发现实现与文档不一致时**不要直接改代码**：先在 `.ai/workflow.json` 的 `deviations` 登记，回流到对应文档节点重开修订，重新确认后再实施。

## 该看哪个文件

| 想知道 | 看 |
| --- | --- |
| 术语到底指什么（节点 / 会话 / 基线 / 偏差） | [GLOSSARY.md](GLOSSARY.md) |
| 流程规则（唯一权威） | [AGENTS.md](AGENTS.md) |
| 具体操作、命令、高频 Blocker | [USAGE.md](USAGE.md) |
| 节点、依赖、交接、偏差回流 | `.ai/workflow.json` |
| 审批状态与必需文档清单 | `.ai/project-baseline.json` |
| 每份文档的会话进度 | `.ai/sessions/<node>.json` |
| 谁负责写哪份文档 | `.github/agents/` |
| 可复用的工作方法 | `.github/skills/` |
| 项目目标、业务规则、架构、规范 | `docs/` |
| 已知缺口与改进记录 | [IMPROVEMENTS.md](IMPROVEMENTS.md) |

## 关于本仓库自身

- 它是**模板**（`package.json` 里 `template: true`）。`docs/` 下那套「小型电商下单系统」是填好的**示例样本**，演示合格文档的密度与追踪链，不是交付物。
- 示例的 11 个会话停在 `awaiting-approval`，所以 `npm run ai:approve -- --dry-run` 能直接看到一次批量批准要定稿哪些节点——这是模板对自身流程的自证。
- 示例基线刻意保持 `draft`，所以主干门禁对本仓库放行 draft；`init` 生成的派生项目不带该标记，走严格版。注意 `template: true` 是**仓库自声明**字段，不构成安全边界。
- `src/` 目前只有占位 README：基线批准前，这里不得出现业务源代码。

## 参考

- Spec Kit: https://github.com/github/spec-kit
- VS Code Custom Agents: https://code.visualstudio.com/docs/copilot/customization/custom-agents
- VS Code Agent Skills: https://code.visualstudio.com/docs/copilot/customization/agent-skills
- 设计依据（历史，不再更新）：[FRAMEWORK.md](FRAMEWORK.md)
