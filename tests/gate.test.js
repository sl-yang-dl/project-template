#!/usr/bin/env node
/**
 * 门禁脚本的回归测试（node:test，零依赖）。
 *
 * 为什么需要：这些脚本用正则解析文档编号、用会话状态判定依赖顺序，
 * 改一处正则就可能让门禁静默失效（"以为在拦、其实没拦"），而这种事只看退出码发现不了。
 *
 * 用法：
 *   npm test              # 全部
 *   node --test tests/    # 同上
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const TEMPLATE_ROOT = path.resolve(__dirname, '..');
const SCRIPT_DIR = path.join(TEMPLATE_ROOT, 'scripts');

const OK = '这段话是真实内容，不含占位标记，用来通过占位检查。';
const NODES = ['overview', 'demo.spec', 'demo.design', 'demo.tasks'];
const SESSIONS = [
  ['overview', 'docs/project/overview.md', []],
  ['demo.spec', 'docs/features/demo/spec.md', ['overview']],
  ['demo.design', 'docs/features/demo/design.md', ['demo.spec']],
  ['demo.tasks', 'docs/features/demo/tasks.md', ['demo.design']],
];

function writeFile(root, rel, content) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

/**
 * 造一个最小可跑工程。
 * spec / design / tasks 内容由调用方给，默认是一份"已经闭合"的样本。
 */
function mkProject(opts = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-test-'));
  fs.cpSync(SCRIPT_DIR, path.join(root, 'scripts'), { recursive: true });

  const spec = opts.spec ?? `# demo\n\n${OK}\n\n## 需求列表\n\n| 编号 | 需求 |\n| --- | --- |\n| DM-001 | 做事 |\n\n## 验收标准\n\n- AC-DM-001 完成\n`;
  const design = opts.design ?? `# demo design\n\n${OK}\n\nDM-001 → 接口设计\n`;
  const tasks = opts.tasks ?? `# demo tasks\n\n${OK}\n\n| 编号 | 任务 | 关联需求 |\n| --- | --- | --- |\n| T-DM-001 | 实现 | DM-001 |\n`;

  const docs = {
    'docs/project/overview.md': opts.overview ?? `# overview\n\n${OK}\n`,
    'docs/project/domain.md': opts.domain ?? `# domain\n\n${OK}\n\nBR-001 规则\n`,
    'docs/architecture/system-architecture.md': `# arch\n\n${OK}\n`,
    'docs/standards/coding-standards.md': `# coding\n\n${OK}\n`,
    'docs/standards/testing-standards.md': `# testing\n\n${OK}\n`,
    'docs/features/demo/spec.md': spec,
    'docs/features/demo/design.md': design,
    'docs/features/demo/tasks.md': tasks,
  };
  for (const [rel, content] of Object.entries(docs)) {
    if (content !== null) writeFile(root, rel, content);
  }

  const workflow = {
    version: 2,
    orchestration: 'gate-test',
    description: '回归测试用最小工程',
    sessionStates: ['not-started', 'in-session', 'awaiting-approval', 'finalized', 'reopened'],
    sessionDir: '.ai/sessions',
    skillsDir: '.github/skills',
    confirmationMode: opts.confirmationMode ?? 'batch',
    nodes: SESSIONS.map(([id, document, dependsOn]) => ({
      id,
      document,
      agent: '.github/agents/x.agent.md',
      role: 'Test Agent',
      skills: ['document-session'],
      inputs: ['上游文档'],
      dependsOn,
      doneCriteria: ['内容完整'],
      handoff: null,
    })),
    confirmationPoints: [],
    closedLoop: { routes: {}, rules: [] },
    deviations: opts.deviations ?? [],
  };
  writeFile(root, '.ai/workflow.json', JSON.stringify(workflow, null, 2) + '\n');
  // check-workflow 会校验节点引用的 Agent 契约与 Skill 目录真实存在
  writeFile(root, '.github/agents/x.agent.md', '# Test Agent\n\n用于回归测试。\n');
  writeFile(root, '.github/skills/document-session/SKILL.md', '# document-session\n\n用于回归测试。\n');

  const baseline = {
    status: opts.status ?? 'draft',
    approvedAt: null,
    approvedBy: null,
    approvedCommit: null,
    requiredDocuments: [
      'docs/project/overview.md',
      'docs/project/domain.md',
      'docs/architecture/system-architecture.md',
      'docs/standards/coding-standards.md',
      'docs/standards/testing-standards.md',
    ],
    featureDir: 'docs/features',
    requiredFeatureArtifacts: ['spec.md', 'design.md', 'tasks.md'],
    excludeFromDrift: ['docs/features/*/tasks.md'],
    sourceDirs: opts.sourceDirs ?? ['src'],
    orchestrationHash: null,
  };
  writeFile(root, '.ai/project-baseline.json', JSON.stringify(baseline, null, 2) + '\n');

  for (const [id, document] of SESSIONS) {
    const status = (opts.sessionStatus || {})[id] || 'not-started';
    writeFile(
      root,
      `.ai/sessions/${id}.json`,
      JSON.stringify(
        {
          node: id,
          document,
          status,
          round: status === 'not-started' ? 0 : 3,
          openQuestions: [],
          // 非未启动的节点必须有会话实证，否则 check-workflow 判 Blocker
          drafts: status === 'not-started' ? [] : [{ round: 1, summary: '测试草稿' }],
          confirmedBy: null,
          confirmedAt: null,
          finalizedCommit: null,
        },
        null,
        2,
      ) + '\n',
    );
  }

  // approve.js 需要 git HEAD
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=tester', 'commit', '-qm', 'init');
  return root;
}

function run(root, script, ...args) {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

const cleanup = (root) => fs.rmSync(root, { recursive: true, force: true });

// ── 占位检测 ────────────────────────────────────────────────
test('占位内容：draft 下只告警，批准后阻断', () => {
  const root = mkProject({ overview: '# overview\n\n待补充\n' });
  try {
    const draft = run(root, 'check-doc-baseline.js', '--allow-draft');
    assert.equal(draft.code, 0, draft.out);
    assert.match(draft.out, /占位/);

    const strict = run(root, 'check-doc-baseline.js');
    assert.ok(strict.code !== 0, '未批准状态下严格模式应失败（基线 draft）');

    // 批准后占位变 Blocker
    const baselinePath = path.join(root, '.ai/project-baseline.json');
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    Object.assign(baseline, { status: 'approved', approvedAt: 'x', approvedBy: 'tester', approvedCommit: head });
    fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n');
    const approved = run(root, 'check-doc-baseline.js');
    assert.ok(approved.code !== 0, '批准后仍有占位应阻断');
    assert.match(approved.out, /占位/);
  } finally {
    cleanup(root);
  }
});

test('占位豁免标记生效', () => {
  const root = mkProject({ overview: '# overview\n\n<!-- gate:ignore-placeholder -->\n待补充\n' });
  try {
    const r = run(root, 'check-doc-baseline.js', '--allow-draft');
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(r.out, /占位/);
  } finally {
    cleanup(root);
  }
});

// ── 追踪链编号解析 ──────────────────────────────────────────
test('AC-DM-001 不被当成需求 DM-001 的重复定义', () => {
  const root = mkProject();
  try {
    const r = run(root, 'check-traceability.js', '--strict');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Pass/);
  } finally {
    cleanup(root);
  }
});

test('多段前缀需求编号（FR-OC-001）可识别', () => {
  const root = mkProject({
    spec: `# demo\n\n${OK}\n\n| 编号 | 需求 |\n| --- | --- |\n| FR-OC-001 | 查看 |\n\n- AC-OC-001 通过\n`,
    design: `# design\n\n${OK}\n\nFR-OC-001 → 接口\n`,
    tasks: `# tasks\n\n${OK}\n\n| 编号 | 任务 | 关联需求 |\n| --- | --- | --- |\n| T-OC-001 | 实现 | FR-OC-001 |\n`,
  });
  try {
    const r = run(root, 'check-traceability.js', '--strict');
    assert.equal(r.code, 0, r.out);
  } finally {
    cleanup(root);
  }
});

test('spec 还没编号时归为「起草中」，不计断链', () => {
  const root = mkProject({ spec: `# demo\n\n${OK}\n\n## 需求列表\n\n| 编号 | 需求 |\n| --- | --- |\n` });
  try {
    const r = run(root, 'check-traceability.js', '--strict');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /起草中/);
    assert.doesNotMatch(r.out, /处断链/);
  } finally {
    cleanup(root);
  }
});

test('需求在 design 里没有落点时报告断链', () => {
  const root = mkProject({ design: `# design\n\n${OK}\n\n与本功能无关的设计说明\n` });
  try {
    const quiet = run(root, 'check-traceability.js');
    assert.match(quiet.out, /DM-001 .*没有落点/);
    const strict = run(root, 'check-traceability.js', '--strict');
    assert.notEqual(strict.code, 0, '严格模式应因断链失败');
  } finally {
    cleanup(root);
  }
});

// ── 编排依赖 ────────────────────────────────────────────────
test('上游未定稿却把下游标成 finalized：视为跳过依赖', () => {
  const root = mkProject({ sessionStatus: { 'demo.design': 'finalized' } });
  try {
    const r = run(root, 'check-workflow.js');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /依赖 .* 未 finalized|跳过/);
  } finally {
    cleanup(root);
  }
});

test('finalized 缺少 confirmedBy 视为自批', () => {
  const root = mkProject({ sessionStatus: { overview: 'finalized' } });
  try {
    const r = run(root, 'check-workflow.js');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /confirmedBy/);
  } finally {
    cleanup(root);
  }
});

// ── 批量批准 ────────────────────────────────────────────────
test('approve 拒绝：仍有节点没跑到 awaiting-approval', () => {
  const root = mkProject({ sessionStatus: { overview: 'awaiting-approval' } });
  try {
    const r = run(root, 'approve.js', '--as', 'tester');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /尚未跑完/);
    const baseline = JSON.parse(fs.readFileSync(path.join(root, '.ai/project-baseline.json'), 'utf8'));
    assert.equal(baseline.status, 'draft', '失败时不得改基线');
  } finally {
    cleanup(root);
  }
});

test('approve 拒绝：文档仍有占位', () => {
  const all = Object.fromEntries(NODES.map((id) => [id, 'awaiting-approval']));
  const root = mkProject({ sessionStatus: all, overview: '# overview\n\n待补充\n' });
  try {
    const r = run(root, 'approve.js', '--as', 'tester');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /占位/);
  } finally {
    cleanup(root);
  }
});

test('approve 成功：一次定稿全部节点并写入基线', () => {
  const all = Object.fromEntries(NODES.map((id) => [id, 'awaiting-approval']));
  const root = mkProject({ sessionStatus: all });
  try {
    const r = run(root, 'approve.js', '--as', 'tester');
    assert.equal(r.code, 0, r.out);

    for (const id of NODES) {
      const s = JSON.parse(fs.readFileSync(path.join(root, `.ai/sessions/${id}.json`), 'utf8'));
      assert.equal(s.status, 'finalized');
      assert.equal(s.confirmedBy, 'tester');
      assert.ok(s.finalizedCommit, 'finalized 必须记录提交');
    }
    const baseline = JSON.parse(fs.readFileSync(path.join(root, '.ai/project-baseline.json'), 'utf8'));
    assert.equal(baseline.status, 'approved');
    assert.equal(baseline.approvedBy, 'tester');
    assert.ok(baseline.orchestrationHash, '批准时应记录编排 hash');

    // 批准之后两个门禁都应变绿
    assert.equal(run(root, 'check-workflow.js').code, 0);
    assert.equal(run(root, 'check-doc-baseline.js').code, 0);
  } finally {
    cleanup(root);
  }
});

// ── 结构化输出与占位词表 ────────────────────────────────────
test('check-doc-baseline --json：占位清单可被机器读取', () => {
  const root = mkProject({ overview: '# overview\n\n待补充\n' });
  try {
    const r = run(root, 'check-doc-baseline.js', '--allow-draft', '--json');
    const data = JSON.parse(r.out);
    assert.equal(data.status, 'draft');
    assert.equal(data.conclusion, 'Warning');
    assert.deepEqual(data.placeholderDocs, ['docs/project/overview.md']);
  } finally {
    cleanup(root);
  }
});

test('approve 拒绝：占位词表含「待定」', () => {
  const all = Object.fromEntries(NODES.map((id) => [id, 'awaiting-approval']));
  const root = mkProject({ sessionStatus: all, overview: '# overview\n\n接口方案待定\n' });
  try {
    const r = run(root, 'approve.js', '--as', 'tester');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /占位/);
    assert.match(r.out, /overview\.md/, '应列出仍含占位的具体文档，而不是只报一句总数');
  } finally {
    cleanup(root);
  }
});

// ── 会话推进 CLI ────────────────────────────────────────────
test('session：问题未清空不能置待确认，定稿后写入确认人', () => {
  const root = mkProject();
  const read = () =>
    JSON.parse(fs.readFileSync(path.join(root, '.ai/sessions/overview.json'), 'utf8'));
  try {
    assert.equal(run(root, 'session.js', 'overview', '--ask', '运营能否代客下单').code, 0);
    assert.equal(read().status, 'in-session');
    assert.equal(read().openQuestions.length, 1);

    const ready = run(root, 'session.js', 'overview', '--ready');
    assert.notEqual(ready.code, 0, ready.out);
    assert.match(ready.out, /待澄清/);

    assert.equal(run(root, 'session.js', 'overview', '--resolve', '1').code, 0);
    assert.equal(run(root, 'session.js', 'overview', '--draft', '范围已确认').code, 0);
    assert.equal(run(root, 'session.js', 'overview', '--ready').code, 0, '置待确认应成功');

    const fin = run(root, 'session.js', 'overview', '--finalize', '--as', 'tester');
    assert.equal(fin.code, 0, fin.out);
    assert.equal(read().status, 'finalized');
    assert.equal(read().confirmedBy, 'tester');
    assert.ok(read().finalizedCommit);
    assert.equal(run(root, 'check-workflow.js').code, 0, '经 CLI 定稿后编排门禁应通过');
  } finally {
    cleanup(root);
  }
});

test('session：依赖未定稿时拒绝 --finalize', () => {
  const root = mkProject();
  try {
    assert.equal(run(root, 'session.js', 'demo.design', '--draft', '设计初稿').code, 0);
    assert.equal(run(root, 'session.js', 'demo.design', '--ready').code, 0);
    const r = run(root, 'session.js', 'demo.design', '--finalize', '--as', 'tester');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /依赖未定稿/);
  } finally {
    cleanup(root);
  }
});

test('session：未知节点直接拒绝', () => {
  const root = mkProject();
  try {
    const r = run(root, 'session.js', 'nope', '--show');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /没有节点/);
  } finally {
    cleanup(root);
  }
});

test('session --prompt：渲染契约、完成标准与收尾命令', () => {
  const root = mkProject();
  try {
    const r = run(root, 'session.js', 'overview', '--prompt');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /会话开场：overview/);
    assert.match(r.out, /docs\/project\/overview\.md/);
    assert.match(r.out, /完成标准/);
    assert.match(r.out, /--draft/);
  } finally {
    cleanup(root);
  }
});

test('会话实证：awaiting-approval 但 round 0 / drafts 空 → Blocker', () => {
  const root = mkProject({ sessionStatus: { overview: 'awaiting-approval' } });
  try {
    const p = path.join(root, '.ai/sessions/overview.json');
    const s = JSON.parse(fs.readFileSync(p, 'utf8'));
    fs.writeFileSync(p, JSON.stringify({ ...s, round: 0, drafts: [] }, null, 2) + '\n');

    const r = run(root, 'check-workflow.js');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /round 为 0|缺少会话实证/);
  } finally {
    cleanup(root);
  }
});

// ── 提前写码 ────────────────────────────────────────────────
test('基线未批准就出现源码：阻断', () => {
  const root = mkProject();
  try {
    writeFile(root, 'src/index.js', 'export const x = 1;\n');
    const r = run(root, 'check-doc-baseline.js', '--allow-draft');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /src\/index\.js/);
  } finally {
    cleanup(root);
  }
});

test('sourceDirs 可配置：自定义目录同样被拦', () => {
  const root = mkProject({ sourceDirs: ['server'] });
  try {
    writeFile(root, 'server/app.ts', 'export const x = 1;\n');
    writeFile(root, 'src/legacy.js', 'export const y = 1;\n'); // 不在 sourceDirs，不拦
    const r = run(root, 'check-doc-baseline.js', '--allow-draft');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /server\/app\.ts/);
    assert.doesNotMatch(r.out, /src\/legacy\.js/);
  } finally {
    cleanup(root);
  }
});

// ── 文档结构模板 ────────────────────────────────────────────
const SPEC_TEMPLATE = `---
template: feature-spec
targets: docs/features/*/spec.md
requiredSections:
  - 需求列表
  - 验收标准
---
# {{feature}} spec
`;

test('文档结构：缺必填章节时起草期只告警', () => {
  const root = mkProject({
    spec: `# demo\n\n${OK}\n\n## 需求列表\n\n| 编号 | 需求 |\n| --- | --- |\n| DM-001 | 做事 |\n`,
  });
  try {
    writeFile(root, '.github/templates/feature-spec.md', SPEC_TEMPLATE);
    const r = run(root, 'check-doc-structure.js');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /验收标准/);
    assert.match(r.out, /Warning/);
  } finally {
    cleanup(root);
  }
});

test('文档结构：审批通过后缺章节即 Blocker', () => {
  const root = mkProject({
    spec: `# demo\n\n${OK}\n\n## 需求列表\n\n| 编号 | 需求 |\n| --- | --- |\n| DM-001 | 做事 |\n`,
  });
  try {
    writeFile(root, '.github/templates/feature-spec.md', SPEC_TEMPLATE);
    const baselinePath = path.join(root, '.ai/project-baseline.json');
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    Object.assign(baseline, { status: 'approved', approvedAt: 'x', approvedBy: 'tester', approvedCommit: head });
    fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n');

    const r = run(root, 'check-doc-structure.js');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /验收标准/);
    assert.match(r.out, /Blocker/);
  } finally {
    cleanup(root);
  }
});

test('文档结构：章节齐全即通过，标题带后缀也算存在', () => {
  const root = mkProject({
    spec: `# demo\n\n${OK}\n\n## 需求列表（FR）\n\n| DM-001 | 做事 |\n\n## 验收标准\n\n- AC-DM-001 完成\n`,
  });
  try {
    writeFile(root, '.github/templates/feature-spec.md', SPEC_TEMPLATE);
    const r = run(root, 'check-doc-structure.js');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /结论：Pass/);
  } finally {
    cleanup(root);
  }
});

test('session --prompt：注入结构模板的必填章节', () => {
  const root = mkProject();
  try {
    writeFile(root, '.github/templates/feature-spec.md', SPEC_TEMPLATE);
    const r = run(root, 'session.js', 'demo.spec', '--prompt');
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /必填章节/);
    assert.match(r.out, /## 验收标准/);
  } finally {
    cleanup(root);
  }
});
