#!/usr/bin/env node
'use strict';

/**
 * 项目进度视图：一眼看清"现在到哪了、下一步谁动"。
 *
 * 用法：node scripts/status.js
 * 只读 .ai/ 下三个文件，不修改任何东西，也不影响门禁退出码。
 */

const fs = require('node:fs');
const path = require('node:path');

const rootArg = process.argv.indexOf('--root');
const ROOT = rootArg > -1 && process.argv[rootArg + 1]
  ? path.resolve(process.argv[rootArg + 1])
  : path.resolve(__dirname, '..');
const readJSON = (rel) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  } catch {
    return null;
  }
};

function pad(s, width) {
  // 中文字符按 2 列估算，保证表格在终端里对齐
  const visual = [...String(s)].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
  return String(s) + ' '.repeat(Math.max(0, width - visual));
}

const NEXT = {
  'not-started': '发起会话',
  'in-session': '继续会话',
  'awaiting-approval': '人工确认定稿',
  'finalized': '—',
  'reopened': '修订后重走确认点',
};

function main() {
  const wf = readJSON('.ai/workflow.json');
  const baseline = readJSON('.ai/project-baseline.json');
  if (!wf) {
    console.log('缺少 .ai/workflow.json');
    process.exitCode = 1;
    return;
  }

  const status = baseline ? baseline.status : '(缺少基线)';
  console.log('');
  console.log(`项目：${path.basename(ROOT)}　　基线：${status}` +
    (baseline && baseline.approvedAt ? `（${baseline.approvedAt}，${baseline.approvedBy || '-'}）` : ''));
  if (baseline && baseline.approvedCommit) console.log(`批准提交：${baseline.approvedCommit.slice(0, 10)}`);
  console.log('─'.repeat(84));
  console.log(pad('节点', 26) + pad('状态', 20) + pad('轮次', 6) + pad('待澄清', 8) + pad('谁动', 14) + '下一步');
  console.log('─'.repeat(84));

  const byId = new Map((wf.nodes || []).map((n) => [n.id, n]));
  const sessions = {};
  for (const n of wf.nodes || []) {
    sessions[n.id] = readJSON(path.join(wf.sessionDir || '.ai/sessions', `${n.id}.json`)) || {};
  }

  let notStartedWithBlockedDeps = [];
  for (const n of wf.nodes || []) {
    const s = sessions[n.id] || {};
    const st = s.status || 'missing';
    const open = (s.openQuestions || []).length;
    let actor = st === 'awaiting-approval' ? '人' : st === 'finalized' ? '—' : 'Agent';
    let next = NEXT[st] || '补齐会话文件';
    if (st === 'in-session' && open > 0) next = `会话中，${open} 个待澄清待答`;
    if (st === 'not-started') {
      const blocked = (n.dependsOn || []).filter((d) => (sessions[d] || {}).status !== 'finalized');
      if (blocked.length) {
        next = `等上游定稿：${blocked.join(', ')}`;
        actor = '—';
        notStartedWithBlockedDeps.push(n.id);
      }
    }
    console.log(
      pad(n.id, 26) +
      pad(st, 20) +
      pad(s.round ?? '-', 6) +
      pad(open ? `${open}` : '0', 8) +
      pad(actor, 14) +
      next,
    );
  }

  const devs = wf.deviations || [];
  if (devs.length) {
    console.log('─'.repeat(84));
    for (const d of devs) {
      const affected = (d.affectedNodes || []).length ? `（影响 ${d.affectedNodes.join(', ')}）` : '';
      console.log(`偏差 ${d.id || '?'}: ${d.status} → ${d.targetNode}${affected}`);
    }
  }

  const statuses = Object.values(sessions).map((s) => s.status || 'missing');
  const count = (x) => statuses.filter((s) => s === x).length;
  const total = statuses.length;
  console.log('─'.repeat(84));
  console.log(
    `共 ${total} 个节点：定稿 ${count('finalized')} / 待确认 ${count('awaiting-approval')} / ` +
    `起草中 ${count('in-session')} / 重开 ${count('reopened')} / 未启动 ${count('not-started')}　偏差 ${devs.length}`,
  );

  let hint = '';
  if (!baseline || !['approved', 'implementing', 'completed'].includes(baseline.status)) {
    const pendingApproval = (wf.nodes || []).filter((n) => (sessions[n.id] || {}).status === 'awaiting-approval').length;
    hint = pendingApproval
      ? `下一步：逐份确认 ${pendingApproval} 份待批准文档；全部定稿后跑 documentation-audit，再批准基线。`
      : '下一步：按依赖顺序发起未启动节点的会话。';
  } else if (count('reopened') || devs.some((d) => d.status === 'open')) {
    hint = '下一步：处理未收敛偏差（修订 reopened 节点 → 重走确认点 → 偏差置 resolved）。';
  } else if (count('finalized') === total) {
    hint = '下一步：按 docs/features/*/tasks.md 顺序实施（Phase B），完事跑 ai:check。';
  } else {
    hint = '下一步：推进起草中的节点。';
  }
  console.log(hint);
  console.log('');
}

main();
