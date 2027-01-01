#!/usr/bin/env node
'use strict';

/**
 * 编排与会话一致性检查（Workflow Gate 骨架）
 *
 * 运行：node scripts/check-workflow.js
 *      （npm 项目可加 "ai:workflow:check": "node scripts/check-workflow.js"）
 *
 * 校验 .ai/workflow.json 定义的编排是否可运行：
 * - 每个节点的 Agent 契约、目标文档、Skills、会话文件是否齐全且互相一致
 * - 依赖顺序是否被跳过（已启动节点的 dependsOn 是否全部 finalized）
 * - 闭环偏差是否已回流到目标节点会话并收敛
 *
 * 不校验文档内容质量（由 documentation-audit / 人工审查负责），
 * 也不承担会话运行；多轮会话由 Copilot / Agent 运行时承载。
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const rootArg = process.argv.indexOf('--root');
const ROOT = rootArg > -1 && process.argv[rootArg + 1]
  ? path.resolve(process.argv[rootArg + 1])
  : path.resolve(__dirname, '..');
const WORKFLOW_FILE = path.join(ROOT, '.ai', 'workflow.json');

const results = [];
const add = (level, message) => results.push({ level, message });
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

/** 某个提交改动的文件清单；git 不可用（浅克隆 / 无仓库）时返回 null，不因此报错。 */
function changedFiles(commit) {
  try {
    return execFileSync('git', ['show', '--name-only', '--pretty=format:', commit], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return null;
  }
}

function checkNodes(wf) {
  const nodes = wf.nodes || [];
  const onDemand = wf.onDemandNodes || [];
  const ids = new Set([...nodes, ...onDemand].map((n) => n.id));
  const sessions = {};

  if (nodes.length === 0) add('Blocker', '编排清单没有任何节点');

  for (const n of nodes) {
    if (!n.id || !n.document || !n.agent) {
      add('Blocker', `节点字段不完整：${JSON.stringify(n)}`);
      continue;
    }
    if (!exists(n.agent)) add('Blocker', `${n.id}: 缺少 Agent 契约 ${n.agent}`);
    if (!exists(n.document)) add('Blocker', `${n.id}: 目标文档不存在 ${n.document}`);

    for (const skill of n.skills || []) {
      if (!exists(path.join(wf.skillsDir || '.github/skills', skill, 'SKILL.md'))) {
        add('Blocker', `${n.id}: 引用的 Skill 不存在 ${skill}`);
      }
    }
    for (const cmd of n.speckitCommands || []) {
      if (!(wf.speckitCommands || []).includes(cmd)) {
        add('Blocker', `${n.id}: 未在清单登记的 Spec Kit 命令 ${cmd}`);
      }
    }
    if (n.handoff && !ids.has(n.handoff)) {
      add('Blocker', `${n.id}: handoff 指向未定义节点 ${n.handoff}`);
    }
    for (const dep of n.dependsOn || []) {
      if (!ids.has(dep)) add('Blocker', `${n.id}: dependsOn 指向未定义节点 ${dep}`);
    }

    const sessionFile = path.join(wf.sessionDir || '.ai/sessions', `${n.id}.json`);
    if (!exists(sessionFile)) {
      add('Blocker', `${n.id}: 缺少会话状态文件 ${sessionFile}`);
      continue;
    }
    let s;
    try {
      s = readJSON(sessionFile);
    } catch (err) {
      add('Blocker', `${n.id}: 会话文件解析失败 ${err.message}`);
      continue;
    }
    sessions[n.id] = s;
    if (s.node !== n.id || s.document !== n.document) {
      add('Blocker', `${n.id}: 会话文件的 node/document 与编排清单不一致`);
    }
    if (!(wf.sessionStates || []).includes(s.status)) {
      add('Blocker', `${n.id}: 非法会话状态 ${s.status}`);
    }
  }

  for (const n of onDemand) {
    if (!exists(n.agent)) add('Blocker', `${n.id}(按需): 缺少 Agent 契约 ${n.agent}`);
    for (const skill of n.skills || []) {
      if (!exists(path.join(wf.skillsDir || '.github/skills', skill, 'SKILL.md'))) {
        add('Blocker', `${n.id}(按需): 引用的 Skill 不存在 ${skill}`);
      }
    }
  }

  return { nodes, sessions };
}

/**
 * 节点声明的 inputs 如果是文档路径，其对应节点必须出现在依赖链路上。
 * 否则会出现"设计声称读了规范，但规范其实还没定稿"的缝。
 */
function checkInputsAreDependencies(nodes) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const transitive = (id) => {
    const seen = new Set();
    const queue = [...(byId.get(id)?.dependsOn || [])];
    while (queue.length) {
      const cur = queue.shift();
      if (seen.has(cur)) continue;
      seen.add(cur);
      queue.push(...(byId.get(cur)?.dependsOn || []));
    }
    return seen;
  };

  for (const n of nodes) {
    const deps = transitive(n.id);
    for (const input of n.inputs || []) {
      if (typeof input !== 'string' || !input.startsWith('docs/')) continue;
      for (const other of nodes) {
        if (other.id === n.id) continue;
        const doc = other.document || '';
        const hit = doc === input || doc.startsWith(input);
        if (hit && !deps.has(other.id)) {
          add('Blocker', `${n.id}: inputs 引用了 ${input}（节点 ${other.id}），但它不在依赖链路上`);
        }
      }
    }
  }
}

/**
 * 会话状态的语义校验：finalized 必须有人的确认痕迹，且不得遗留待澄清问题。
 * 防止 Agent 自己把节点从 in-session 直接写成 finalized 绕过确认点。
 *
 * 还要有"会话真的发生过"的实证：确认点与定稿都要求至少一轮草稿。
 * 否则直接手写 JSON（round 0、drafts 空、confirmedBy 随手填）就能绕过整套流程。
 */
function checkSessionIntegrity(nodes, sessions) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const [id, s] of Object.entries(sessions)) {
    const node = byId.get(id) || {};
    const round = Number.isInteger(s.round) ? s.round : 0;
    const drafts = Array.isArray(s.drafts) ? s.drafts : [];

    if (s.status === 'finalized' || s.status === 'awaiting-approval') {
      if (round < 1) {
        add('Blocker', `${id}: 状态为 ${s.status} 但 round 为 0，没有任何会话轮次（不得直接写状态）`);
      }
      if (drafts.length === 0) {
        add('Blocker', `${id}: 状态为 ${s.status} 但 drafts 为空，缺少会话实证（用 npm run ai:session -- ${id} --draft 落一轮）`);
      }
    }

    if (s.status === 'finalized') {
      if (!s.confirmedBy || !s.confirmedAt || !s.finalizedCommit) {
        add('Blocker', `${id}: 会话为 finalized 但缺少 confirmedBy / confirmedAt / finalizedCommit（未经人确认不得定稿）`);
      }
      if ((s.openQuestions || []).length > 0) {
        add('Blocker', `${id}: 会话为 finalized 但仍有 ${s.openQuestions.length} 个未解决 openQuestions`);
      }
      // 定稿提交没碰过这份文档，通常是"审阅后未编辑就定稿"——不阻断，但值得看一眼。
      if (s.finalizedCommit && node.document) {
        const files = changedFiles(s.finalizedCommit);
        if (files && !files.includes(node.document)) {
          add('Warning', `${id}: 定稿提交 ${String(s.finalizedCommit).slice(0, 8)} 未改动 ${node.document}，确认是否为审阅后未编辑即定稿`);
        }
      }
    }

    if (s.status === 'awaiting-approval' && (s.openQuestions || []).length > 0) {
      add('Blocker', `${id}: 会话为 awaiting-approval 但仍有 openQuestions，不应进入确认点`);
    }
  }
}

/**
 * 依赖校验只约束"定稿"这一个时刻，不约束起草，也不约束排队等人审。
 * - 起草（in-session / reopened）：允许并行，人的真实节奏是先让 AI 草一批再逐份确认。
 * - 排队审批（awaiting-approval）：允许，人可以对一批文档一次性审。
 * - 定稿（finalized）：必须依赖已 finalized——下游不能拿未定稿的上游去交付。
 */
function checkDependencies(wf, nodes, sessions) {
  const started = (s) => s && s.status === 'finalized';
  for (const n of nodes) {
    if (!started(sessions[n.id])) continue;
    for (const dep of n.dependsOn || []) {
      const depSession = sessions[dep];
      if (!depSession || depSession.status !== 'finalized') {
        add('Blocker', `${n.id}: 已定稿，但依赖 ${dep} 未 finalized，编排顺序被跳过`);
      }
    }
  }
}

/** 上游节点重开后，传递下游不能仍停留在 finalized。 */
function checkReopenedDownstream(nodes, sessions) {
  const direct = (id) => nodes.filter((n) => (n.dependsOn || []).includes(id)).map((n) => n.id);
  for (const id of Object.keys(sessions)) {
    if (sessions[id].status !== 'reopened') continue;
    const seen = new Set();
    const queue = direct(id);
    while (queue.length) {
      const cur = queue.shift();
      if (seen.has(cur)) continue;
      seen.add(cur);
      queue.push(...direct(cur));
    }
    for (const d of seen) {
      if (sessions[d] && sessions[d].status === 'finalized') {
        add('Blocker', `${id} 已重开，下游 ${d} 仍为 finalized，需重新确认后才能收敛`);
      }
    }
  }
}

function checkDeviations(wf, sessions) {
  const deviations = wf.deviations || [];
  for (const d of deviations) {
    if (!d.targetNode || !sessions[d.targetNode]) {
      add('Blocker', `偏差 ${d.id || '(无 id)'}: targetNode 未指向有效节点 ${d.targetNode}`);
      continue;
    }
    // affectedNodes：这条偏差还波及哪些节点。不全列出来，下游就会拿着旧结论交付。
    const affected = Array.isArray(d.affectedNodes) ? d.affectedNodes : [];
    for (const node of affected) {
      if (!sessions[node]) {
        add('Blocker', `偏差 ${d.id}: affectedNodes 含未定义节点 ${node}`);
      }
    }
    const s = sessions[d.targetNode];
    if (d.status === 'resolved') {
      if (s.status !== 'finalized') {
        add('Blocker', `偏差 ${d.id}: 已标记 resolved，但 ${d.targetNode} 会话未 finalized（${s.status}）`);
      }
      for (const node of affected) {
        if (node === d.targetNode || !sessions[node]) continue;
        if (sessions[node].status !== 'finalized') {
          add('Blocker', `偏差 ${d.id}: 已标记 resolved，但受影响节点 ${node} 未 finalized（${sessions[node].status}）`);
        }
      }
    } else if (d.status === 'open') {
      if (s.status !== 'reopened' && s.status !== 'in-session') {
        add('Blocker', `偏差 ${d.id}: 未回流到 ${d.targetNode} 会话（当前 ${s.status}），禁止收敛`);
      }
      for (const node of affected) {
        if (node === d.targetNode || !sessions[node]) continue;
        if (sessions[node].status === 'finalized') {
          add('Blocker', `偏差 ${d.id}: 受影响节点 ${node} 仍为 finalized，需置 reopened 或重新确认`);
        }
      }
    } else {
      add('Blocker', `偏差 ${d.id}: status 必须为 open 或 resolved`);
    }
  }
  return deviations.length;
}

/**
 * 功能目录与编排节点的双向校验。
 * - workflow 有节点但文档缺文件：checkNodes 已报。
 * - 文档已存在但编排里没有节点：这里报——否则新功能会游离在流程外（有文档、没会话、没人跑）。
 * - .ai/sessions 里存在孤立会话文件：报 Warning。
 */
function checkFeatureCoverage(wf, nodes) {
  if (!exists('.ai/project-baseline.json')) return;
  let baseline;
  try {
    baseline = readJSON('.ai/project-baseline.json');
  } catch {
    return;
  }
  const featureDir = baseline.featureDir || 'docs/features';
  const artifacts = baseline.requiredFeatureArtifacts || ['spec.md', 'design.md', 'tasks.md'];
  const absDir = path.join(ROOT, featureDir);
  if (fs.existsSync(absDir)) {
    const features = fs
      .readdirSync(absDir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    const documented = new Set(nodes.map((n) => n.document));
    for (const feature of features) {
      for (const artifact of artifacts) {
        const rel = `${featureDir}/${feature}/${artifact}`;
        if (fs.existsSync(path.join(ROOT, rel)) && !documented.has(rel)) {
          add('Blocker', `功能 ${feature} 的 ${artifact} 已存在，但 workflow.json 没有对应节点（新功能游离在流程外）`);
        }
      }
    }
  }

  const sessionDir = wf.sessionDir || '.ai/sessions';
  const ids = new Set(nodes.map((n) => n.id));
  if (fs.existsSync(path.join(ROOT, sessionDir))) {
    for (const file of fs.readdirSync(path.join(ROOT, sessionDir))) {
      if (!file.endsWith('.json')) continue;
      const id = file.replace(/\.json$/, '');
      if (!ids.has(id)) add('Warning', `${sessionDir}/${file}: 孤立会话文件（workflow.json 无对应节点）`);
    }
  }
}

function summarize(wf, sessions, deviationCount) {
  const counts = {};
  for (const s of Object.values(sessions)) counts[s.status] = (counts[s.status] || 0) + 1;
  const total = Object.keys(sessions).length;
  const pending = counts['not-started'] || 0;

  console.log('编排与会话检查 / Workflow Check');
  console.log('─'.repeat(64));
  for (const r of results) console.log(`[${r.level.padEnd(7)}] ${r.message}`);
  if (results.length === 0) console.log('[Pass   ] 编排结构完整，节点/契约/Skill/会话一致');
  console.log('─'.repeat(64));
  console.log(`节点：${total}　未启动：${pending}　已定稿：${counts['finalized'] || 0}　重开：${counts['reopened'] || 0}　偏差：${deviationCount}`);

  const blockers = results.filter((r) => r.level === 'Blocker').length;
  if (blockers) {
    console.log(`结论：Blocker（${blockers}）—— 编排不可运行，禁止进入下一节点 / Phase B。`);
    process.exitCode = 1;
  } else if (pending === total) {
    console.log('结论：Pass（结构校验通过）—— 编排尚未启动，等待人按清单发起第一个 Agent 会话。');
  } else if ((counts['finalized'] || 0) === total) {
    console.log('结论：Pass —— 全部节点已定稿，无未回流偏差。');
  } else {
    console.log(
      `结论：Warning —— 编排进行中（起草中 ${counts['in-session'] || 0} / 待确认 ${counts['awaiting-approval'] || 0} / 重开 ${counts['reopened'] || 0}），尚无 Blocker。`,
    );
  }
}

function main() {
  if (!exists('.ai/workflow.json')) {
    add('Blocker', '缺少 .ai/workflow.json 编排清单');
    summarize({}, {}, 0);
    return;
  }
  let wf;
  try {
    wf = readJSON('.ai/workflow.json');
  } catch (err) {
    add('Blocker', `.ai/workflow.json 解析失败：${err.message}`);
    summarize({}, {}, 0);
    return;
  }
  const { nodes, sessions } = checkNodes(wf);
  checkInputsAreDependencies(nodes);
  checkSessionIntegrity(nodes, sessions);
  checkDependencies(wf, nodes, sessions);
  checkReopenedDownstream(nodes, sessions);
  checkFeatureCoverage(wf, nodes);
  const deviationCount = checkDeviations(wf, sessions);
  summarize(wf, sessions, deviationCount);
}

main();
