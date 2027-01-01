# 怎么用这套模板

> 规则权威仍是 [`AGENTS.md`](AGENTS.md)，本文件只回答"具体怎么操作"。
> 已在多个真实项目中验证：从零起草（Phase A）、批准后实施（Phase B）、偏差回流三类路径都跑过。

> **读者**：人（操作手册），AI 不需要读。建议路径：起新项目看 §2 → 日常只知道命令看 §4 → 遇到偏差看 §5；术语不懂查 [`GLOSSARY.md`](GLOSSARY.md)。

## 0. 先分清四个文件，各自管一件事

| 文件 | 管什么 | 谁改 | 改了会怎样 |
| --- | --- | --- | --- |
| `AGENTS.md` | 流程规则（唯一权威） | 人 | 改流程只改这一处 |
| `.ai/workflow.json` | 编排：节点、依赖、交接、确认点、闭环、偏差登记 | 人（Agent 可起草） | `check-workflow.js` 校验结构 |
| `.ai/project-baseline.json` | 审批状态 + 必需文档清单 + 偏离排除项 | **只能人改** | `check-doc-baseline.js` 校验 |
| `.ai/sessions/<node>.json` | 每份文档的多轮会话状态 | Agent 写，人填确认字段 | 决定节点能否被下游依赖 |

一句话记法：**写什么看 `docs/`，按什么顺序看 `workflow.json`，能不能开工看 `baseline.json`，做到哪一步看 `sessions/`。**

## 1. 三种用法，先选路径

- **路径 A：起一个新项目** → 见 §2。适合从想法开始的空白项目。
- **路径 B：已有代码的项目接入这套流程** → 见 §3。适合代码已存在、想补文档基线的项目。
- **路径 C：只想让 AI 按这套规矩干活，不建仓** → 把 `AGENTS.md` 给 AI 当系统规则读，跳过门禁脚本。此时流程靠自觉，没有机械约束。

## 2. 路径 A：从模板起新项目

### Step 0 一条命令生成骨架（推荐）

```bash
cd project-template
node scripts/init-project.js --name "Daily Practice" \
  --features practice-core,monetization,offline-pwa,seo-landing \
  --dir ../my-project --source-dirs src
```

它会：复制门禁脚本 / `AGENTS.md` / `.github/`、按 `--features` 生成 `workflow.json` 的 nodes 与同名会话文件、生成 docs 骨架（含每功能三件套，只给章节结构、不预置需求/AC/任务编号——内容由各节点会话写）、生成 `draft` 基线、写 `package.json` 与 `README.md`；**不复制示例业务文档**。生成完直接 `cd` 过去跑 `npm run ai:status` 即可。

### Step 1 手工建仓（不用 init 时）

GitHub 上 "Use this template"，或：

```bash
git clone <模板仓库> my-project && cd my-project
rm -rf .git && git init
```

### Step 2 清掉示例工程（这一步最容易漏）

模板带一套填好的示例——「小型电商下单系统」。**新项目必须删干净，否则门禁会拿示例的文档当你的必需文档**：

```bash
# 删示例功能三件套
rm -rf docs/features/user-management docs/features/order-management
# 删示例 ADR
rm -rf docs/decisions/ADR-*.md
# 删示例会话文件（保留 README.md）
find .ai/sessions -name '*.json' -delete
# 清空 src（示例里只有占位 README 时可保留）
```

保留 `docs/project/overview.md`、`docs/project/domain.md`、`docs/architecture/system-architecture.md`、`docs/standards/*.md` 的**结构**，把内容换成你的项目。

### Step 3 改五处，缺一处门禁就报 Blocker

1. **`docs/project/overview.md`**：目标、范围、术语、功能清单。
2. **`docs/project/domain.md`**：`BR-xxx` 业务规则、状态流转。
3. **`docs/architecture/system-architecture.md`** + **`docs/standards/`**：技术栈、分层、测试门槛。
4. **`.ai/workflow.json` 的 `nodes`**：模板里示例功能的 6 个节点要替换成你的 `<feature>.spec / .design / .tasks`。**节点 id 决定会话文件名**，改完必须同步建 `.ai/sessions/<node>.json`（内容抄 `overview.json` 的骨架，把 `node`/`document` 改成对应值）。
5. **`.ai/project-baseline.json`**：`requiredDocuments` 列出必需文档；`sourceDirs` 写允许出现业务代码的目录（默认 `["src"]`，Next.js 常要加 `app`、PWA 要加 `public`——不列进去，那条"批准前不写代码"就查不到）。

改完立刻验一遍结构，此时预期是「结构通过、Phase B 关闭」：

```bash
node scripts/check-workflow.js   # 应 Pass，节点全部 not-started
node scripts/check-doc-baseline.js   # 应 Blocker：基线为 draft，Phase B 未开启 —— 这是对的
```

### Step 4 按依赖顺序跑会话

顺序由 `workflow.json` 的 `dependsOn` 决定，模板已排好：

```
overview → domain → system-architecture → coding-standards → testing-standards
        → <feature>.spec → <feature>.design → <feature>.tasks   （每个功能一组，可并行起草）
        → documentation-audit（Phase A 收口）
```

**一轮会话 = 一次对话**，Agent 每轮只做三件事：读 `.ai/sessions/<node>.json` 恢复状态 → 对照 `doneCriteria` 提问题 → 写文档并落盘会话文件（`round` +1、`drafts` 追加一条、`openQuestions` 记录未决项）。

**推进会话用命令，不手写 JSON**：

```bash
npm run ai:session -- overview --prompt                  # 输出本轮开场 prompt，直接粘给任意 AI
npm run ai:session -- overview --show                    # 当前状态、待澄清、草稿
npm run ai:session -- overview --ask "运营能否代客下单"     # 记一个待澄清问题（→ in-session）
npm run ai:session -- overview --resolve 1               # 解决第 1 个问题（或 all）
npm run ai:session -- overview --draft "范围已确认"        # 落一轮草稿，round+1
npm run ai:session -- overview --ready                   # 问题清空后置 awaiting-approval
npm run ai:session -- overview --finalize --as "你的名字"   # 人工定稿：写确认人、时间、提交
npm run ai:session -- overview --reopen                  # 偏差回流：置 reopened 并清空确认字段
```

`--finalize` 会校验依赖已定稿、`openQuestions` 为空、git HEAD 与确认人齐全；`confirmedBy` 只能从命令行给，Agent 无法在会话里自我定稿。这是防手误的约定，不是权限隔离——真正防绕过靠 CI 必需检查与分支保护。

人的检查点只有两个：
- **每份文档**：`status` 变成 `awaiting-approval` 时看一眼，认可就 `--finalize`（等价于填 `confirmedBy` / `confirmedAt` / `finalizedCommit` 并置 `finalized`）。
- **整个 Phase A**：`documentation-audit` 出结论后批准基线（见 Step 5）。

### Step 5 批准基线（门禁的分界线）

两种确认模式，先看 `workflow.json` 的 `confirmationMode`：

**`batch`（`init` 生成的新项目默认）——人只出现一次**

```bash
npm run ai:status                 # 确认全部节点都已跑到 awaiting-approval
npm run ai:approve -- --dry-run   # 先看它要做什么
npm run ai:approve -- --as "你的名字"
```

`ai:approve` 会拒绝四种情况：还有节点在 `not-started` / `in-session`、有未解决 `openQuestions`、门禁有 Blocker、文档仍是占位；通过则一次把全部节点置 `finalized` 并写好 `approvedAt / approvedBy / approvedCommit / orchestrationHash`。`--force` 可以强批（不建议）。

**`per-node`（模板示例与存量项目）——逐份确认**

```bash
# 审查节点产出 documentation-review.md，结论 Pass / Warning / Blocker
```

结论允许放行后，人工改 `.ai/project-baseline.json`：

```json
{
  "status": "approved",
  "approvedAt": "2026-12-29T21:30:00+08:00",
  "approvedBy": "你的邮箱或名字",
  "approvedCommit": "<当前 HEAD 的 commit hash>",
  "orchestrationHash": "<npm run ai:workflow:hash 的输出>"
}
```

**`approvedCommit` 必须填**：它是"文档有没有偏离批准版本"的对比基准。四个已批准状态都要求它非空，缺了门禁直接 Blocker（早期版本只在 `approved` 检查，`implementing` 时偏离检查会静默跳过）。`orchestrationHash` 同理，编排被改会提示重新确认。

### Step 6 进入 Phase B

```bash
npm run ai:check   # 两个脚本都跑，应两个 Pass
```

然后按 `tasks.md` 顺序实施，每个任务：写代码 → 写测试 → 对照关联的 FR/AC 验证。**提交代码前 `npm run ai:check` 必须过**，否则说明你改的东西没回到文档。

## 3. 路径 B：已有项目接入

不要复制整个模板，只搬四个东西：

```bash
cp -r <模板>/scripts <你的项目>/scripts
cp <模板>/package.json 里的 ai:* scripts      # 合并进你的 package.json
cp -r <模板>/.github/skills <你的项目>/.github/skills
mkdir -p .ai/sessions && cp <模板>/.ai/sessions/README.md .ai/sessions/
```

然后：
1. 按现有代码补写 `overview / domain / architecture / standards`——**以代码事实为准**（`docs-verify-against-code` 那条经验：文档与代码冲突时以代码为准，别把文档写成理想态）。
2. 按真实功能拆 `<feature>.spec / design / tasks` 三件套，缺的先补。
3. 自己写 `.ai/workflow.json` 的 `nodes`（照抄模板结构，改 id / document / agent / dependsOn）。
4. 建 `.ai/project-baseline.json`，`status` 从 `approved` 起步（代码已经在跑，不可能回到 draft），`approvedCommit` 填接入这次提交。

## 4. 门禁怎么读

```bash
npm run ai:docs:check        # 严格：基线未批准即 Blocker（本地开发用）
npm run ai:docs:check:draft  # 宽松：未批准不阻断（PR / 未批准阶段用）
npm run ai:workflow:check    # 编排与会话一致性 + 功能目录双向覆盖
npm run ai:check             # = docs 严格 + workflow
npm run ai:check:ci          # = docs 宽松 + workflow

npm run ai:trace             # 追踪链 BR → 需求 → 设计 → 任务 → AC（仅告警）
npm run ai:trace:strict      # 同上，断链即失败
npm run ai:structure         # 文档章节是否符合 .github/templates 的结构模板
npm run ai:test              # 门禁脚本回归测试（24 条，防"改坏门禁却没人发现"）
npm run ai:status            # 进度表：谁该动、下一步
npm run ai:session           # 会话推进：--show/--ask/--resolve/--draft/--ready/--finalize/--reopen
npm run ai:approve           # 一次批准整条 Phase A（batch 模式）：定稿全部节点 + 写基线
npm run ai:sync -- --all ..  # 派生项目与模板的脚本/AGENTS 是否漂移
npm run ai:workflow:hash     # 输出编排 hash，批准基线时填进 orchestrationHash
npm run ai:sync ../某项目    # 对比该项目与模板的脚本/规则是否漂移
```

CI 分两个 job：PR 用宽松版（未批准不阻断，其余照常），**推送到主干用严格版**——未批准基线在 `main` 上必须失败。

退出码 1 = Blocker，禁止进入下一步。三类结论：`Pass` 可继续 / `Warning` 可继续但需人确认 / `Blocker` 必须修。

**高频 Blocker 对照表：**

| 报错 | 原因 | 怎么修 |
| --- | --- | --- |
| `基线为 draft，Phase B 未开启` | 还没批准就要跑严格检查 | 先批准基线；或在 PR 用 `ai:check:ci` |
| `src/ 下不得出现业务源代码` | 批准前先写了代码 | 删掉 / 挪出仓库，或先走完文档 |
| `文档已偏离批准基线，需重新审批` | 批准后改了 spec/design | 更新基线 `approvedCommit` 后重新审批 |
| `功能 X 缺少 design.md` | 三件套不全 | 补齐，或从 `requiredFeatureArtifacts` 移除该项 |
| `会话为 finalized 但缺少 confirmedBy` | Agent 自己定稿了 | 补人工确认字段，或退回 `awaiting-approval` |
| `状态为 awaiting-approval 但 round 为 0 / drafts 为空` | 直接手写会话 JSON，没真开过会话 | 用 `ai:session` 走一轮：`--draft` 落结论 + `--ready` |
| `依赖 overview 未 finalized，编排顺序被跳过` | 下游先定稿了 | 先让上游走完确认点 |
| `inputs 引用了 docs/xxx（节点 y），但它不在依赖链路上` | workflow 的 inputs 与 dependsOn 不一致 | 二者对齐 |

## 5. 偏差回流怎么走

Phase B 发现"代码和文档对不上"，**不允许直接改代码打补丁**，按这张表找回流目标：

### 先留验证档，再谈偏差

每个功能在 `docs/features/<f>/verification.md` 逐条记 AC：`AC | 验证方式（测试名/命令/手工步骤） | 结果 | 备注`。偏差的 `source` 写 `verification.md#AC-xxx`，就能从"哪个验收项没过"直接跳到"该改哪份文档"。这个文件是执行记录，**不列入必需文档、不计入文档偏离**，可以随时更新。

`npm run init` 只为你生成表头与填写说明（不填任何编号）；AC 清单由各功能 `.spec` 会话定稿后，实施者在 Phase B 逐条填写。已有项目的待补清单用 `node scripts/check-traceability.js --report docs/reviews/traceability.md` 生成。

| 偏差类型 | 回流到 | 下游要重新确认的 |
| --- | --- | --- |
| 需求不清 / 验收标准不对 / 需求变了 | `<feature>.spec` | design、tasks |
| 设计与需求不一致 / 架构偏离 | `<feature>.design` | tasks |
| 任务漏了 / 拆错了 | `<feature>.tasks` | 无 |
| 业务规则冲突 | `domain` | 全链路 |
| 架构或规范不适用 | `system-architecture` 或 `standards` | 全链路 |

操作四步：

1. `.ai/workflow.json` 的 `deviations` 加一条：`{ id, description, targetNode, affectedNodes, status: "open", source: "verification.md#AC-xxx" }`。
2. 目标节点会话置 `reopened`，`round` +1，修订文档。
3. 修订完走回 `awaiting-approval → finalized`，偏差改 `status: "resolved"`。
4. 若改动了已批准文档，更新基线 `approvedCommit` 重新审批。

`check-workflow.js` 会在三处卡你：偏差 `open` 但目标会话没重开、偏差 `resolved` 但会话没定稿、上游 `reopened` 但下游还是 `finalized`。

## 6. 谁改什么（别越界）

| 文件 | 人 | Agent |
| --- | --- | --- |
| `AGENTS.md` | 改 | 只读 |
| `.ai/project-baseline.json` | 改 | 只读 |
| `.ai/workflow.json` | 改（Agent 可提草案） | 只读 |
| `.ai/sessions/<node>.json` | 填 `confirmedBy/At/finalizedCommit` | 写自己节点其余字段 |
| `docs/**` | 审阅 | 写自己节点的文档 |
| `src/**` | 审 | 基线批准后按 tasks 写 |

## 7. 三个实例踩过的坑

1. **在 Phase A 就动了回流**：某派生项目在基线还是 `draft` 时，`documentation-audit` 出了 3 个 Blocker，于是 9 个会话被置 `reopened`。这走通了，但模板的 `closedLoop` 只写了"Phase B 的 Verification 触发"，等于实战路径没有规则背书（详见 `IMPROVEMENTS.md` P1-1）。
2. **偏差影响面靠人推**：3 条偏差最后重开了 9 个节点，全靠人手工判断谁受影响。
3. **改了 spec 忘了改 design/tasks**：门禁只拦"偏离批准版本"，拦不住"文档之间已经不自洽"——后者只能靠 `documentation-audit` 和人。
4. **给新功能加了文档，忘了加节点**：`docs/features/` 下新增目录，`check-doc-baseline.js` 会要求三件套齐全，但不会要求你在 `workflow.json` 里有对应节点、在 `sessions/` 里有会话文件。
5. **派生项目与模板会漂移**：某派生项目的 `AGENTS.md` 曾比模板缺两行（`excludeFromDrift` 说明）。脚本一致只是当时一致，靠手工 `cp` 同步迟早漂移——用 `npm run ai:sync` 巡检。
