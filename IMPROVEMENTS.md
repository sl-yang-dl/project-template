# project-template 评审与改进记录

> 评审依据：通读规则、编排、门禁脚本与 CI，实跑 3 个派生项目。原始评审见文末附录，本文件顶部是当前状态。

## 本轮已落地（v0.3.1，2027-01-01）

| 编号 | 做了什么 | 落点 |
| --- | --- | --- |
| — | 文档结构模板化：`.github/templates/` 4 个模板（feature-spec / feature-design / feature-tasks / verification），front-matter 声明 `targets` 与 `requiredSections`；`init` 改为按模板生成，删掉脚本里硬编码的章节字符串 | `.github/templates/`、`scripts/init-project.js` |
| — | 新增 `check-doc-structure.js`：按模板校验必填章节（起草期 Warning、基线批准后 Blocker），并接入 `ai:check` / `ai:check:ci` / CI 两个 job；`session --prompt` 把必填章节渲染进开场白 | `scripts/check-doc-structure.js`、`scripts/doc-templates.js`、`package.json`、CI |
| — | 门禁自测 20 → 24 条（缺章节告警、批准后阻断、标题带后缀、prompt 注入必填章节） | `tests/gate.test.js` |

## v0.3.0（2027-01-01）

| 编号 | 做了什么 | 落点 |
| --- | --- | --- |
| — | 补**手艺类** Skill：`requirement-interrogation`（需求逼问 / grill-me）——按角色权限、状态边界、口径、失败路径、不可逆动作等 9 个维度追问，答不上来进 openQuestions，不替人拍板 | `.github/skills/requirement-interrogation/` |
| — | 补 `ui-design`：信息架构、关键流程、状态矩阵（空/加载/部分失败/错误/无权限/极端数据）、交互约定、响应式取舍、可访问性、组件边界与文案规则，产出写进 design.md 且每个关键状态要有 AC | `.github/skills/ui-design/` |
| — | 补 `api-contract-design`：端点表、字段与约束、错误码枚举（不许"其他"兜底）、幂等与重试、分页稳定性、并发冲突、字段级可见性、版本兼容 | `.github/skills/api-contract-design/` |
| — | 补 `test-design`：从 AC 反推用例、分层选择、等价类/边界值/状态机全迁移/权限矩阵、并发与幂等、测试数据与断言质量 | `.github/skills/test-design/` |
| — | 新增 `GLOSSARY.md`：节点 / 会话 / 草稿 / 定稿 / 基线 / 门禁 / 偏差 / 回流 / 闭环 / 追踪链 / 会话实证等术语，每条带"容易误解成"，并单列最常混用的三对词；`init` 与 `sync-check` 一并纳入 | `GLOSSARY.md`、`init-project.js`、`sync-check.js` |
| — | 面向人的文档加"读者 + 何时读"：README（5 分钟决定用不用）、AGENTS（人只需 §0/§2/§5）、USAGE（人读，给三条阅读路径）、`.ai/sessions/README`（Agent 每轮必读） | `README.md`、`AGENTS.md`、`USAGE.md`、`.ai/sessions/README.md` |
| — | 接入编排：`overview`/`domain`/`*.spec` 挂需求逼问，`system-architecture`/`*.design` 挂 API 契约，`*.design` 挂 UI 设计，`*.tasks` 与 `testing-standards` 挂测试设计；同步 7 份 agent 契约与 `init-project.js`（新项目自动继承） | `.ai/workflow.json`、`.github/agents/`、`scripts/init-project.js` |

## 本轮已落地（v0.2.8，2027-01-01）

| 编号 | 做了什么 | 落点 |
| --- | --- | --- |
| P0-1 | `ai:session --prompt`：把节点契约、inputs、doneCriteria、未决问题与上一轮结论渲染成开场 prompt，可直接粘给任意 AI，多轮会话不再靠人脑组织 | `scripts/session.js`、`USAGE.md`、`.ai/sessions/README.md` |
| P0-2 | 会话实证：`awaiting-approval` / `finalized` 要求 `round ≥ 1` 且 `drafts` 非空，手写 JSON 直接改状态过不了门禁；定稿提交未改动该文档时给 Warning | `scripts/check-workflow.js`、`AGENTS.md`、`USAGE.md` |
| — | 门禁自测 18 → 20 条（prompt 渲染、会话实证） | `tests/gate.test.js` |

## 本轮已落地（v0.2.7，2026-12-31）

| 编号 | 做了什么 | 落点 |
| --- | --- | --- |
| P0-2 | 会话推进 CLI `ai:session`（`--ask/--resolve/--draft/--ready/--finalize/--reopen`）：`confirmedBy` 只能从命令行给，`--finalize` 前置校验依赖已定稿与待澄清清空，Agent 无法在会话里自我定稿 | `scripts/session.js`、`package.json`、`AGENTS.md`、`USAGE.md`、`.ai/sessions/README.md` |
| — | 修 `check-traceability.js` 里被写成 0x08 退格字符的 `\b`：BR 引用闭合检查此前一直在匹配不可见字符，等于从未生效 | `scripts/check-traceability.js` |
| P1-1 | 占位词表统一（补 `待定` / `TBD`），`check-doc-baseline --json` 输出结构化结果，`approve` 读结果而不是 grep 中文文案 | `scripts/check-doc-baseline.js`、`scripts/approve.js` |
| P1-3 | 模板自证闭环：11 个示例会话推到 `awaiting-approval`，`ai:approve --dry-run` 可直接演示批量批准计划 | `.ai/sessions/*.json` |
| P1-4 | 版本对齐：`templateVersion` 0.2.4 → 0.2.7（此前一直落后于提交信息）；`sync-check` 输出的不再是"哪些不同"，而是可执行的逐文件 `cp` 命令 | `package.json`、`scripts/sync-check.js` |
| P2 | 门禁自测 13 → 18 条（补 `--json`、`待定`、session CLI 三个场景） | `tests/gate.test.js`、CI |

## 本轮已落地（v0.2.0，2026-12-29）

| 编号 | 做了什么 | 落点 |
| --- | --- | --- |
| P0-1 | CI 拆成 `gate-pr`（主报告警 / PR 宽松）与 `gate-main`（推送主干严格），主干不再放过未批准基线 | `.github/workflows/ai-docs-gate.yml` |
| P0-2 | 四个已批准状态都强校验 `approvedCommit`；`git diff` 失败从 Warning 升为 Blocker | `scripts/check-doc-baseline.js` |
| P0-3 | 源码目录改为 `baseline.sourceDirs`（默认 `["src"]`），`SOURCE_EXT` 补 `vue/svelte/html` | 同上 + `.ai/project-baseline.json` |
| P1-1 | `closedLoop.phaseATrigger`：Phase A 的 audit Blocker 走 `reopened` 修订，基线不动、不登记 deviations | `.ai/workflow.json`、`AGENTS.md` |
| P1-2 | `deviations.affectedNodes`：脚本校验受影响节点都已重开 / 重新定稿 | `scripts/check-workflow.js`、`workflow.json` rules |
| P1-3 | `orchestrationHash`：批准时锁编排 hash，改动即 Warning；`npm run ai:workflow:hash` 生成 | `check-doc-baseline.js` |
| P1-4 | `templateVersion` + `npm run ai:sync`：对比衍生项目与模板的 scripts / AGENTS / skills / agents | `scripts/sync-check.js` |
| P2-1 | `check-traceability.js`：BR → 需求 → 设计 → 任务 → AC 编号闭合，按功能聚合，默认仅告警 | 新脚本 |
| P2-2 | `docs/features/*` 与 `workflow.json` 双向校验；孤立会话文件报 Warning | `check-workflow.js` |
| P2-3 | `npm run init`：一条命令生成 nodes / 会话 / 文档骨架 / draft 基线，不复制示例 | `scripts/init-project.js` |
| P2-5 | `npm run ai:status`：节点状态表 + 谁该动 + 下一步 | `scripts/status.js` |
| P2-6 | 占位检测收窄：`TODO` 只在标记行才算；支持 `<!-- gate:ignore-placeholder -->` 豁免 | `check-doc-baseline.js` |
| — | 脚手架不再造内容：`init` 只生成章节与表头，不预置 `<PREFIX>-001` / `AC-xxx` / `T-xxx` 假编号；`check-traceability` 把「还没编号」单列为 Phase A 起草中，不计断链 | `scripts/init-project.js`、`scripts/check-traceability.js` |
| P2-7 | **人只出现三次**：`confirmationMode: batch` + `scripts/approve.js`（`npm run ai:approve`）——Phase A 连续跑完一次批准，脚本拒绝「节点未跑到 awaiting-approval / 残留 openQuestions / 门禁 Blocker / 仍有占位」，批准即写 approvedBy/At/Commit/orchestrationHash 并批量 finalized | `scripts/approve.js`、`.ai/workflow.json`、`AGENTS.md`、`USAGE.md`、`scripts/init-project.js` |
| — | 模板自身 CI 自相矛盾：主干用严格版，而模板基线刻意 draft，`push main` 必红 | `.github/workflows/ai-docs-gate.yml`（识别 `template: true` 放行 draft） |
| — | 有派生项目**没有 CI 文件**，门禁从未在 CI 跑过（只靠本地自觉） | 已补 `.github/workflows/ai-docs-gate.yml` |
| — | 门禁脚本零测试：正则与状态判定改坏会静默失效 | `tests/gate.test.js`（18 条，`npm run ai:test`）+ CI 步骤 |
| — | `sync-check` 不覆盖 CI 与 tests，一处修完其余项目继续跑旧版 | `scripts/sync-check.js` 的 `SHARED_PATHS` |
| — | 模板无 `.gitignore`；`init` 不生成；`FRAMEWORK.md` 无弃更声明 | `.gitignore`、`scripts/init-project.js`、`FRAMEWORK.md` |
| P2-4 | Phase B 验证留档：`docs/features/<f>/verification.md`（AC 逐条 → 验证方式 → 结果），`deviations.source` 指向 `verification.md#AC-xxx`；`init` 生成骨架，`ai:trace --report` 生成断链清单 | `AGENTS.md`、`workflow.json`、`init-project.js`、`check-traceability.js` |

三个派生项目已同步脚本、`AGENTS.md`、npm 脚本与基线字段，重跑门禁：两个已批准仍 Pass，一个仍"draft + 严格模式 Blocker"（符合预期）。

## 仍未做（需要你拍板或后续排期）

- **`template: true` 仍是自声明字段**：任何派生项目在 `package.json` 加一行，主干门禁就退回宽松版。已在 CI 注释与 README 标明「这不是安全边界」；彻底修法是把模板身份移出被检查仓库（CI 里按 `github.repository` 判定），或把示例搬到 `examples/` 让主干恢复严格版。
- **`ai:trace --strict` 是否进 CI 必过**：现在 PR 里只告警。要设必过，得先补掉两个实例的 39 处设计落点（清单已生成在各自的 `docs/reviews/traceability.md`）。
- **补落点的执行方式**：`design.md` 属基线锁定文件，改动必须重新批准（人来做）。建议按清单在 design 的「与需求/业务规则的对应」小节逐条加 `需求编号 → 章节`。
- **verification 骨架的填充**：三个派生项目各功能已生成骨架（AC 清单取自 spec 当前版本），结果与验证方式待 Phase B 填；某项目的已 resolved 偏差还没有逐条对应到具体 AC。

旧评审正文保留在下面，作为依据与历史记录。

---

## 附录：2026-12-29 首轮评审（原始记录）

评审依据：通读 `AGENTS.md`、`README.md`、`FRAMEWORK.md`、`.ai/workflow.json`、`.ai/project-baseline.json`、两个门禁脚本、CI 配置、5 个 Skill；实跑 3 个派生项目的门禁并核对会话、偏差、基线状态。

## 一句话结论

**骨架已经过实战**（3 个项目、9 条偏差全部闭环、门禁在真实项目里真的拦住了提前写码），**但门禁有 3 个洞，规则有 1 个缺口，能力上限卡在两件事上：追踪链不可机械校验、起项目没有脚手架。**

## 已经站得住的部分（不用动）

- `check-workflow.js` 的"依赖只卡定稿、起草与排队可并行"（2beb2c0 / b29f40d）符合真实节奏：某派生项目 17 个节点就是一批起草、再逐份确认。
- `tasks.md` 不计入偏离（8eda85b）是对的：任务状态本来就该随 Phase B 变。
- `checkInputsAreDependencies` 这一条很聪明：inputs 引用 `docs/` 就必须在依赖链路上，堵住了"设计声称读了规范、但规范还没定稿"的缝。
- 偏差回流闭环真跑通了：两个项目共 9 条偏差全部 `resolved`，没有一条靠改代码打补丁绕过。

---

## P0：门禁有洞，建议直接修

### P0-1 CI 在主分支上放过了「基线未批准」

- **证据**：`.github/workflows/ai-docs-gate.yml` 两个 step 分别是 `check-workflow.js` 和 `check-doc-baseline.js --allow-draft`，而触发条件是 `pull_request` **和** `push: branches: [main, master]`。
- **影响**：`--allow-draft` 的语义是"未批准不阻断"，它同时跑在主干推送上，等于"批准前不得写代码"这条第一铁律在 CI 上永远不会因"未批准"失败。门禁只剩本地自觉。
- **改法**：PR 用 `ai:check:ci`，主干推送用严格版 `node scripts/check-doc-baseline.js`。两个 step 按事件类型分支：

```yaml
  gate-pr:
    if: github.event_name == 'pull_request'
    steps: [{ run: 'npm run ai:check:ci' }]
  gate-main:
    if: github.event_name == 'push'
    steps: [{ run: 'npm run ai:check' }]
```

- **工作量**：S（改 1 个文件 + 仓库里把两个 check 设为 required）。

### P0-2 `implementing` / `completed` 状态不校验 `approvedCommit`，偏离检查整段静默跳过

- **证据**：`scripts/check-doc-baseline.js:119` 只对 `status === 'approved'` 检查 `approvedCommit`；`:124` 又把偏离校验放在 `if (baseline.approvedCommit && …)` 里面。
- **影响**：项目一旦推进到 `implementing`（有的项目就是这个状态），若 `approvedCommit` 为空或指向一个已被 rebase 掉的提交，`git diff` 返回 `null`，只报 `Warning`——**此后改 spec / design 再也不会被门禁发现**。这是整套机制里最危险的一个洞：它静默失效。
- **改法**：`APPROVED_STATUSES` 全部要求 `approvedCommit` 非空；`git diff` 返回 `null` 时升级为 `Blocker`（提示先修正 `approvedCommit`）。
- **工作量**：S（改 10 行内）。

### P0-3 源码目录硬编码 `src/`，"批准前不写代码"对非 `src` 布局的项目形同虚设

- **证据**：`check-doc-baseline.js:154` → `findSourceFiles(path.join(ROOT, 'src'))`；`SOURCE_EXT` 只认 `ts/tsx/js/jsx/mjs/cjs/py/go/java/kt/rs/cs/php/rb`。
- **影响**：真实项目的代码可能在 `src/`、`server/`+`shared/`，也可能是 PWA（`index.html` + `sw.js`），甚至放在 `public/`。硬编码 `src/` 时，换一个布局这条铁律就查不到东西。
- **改法**：`.ai/project-baseline.json` 增加 `sourceDirs: ["src"]`（默认），脚本遍历该数组；`SOURCE_EXT` 补 `vue/svelte/html`。
- **工作量**：S。

---

## P1：规则与实战不一致，需要你拍板

### P1-1 Phase A 的 Blocker 也会触发"回流"，但规则只写了 Phase B

- **证据**：`.ai/workflow.json` 的 `closedLoop.trigger` 明确是"Phase B 的 Verification 发现偏差"；而某派生项目实际发生的是——基线仍为 `draft`，`documentation-audit` 判出 3 个 Blocker（BR-004 缺 goalType 分支、免费额度口径未定义等），于是 9 个会话被置 `reopened`（`round: 2`），3 条偏差 `status: open`。
- **影响**：这是**更常见**的触发点（文档阶段就能发现问题，比 Phase B 便宜），但流程没有为它定义语义：此时基线没批准，谈不上"重新审批"；`reopened` 的会话按规则要求"回流后重新批准基线"，实际无基线可批。规则和实践已经分叉。
- **改法**（二选一，建议 A）：
  - A：在 `closedLoop` 增加一条 `phaseA` 触发："`documentation-audit` 判 Blocker 时，受影响节点置 `reopened` 修订，修订后重跑 audit；基线保持 `draft`，不涉及重批"。AGENTS.md §4 同步一句话。
  - B：Phase A 内不要用 `reopened`，改用 `in-session` 继续修订，`reopened` 只留给 Phase B。这需要把那 9 个会话改写一遍。
- **工作量**：A 是 S（改规则 + 文档）；B 是 M（还要清理实例状态）。

### P1-2 偏差的"影响面"靠人推，3 条偏差变成 9 个节点重开

- **证据**：某派生项目的 `workflow.json` 里 3 条 `DEV-*`，`targetNode` 只有 `domain`、`practice-core.design`、`monetization.design`；实际重开的是 9 个会话（含 `system-architecture` 和全部 spec/tasks）。`deviations` 结构里没有"受影响节点"字段，脚本只能校验 `targetNode` 那一个。
- **影响**：全链重开是最容易漏的一步——漏了脚本也报不出来，直到下游交付时才发现拿的是旧结论。
- **改法**：偏差对象加 `affectedNodes: []`；`checkDeviations` 遍历校验这些节点确实 `reopened` 或已重新 `finalized`。
- **工作量**：S（脚本 + 文档）。

### P1-3 编排文件本身的变化不在门禁视野内

- **证据**：`excludeFromDrift` 排除了 `tasks.md`，但 `.ai/workflow.json`、`.ai/sessions/*.json` 从来不在 `requiredDocuments` 里，谁也 diff 不到。
- **影响**：批准后悄悄删一个节点、改一条 `dependsOn`、把某会话直接写成 `finalized`——只要 `confirmedBy` 字段填了，门禁就认。脚本能校验结构，但校验不了"批准时是不是这个结构"。
- **改法**：基线加 `lockedOrchestration: ".ai/workflow.json"`，批准时存 hash，改动即 Warning/Blocker（编排变更属于流程变更，应显式确认）。
- **工作量**：M。

### P1-4 实例与模板会缓慢漂移，且没有同步机制

- **证据**：某派生项目的 `AGENTS.md` 曾比模板少两行（`excludeFromDrift` 那段说明）；各派生项目的 `scripts/*.js` 当时与模板逐字一致，但靠手工 `cp` 维持——模板两周内就改了 3 次门禁。
- **影响**：模板修的 bug 不会自动到实例；实例跑的是旧门禁，你以为在拦，其实没拦。
- **改法**：给模板打 `templateVersion`，脚本启动时打印；加 `npm run ai:sync -- ../某项目` 对比 `scripts/`、`AGENTS.md`、`.github/skills/` 的 hash。做不到自动同步，至少让漂移可见。
- **工作量**：M（若要真同步可上 git subtree，L）。

---

## P2：决定这套东西上限的缺口

### P2-1 追踪链没有机械校验（价值最高的一项）

- **证据**：`check-doc-baseline.js` 文件头自己承认："FR 是否有对应 AC、设计是否与需求一致、需求追踪链完整性……仍需 Reviewer Agent / 人工审查"。
- **影响**：`BR → FR → AC → T → 代码` 的追踪链是这套方法**唯一不可替代**的价值，也是唯一完全靠人读的部分。3 个实例里都已经出现"编号引用了不存在的 BR"这类问题，全靠 audit 的人眼。
- **改法**：新增 `check-traceability.js`，正则扫编号：`BR-\d+` 的定义与引用、`<FEATURE>-\d+` 是否都有 `AC-`、`T-` 是否关联到已存在的 FR、design 是否覆盖 spec 的每个 FR。输出"孤儿需求 / 无 AC 的需求 / 无任务的 FR / 无设计落点的 FR"四类问题。
- **工作量**：M。

### P2-2 `docs/features/` 与 `workflow.json` 只做了单向校验

- **证据**：`collectDocuments` 扫 `docs/features/*` 要求三件套齐全；`checkNodes` 只遍历 `workflow.json` 已有的节点。新增一个功能目录，没有对应节点和会话，两边都不报。
- **影响**：新功能"有文档、没编排、没会话"，等于游离在流程外，Phase B 容易被漏掉。
- **改法**：反向校验——每个 `docs/features/<f>/` 必须有 `<f>.spec/.design/.tasks` 三个节点与三份会话文件。
- **工作量**：S。

### P2-3 起新项目没有脚手架，全靠手工

- **证据**：模板 `nodes` 硬编码 11 个示例节点、12 个会话文件；三个实例的真实节点数是 17 / 11 / 14，全部手写 JSON。USAGE.md §2 Step 2 那串删除命令就是现状的代价。
- **影响**：起项目的前两小时全花在删示例、改 JSON、建空会话上，而且手写 JSON 极易错（`check-workflow.js` 会报，但一轮一轮修很慢）。
- **改法**：`npm run init -- --name "Daily Practice" --features practice-core,monetization,offline-pwa`，生成：目录骨架、`nodes`（每功能三件套自动展开）、同名 `sessions/*.json`、`baseline.json`（draft）、清空示例。模板自身加 `template: true` 标记，脚本跳过。
- **工作量**：M。

### P2-4 Phase B 的 Verification 没有产物

- **证据**：`AGENTS.md` Phase B 写了"Verification（FR/AC 覆盖、架构一致性、测试结果、无关修改）"，但没有任何模板文件、脚本或会话节点对应它；实例里这部分完全靠对话。
- **影响**：验证结论不留档，"这次交付对照了哪些 AC"无法回溯，偏差登记也就没有可靠来源（`deviations.source` 现在写的是自由文本）。
- **改法**：加 `docs/features/<f>/verification.md` 模板（AC 逐条 → 验证方式 → 结果），并把 `deviations` 的来源指向它。
- **工作量**：M。

### P2-5 缺少一个"现在到哪了"的视图

- **证据**：日常要判断进度，得分别跑两个脚本、读两段输出、再翻 `sessions/`。
- **影响**：某派生项目一度 8 个 await 批准 + 9 个 reopened，一眼看不出"下一步该谁动"。
- **改法**：`npm run ai:status`，输出单表：节点 / 状态 / 轮次 / 待澄清数 / 阻塞原因 / 下一步动作。
- **工作量**：S。

### P2-6 占位检测的正则偏粗

- **证据**：`PLACEHOLDER = /待补充|待填写|TODO/`，命中文档正文里正常出现的 "TODO" 字样（比如任务清单里写"遗留 TODO 项"）就会在基线批准后变 Blocker。
- **改法**：只匹配 HTML 注释占位或特定标记行，或允许 `<!-- gate:ignore -->` 豁免。
- **工作量**：S。

---

## 建议的动手顺序

1. **先修 P0-1 / P0-2 / P0-3**（半天内，都是十几行改动）——把门禁的洞堵上，否则后面加多少检查都是装饰。
2. **再定 P1-1**（半天，主要是你拍板选 A 还是 B）——这是唯一"规则与实战已经分叉"的地方，越晚定，存量项目的会话状态越难解释。
3. **然后做 P2-3 脚手架 + P2-5 status**（一天）——直接改善"怎么用"，起项目从两小时降到十分钟。
4. **最后做 P2-1 追踪链检查**（一天到两天）——这是把"文档驱动"从纪律变成机制的关键一步，但它要等前面稳定了再做，否则会被 P0 的洞反复干扰。
