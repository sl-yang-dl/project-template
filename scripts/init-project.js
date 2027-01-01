#!/usr/bin/env node
'use strict';

/**
 * 从模板生成一个新项目骨架。
 *
 * 用法（在模板仓库里执行）：
 *   node scripts/init-project.js --name "Daily Practice" --features practice-core,monetization
 *   node scripts/init-project.js --name "My App" --features core,settings --dir ../my-app --source-dirs src,public
 *
 * 做什么：
 * - 复制门禁脚本、AGENTS.md、.github/agents、.github/skills、CI
 * - 按 --features 生成 workflow.json 的 nodes 与同名会话文件（全部 not-started）
 * - 生成 docs 骨架（overview / domain / architecture / standards / 每功能三件套）
 * - 生成 baseline.json（status: draft，未批准）
 * - 不复制示例业务文档（小型电商下单系统那套）
 *
 * 参数：
 *   --name <标题>         项目标题（必填），同时作为 package.json 的 name 来源
 *   --features a,b        功能清单（必填），每个功能生成 spec/design/tasks 三件套
 *   --dir <路径>          目标目录（默认 ./<slug>）
 *   --source-dirs a,b     允许出现业务代码的目录（默认 src）
 */

const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i > -1 && args[i + 1] ? args[i + 1] : fallback;
};

const name = opt('name');
const featuresRaw = opt('features');
if (!name || !featuresRaw) {
  console.log('用法：node scripts/init-project.js --name "项目名" --features a,b [--dir ../目标目录] [--source-dirs src,public]');
  process.exitCode = 1;
  return;
}

const slug = name
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '') || 'new-project';
const features = featuresRaw.split(',').map((s) => s.trim()).filter(Boolean);
const targetDir = path.resolve(opt('dir', path.join(process.cwd(), slug)));
const sourceDirs = opt('source-dirs', 'src').split(',').map((s) => s.trim()).filter(Boolean);

// 防止把模板自己变成项目
if (path.resolve(targetDir) === TEMPLATE_ROOT) {
  console.log('目标目录是模板本身。请用 --dir 指向一个新目录。');
  process.exitCode = 1;
  return;
}
if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).some((f) => f !== '.git')) {
  console.log(`目标目录非空：${targetDir}\n换一个 --dir，或先清空。`);
  process.exitCode = 1;
  return;
}

const created = [];
const write = (rel, content) => {
  const abs = path.join(targetDir, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
  created.push(rel);
};
const copyTree = (rel) => {
  const src = path.join(TEMPLATE_ROOT, rel);
  const dest = path.join(targetDir, rel);
  if (!fs.existsSync(src)) return;
  fs.cpSync(src, dest, { recursive: true, filter: (s) => !s.includes('.DS_Store') });
  created.push(rel + '/');
};

// ── 静态资产：门禁、规则、Agent 契约、Skill、CI ─────────────────
for (const rel of ['scripts', 'AGENTS.md', 'GLOSSARY.md', '.github/agents', '.github/skills', '.github/workflows', 'tests']) {
  copyTree(rel);
}

write(
  '.gitignore',
  `node_modules/
dist/
build/
coverage/
.DS_Store
.env
.env.local
*.log
`,
);

// ── 文档骨架 ──────────────────────────────────────────────────
const doc = {
  'docs/project/overview.md': `# ${name} — 项目概览

> 本项目由 project-template 生成，当前处于 Phase A（文档先行）。基线未批准前不得写业务代码。

## 为什么做

<!-- 待补充：要解决的真实问题，一句话 -->

## 为谁做

| 角色 | 场景 | 期望结果 |
| --- | --- | --- |
| 待补充 | 待补充 | 待补充 |

## 范围

- 做：
- 不做：

## 术语表

| 术语 | 含义 |
| --- | --- |
| 待补充 | 待补充 |

## 功能清单

${features.map((f) => `- \`${f}\``).join('\n')}

## 核心场景

<!-- 待补充：用户从进入到完成目标的最短路径 -->
`,
  'docs/project/domain.md': `# ${name} — 领域模型与业务规则

## 核心概念

| 概念 | 含义 | 关键属性 |
| --- | --- | --- |
| 待补充 | 待补充 | 待补充 |

## 关系

<!-- 待补充：实体关系，文字或 mermaid 均可 -->

## 业务规则

| 编号 | 规则 | 影响范围 |
| --- | --- | --- |
| BR-001 | 待补充 | 待补充 |

## 状态流转与不变量

<!-- 待补充：状态机、必须始终成立的约束 -->
`,
  'docs/architecture/system-architecture.md': `# ${name} — 系统架构

## 技术栈与取舍

<!-- 待补充：语言、框架、存储、部署环境，以及为什么选它 -->

## 分层与模块

<!-- 待补充：模块边界与依赖方向 -->

## 关键流程

<!-- 待补充：主要请求/数据流 -->

## 数据架构

<!-- 待补充：实体、存储、迁移策略 -->

## 非功能要求

<!-- 待补充：性能、安全、可观测性 -->
`,
  'docs/standards/coding-standards.md': `# ${name} — 编码规范

## 语言与工具链

<!-- 待补充：运行时版本、包管理器、构建命令 -->

## 目录与命名

<!-- 待补充：代码放哪里（与 baseline.json 的 sourceDirs 保持一致） -->

## 错误处理与日志

<!-- 待补充 -->
`,
  'docs/standards/testing-standards.md': `# ${name} — 测试规范

## 测试分层

<!-- 待补充：单测 / 集成 / 端到端各覆盖什么 -->

## 覆盖率门槛

<!-- 待补充：具体数字，以及不达标的处理方式 -->

## CI 必跑检查

- \`node scripts/check-workflow.js\`
- \`node scripts/check-doc-baseline.js\`
- \`node scripts/check-traceability.js\`
`,
  'docs/decisions/README.md': `# 架构决策记录（ADR）

重要技术决策（选型、架构调整、引入新依赖）都要在这里留档，文件名 \`ADR-001-简短标题.md\`，
内容包含：背景、候选方案、决策、后果。重要决策需人工确认。

ADR 属于按需产物，不列入 \`.ai/project-baseline.json\` 的必需文档。
`,
  'src/README.md': `# 源码目录

基线批准前，这里不得出现业务源代码（\`npm run ai:docs:check\` 会阻断）。
基线批准后按 \`docs/features/*/tasks.md\` 的顺序实施。
`,
};

for (const f of features) {
  // 只生成结构与章节标题，不预置需求编号、不写"示例需求行"：
  // spec / design / tasks 的内容由 <f>.spec / <f>.design / <f>.tasks 三个节点的会话生成，
  // 脚本插手内容会让"看起来有需求、其实没人写"。
  doc[`docs/features/${f}/spec.md`] = `# ${name} — ${f} 功能需求（spec）

> 上游：\`docs/project/overview.md\`、\`docs/project/domain.md\`
> 本文件由节点 \`${f}.spec\` 的多轮会话写入；骨架只给结构，编号由会话按真实需求定义。

## 功能目标

<!-- 待补充：这个功能让谁完成什么事 -->

## 用户与场景

| 角色 | 场景 | 期望结果 |
| --- | --- | --- |

## 需求列表

| 编号 | 需求 | 优先级 | 关联业务规则 |
| --- | --- | --- | --- |

<!-- 待补充：编号形如 <PREFIX>-001，与 domain.md 的 BR-xxx 关联；空表不代表没有需求，代表还没起草 -->

## 验收标准

<!-- 待补充：每条重要需求至少一个 AC-xxx（Given / When / Then），AC 编号可与需求编号不同序 -->
`;
  doc[`docs/features/${f}/design.md`] = `# ${name} — ${f} 技术设计（design）

> 上游：\`spec.md\`、\`docs/architecture/system-architecture.md\`、\`docs/standards/\`
> 本文件由节点 \`${f}.design\` 的多轮会话写入。

## 设计目标与取舍

<!-- 待补充 -->

## 接口设计

<!-- 待补充：端点、入参、出参、错误码 -->

## 数据与模型

<!-- 待补充 -->

## 关键流程

<!-- 待补充 -->

## 与需求 / 业务规则的对应

<!-- 待补充：spec 里每个需求编号都要在这里有落点，格式「需求编号 → 章节」 -->

## 测试策略

<!-- 待补充 -->
`;
  doc[`docs/features/${f}/tasks.md`] = `# ${name} — ${f} 实施任务（tasks）

> 上游：\`spec.md\`（需求）、\`design.md\`（设计）
> 本文件由节点 \`${f}.tasks\` 的多轮会话写入；任务编号形如 T-<PREFIX>-001。

## 任务列表

| 编号 | 任务 | 关联需求 | 依赖 | DoD |
| --- | --- | --- | --- | --- |

<!-- 待补充：每个任务可独立提交、独立验证，并标注关联的需求编号 -->
`;
  doc[`docs/features/${f}/verification.md`] = `# ${name} — ${f} 验证记录（verification）

> Phase B 产物，由实施者按 \`spec.md\` 的 AC 逐条填写（不是规格文档，不计入文档偏离）。
> 偏差登记到 \`.ai/workflow.json\` 的 \`deviations\`，\`source\` 写 \`verification.md#AC-xxx\`。

## 验收结果

| AC | 验证方式 | 结果 | 备注 |
| --- | --- | --- | --- |

<!-- 待补充：AC 编号从 spec.md 抄，不自行新编；结果填 通过 / 失败 / 例外 -->

## 偏差回流记录

| 偏差 | 现象 | 回流目标节点 | 状态 |
| --- | --- | --- | --- |
`;
}

// ── .ai：workflow / sessions / baseline ───────────────────────
const templateWf = JSON.parse(fs.readFileSync(path.join(TEMPLATE_ROOT, '.ai/workflow.json'), 'utf8'));

const baseNodes = [
  {
    id: 'overview',
    document: 'docs/project/overview.md',
    agent: '.github/agents/overview.agent.md',
    role: 'Product Spec Agent',
    skills: ['document-session', 'project-discovery', 'requirement-interrogation'],
    speckitCommands: [],
    inputs: ['人提供的项目想法与业务需求'],
    dependsOn: [],
    doneCriteria: ['目标与范围明确', '用户角色与核心场景明确', '术语表非空', '无未解决的关键问题'],
    handoff: 'domain',
  },
  {
    id: 'domain',
    document: 'docs/project/domain.md',
    agent: '.github/agents/domain.agent.md',
    role: 'Product Spec Agent',
    skills: ['document-session', 'project-discovery', 'project-foundation', 'requirement-interrogation'],
    speckitCommands: [],
    inputs: ['docs/project/overview.md', '人确认的业务规则与约束'],
    dependsOn: ['overview'],
    doneCriteria: ['核心概念与关系齐全', '业务规则编号 BR-xxx 可引用', '状态流转与不变量明确'],
    handoff: 'system-architecture',
  },
  {
    id: 'system-architecture',
    document: 'docs/architecture/system-architecture.md',
    agent: '.github/agents/system-architecture.agent.md',
    role: 'Architect Agent',
    skills: ['document-session', 'project-foundation', 'api-contract-design'],
    speckitCommands: ['/speckit-plan'],
    inputs: ['docs/project/overview.md', 'docs/project/domain.md'],
    dependsOn: ['overview', 'domain'],
    doneCriteria: ['模块划分与依赖清晰', '数据设计与 API 约定一致', '架构覆盖全部需求', '非功能要求明确'],
    handoff: 'coding-standards',
  },
  {
    id: 'coding-standards',
    document: 'docs/standards/coding-standards.md',
    agent: '.github/agents/coding-standards.agent.md',
    role: 'Architect Agent',
    skills: ['document-session', 'project-foundation'],
    speckitCommands: ['/speckit-constitution'],
    inputs: ['docs/architecture/system-architecture.md'],
    dependsOn: ['system-architecture'],
    doneCriteria: ['语言与工具链明确', '目录与命名约定明确', '错误处理和日志规范明确'],
    handoff: 'testing-standards',
  },
  {
    id: 'testing-standards',
    document: 'docs/standards/testing-standards.md',
    agent: '.github/agents/testing-standards.agent.md',
    role: 'Architect Agent',
    skills: ['document-session', 'project-foundation', 'feature-specification', 'test-design'],
    speckitCommands: ['/speckit-constitution'],
    inputs: ['docs/architecture/system-architecture.md', 'docs/standards/coding-standards.md'],
    dependsOn: ['system-architecture', 'coding-standards'],
    doneCriteria: ['测试分层与命名明确', '覆盖率门槛明确', 'CI 必跑检查明确'],
    handoff: 'documentation-audit',
  },
];

const featureNodes = [];
for (const f of features) {
  featureNodes.push(
    {
      id: `${f}.spec`,
      document: `docs/features/${f}/spec.md`,
      agent: '.github/agents/feature-spec.agent.md',
      role: 'Product Spec Agent',
      skills: ['document-session', 'feature-specification', 'requirement-interrogation'],
      speckitCommands: ['/speckit-specify', '/speckit-clarify', '/speckit-checklist'],
      inputs: ['docs/project/domain.md', 'docs/architecture/system-architecture.md', '功能清单'],
      dependsOn: ['domain', 'system-architecture'],
      doneCriteria: ['需求编号可追踪', '重要需求均有 AC 验收标准', '无 Open Questions 遗留'],
      handoff: `${f}.design`,
    },
    {
      id: `${f}.design`,
      document: `docs/features/${f}/design.md`,
      agent: '.github/agents/feature-design.agent.md',
      role: 'Architect Agent',
      skills: ['document-session', 'project-foundation', 'feature-specification', 'ui-design', 'api-contract-design'],
      speckitCommands: ['/speckit-plan'],
      inputs: [`docs/features/${f}/spec.md`, 'docs/standards/'],
      dependsOn: [`${f}.spec`, 'system-architecture', 'coding-standards', 'testing-standards'],
      doneCriteria: ['每个需求编号有设计落点', '接口/数据/异常/测试策略齐全', '符合架构与规范约束'],
      handoff: `${f}.tasks`,
    },
    {
      id: `${f}.tasks`,
      document: `docs/features/${f}/tasks.md`,
      agent: '.github/agents/feature-tasks.agent.md',
      role: 'Architect Agent',
      skills: ['document-session', 'feature-specification', 'test-design'],
      speckitCommands: ['/speckit-tasks'],
      inputs: [`docs/features/${f}/design.md`],
      dependsOn: [`${f}.design`],
      doneCriteria: ['每个任务有编号、关联需求、依赖与 DoD', 'Tasks 覆盖设计全部落点'],
      handoff: 'documentation-audit',
    },
  );
}

const workflow = {
  ...templateWf,
  // 新项目默认 batch：Phase A 连续跑完、一次 ai:approve 批准，不再逐份确认
  confirmationMode: 'batch',
  nodes: [...baseNodes, ...featureNodes],
  deviations: [],
};

// ── 写入 ──────────────────────────────────────────────────────
for (const [rel, content] of Object.entries(doc)) write(rel, content);

write('.ai/workflow.json', JSON.stringify(workflow, null, 2) + '\n');

for (const node of workflow.nodes) {
  write(
    `.ai/sessions/${node.id}.json`,
    JSON.stringify(
      {
        node: node.id,
        document: node.document,
        status: 'not-started',
        round: 0,
        openQuestions: [],
        drafts: [],
        confirmedBy: null,
        confirmedAt: null,
        finalizedCommit: null,
      },
      null,
      2,
    ) + '\n',
  );
}

const baseline = JSON.parse(fs.readFileSync(path.join(TEMPLATE_ROOT, '.ai/project-baseline.json'), 'utf8'));
baseline.status = 'draft';
baseline.approvedAt = null;
baseline.approvedBy = null;
baseline.approvedCommit = null;
baseline.orchestrationHash = null;
baseline.sourceDirs = sourceDirs;
write('.ai/project-baseline.json', JSON.stringify(baseline, null, 2) + '\n');

const pkg = JSON.parse(fs.readFileSync(path.join(TEMPLATE_ROOT, 'package.json'), 'utf8'));
delete pkg.template;
pkg.name = slug;
pkg.description = `${name}：由 project-template 生成的文档驱动项目`;
write('package.json', JSON.stringify(pkg, null, 2) + '\n');

write(
  'README.md',
  `# ${name}

> 由 [project-template](../project-template) 生成。流程规则见 [\`AGENTS.md\`](AGENTS.md)，操作步骤见模板仓库的 \`USAGE.md\`。

## 当前状态

- 阶段：Phase A（文档先行），基线 \`draft\`，等待逐节点起草与人工批准
- 功能：${features.map((f) => `\`${f}\``).join('、')}
- 源码目录：${sourceDirs.join('、')}（基线批准前必须为空）

## 命令

\`\`\`bash
npm run ai:status          # 看进度与下一步
npm run ai:session -- <node> --show   # 推进某份文档的会话
npm run ai:workflow:check  # 编排与会话一致性
npm run ai:docs:check:draft # 文档检查（未批准阶段不阻断）
npm run ai:docs:check      # 严格检查（批准后、提交前）
npm run ai:trace           # 追踪链（BR → 需求 → 设计 → 任务），仅告警
\`\`\`
`,
);

// ── 收尾 ──────────────────────────────────────────────────────
console.log(`已在 ${targetDir} 生成骨架：`);
console.log(`  节点 ${workflow.nodes.length} 个（基础 5 + 功能 ${features.length}×3）`);
console.log(`  会话 ${workflow.nodes.length} 个（全部 not-started）`);
console.log(`  功能 ${features.length} 个：${features.join(', ')}`);
console.log(`  源码目录：${sourceDirs.join(', ')}`);
console.log('');
console.log('下一步：');
console.log(`  cd ${targetDir}`);
console.log('  npm run ai:status   # 确认全部 not-started、基线 draft');
console.log('  从 overview 节点发起第一个文档会话');
