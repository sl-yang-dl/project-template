#!/usr/bin/env node
/**
 * ai:approve —— 一次批准整条 Phase A 的文档基线（批量确认点）。
 *
 * 背景：per-node 模式下每个节点都要人各确认一次，一份文档一个确认点；
 *       batch 模式下所有节点连续跑到 awaiting-approval，人只看一次汇总，本脚本一次置定稿 + 批基线。
 *
 * 用法：
 *   node scripts/approve.js                 # 在当前仓库批量批准
 *   node scripts/approve.js --root ../foo   # 指定仓库
 *   node scripts/approve.js --as "sl_yang"  # 记录批准人（默认取 git config user.name）
 *   node scripts/approve.js --dry-run       # 只打印将要做什么，不写文件
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const has = (name) => args.includes(`--${name}`);

const ROOT = path.resolve(flag('root', '.'));
const DRY = has('dry-run');
const PENDING = new Set(['awaiting-approval']);
const READY = new Set(['awaiting-approval', 'finalized']);
const APPROVED = new Set(['approved', 'implementing', 'completed']);

const errors = [];
const fail = (msg) => errors.push(msg);

const readJSON = (p, fallback = null) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
};
const writeJSON = (p, obj) => fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
const run = (cmd, cargs) => spawnSync(cmd, cargs, { cwd: ROOT, encoding: 'utf8' });
const git = (cargs) => {
  const r = run('git', cargs);
  return r.status === 0 ? r.stdout.trim() : null;
};

const wfPath = path.join(ROOT, '.ai', 'workflow.json');
const basePath = path.join(ROOT, '.ai', 'project-baseline.json');
const workflow = readJSON(wfPath);
const baseline = readJSON(basePath);
if (!workflow) {
  console.error('缺少 .ai/workflow.json，不是本模板的仓库。');
  process.exit(2);
}
if (!baseline) {
  console.error('缺少 .ai/project-baseline.json，不是本模板的仓库。');
  process.exit(2);
}

// ── 前置条件 ────────────────────────────────────────────────
if (APPROVED.has(baseline.status)) {
  console.log(`基线已是 ${baseline.status}，无需重复批准（文档改动后请先置回 reviewing 再批）。`);
  process.exit(0);
}

const sessionDir = path.join(ROOT, workflow.sessionDir || '.ai/sessions');
const nodes = workflow.nodes || [];
const pending = [];
const finalized = [];
for (const n of nodes) {
  const sPath = path.join(sessionDir, `${n.id}.json`);
  const s = readJSON(sPath);
  if (!s) {
    fail(`${n.id}: 缺少会话文件 .ai/sessions/${n.id}.json`);
    continue;
  }
  const status = s.status || 'not-started';
  if (!READY.has(status)) {
    fail(`${n.id}: 会话状态为 ${status}，Phase A 尚未跑完（需先经 document-session 跑到 awaiting-approval）`);
    continue;
  }
  if ((s.openQuestions || []).length) {
    fail(`${n.id}: 还有 ${s.openQuestions.length} 个未解决 openQuestions，不能批准`);
  }
  (status === 'finalized' ? finalized : pending).push({ node: n, session: s, sPath });
}

if (pending.length === 0 && finalized.length) {
  console.log(`全部 ${finalized.length} 个节点已定稿，仅需批基线。`);
}

// 门禁必须全绿：此刻基线还是 draft，用 --allow-draft 只放行"状态未批准"这一条，
// 必需文档缺失、占位、节点结构问题仍然是 Blocker / Warning。
// 文档门禁用 --json 输出：批准脚本读结构化结果，不再 grep 中文文案——
// 提示语一改就静默失效，是门禁最危险的坏法。
const docGate = run('node', ['scripts/check-doc-baseline.js', '--allow-draft', '--json']);
let docReport = null;
try {
  docReport = JSON.parse(docGate.stdout || '');
} catch {
  fail(`文档基线门禁未返回可解析的 JSON（退出码 ${docGate.status}）：\n${(docGate.stdout || '').trim().split('\n').slice(-6).join('\n')}`);
}
if (docReport) {
  // 批准 = 把文档定稿。占位内容在 draft 下只是 Warning，
  // 但批成 approved 之后就成了"批准了一份空文档"，所以这里升为硬拦截。
  const placeholders = docReport.placeholderDocs || [];
  if (placeholders.length && !has('force')) {
    fail(`仍有占位内容，不能批准：\n    ${placeholders.join('\n    ')}\n  补齐后重试，或加 --force 强行批准`);
  }
  const blockers = (docReport.results || []).filter((r) => r.level === 'Blocker');
  if (blockers.length || docGate.status !== 0) {
    fail(`文档基线门禁未通过：\n    ${blockers.map((b) => b.message).join('\n    ') || '（见 check-doc-baseline 输出）'}`);
  }
}

const wfGate = run('node', ['scripts/check-workflow.js']);
if (wfGate.status !== 0) {
  fail(`编排门禁未通过（退出码 ${wfGate.status}）：\n${(wfGate.stdout || '').trim().split('\n').slice(-6).join('\n')}`);
}

if (errors.length) {
  console.error('无法批准：');
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}

// ── 执行 ────────────────────────────────────────────────────
const head = git(['rev-parse', 'HEAD']);
if (!head) {
  console.error('无法读取 git HEAD（未提交或不在 git 仓库）。请先提交当前文档，再批准。');
  process.exit(1);
}
const approver = flag('as') || git(['config', 'user.name']) || 'human';
const now = new Date().toISOString();
const orchHash = crypto.createHash('sha256').update(fs.readFileSync(wfPath)).digest('hex');

if (DRY) {
  console.log(`[dry-run] 将定稿 ${pending.length} 个节点、批基线于 ${head.slice(0, 8)}（批准人 ${approver}）`);
  for (const p of pending) console.log(`  · ${p.node.id}  ${p.node.document}`);
  process.exit(0);
}

for (const { node, session, sPath } of pending) {
  session.status = 'finalized';
  session.openQuestions = session.openQuestions || [];
  session.confirmedBy = approver;
  session.confirmedAt = now;
  session.finalizedCommit = head;
  writeJSON(sPath, session);
}

baseline.status = 'approved';
baseline.approvedAt = now;
baseline.approvedBy = approver;
baseline.approvedCommit = head;
baseline.orchestrationHash = orchHash;
writeJSON(basePath, baseline);

console.log(`已批准：${pending.length} 个节点定稿 + 基线 approved`);
console.log(`批准人 ${approver}　提交 ${head.slice(0, 8)}　编排 hash ${orchHash.slice(0, 12)}`);
for (const { node } of pending) console.log(`  ✓ ${node.id}  ${node.document}`);
console.log('\n下一步：Phase B 可以开始写代码（npm run ai:status 看谁该动）。');
