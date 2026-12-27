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

const ROOT = path.resolve(__dirname, '..');
const WORKFLOW_FILE = path.join(ROOT, '.ai', 'workflow.json');

const results = [];
const add = (level, message) => results.push({ level, message });
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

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
      const dir = input.endsWith('/') ? input : input;
      for (const other of nodes) {
        if (other.id === n.id) continue;
        const doc = other.document || '';
        const hit = doc === dir || doc.startsWith(dir);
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
 */
function checkSessionIntegrity(sessions) {
  for (const [id, s] of Object.entries(sessions)) {
    if (s.status === 'finalized') {
      if (!s.confirmedBy || !s.confirmedAt || !s.finalizedCommit) {
        add('Blocker', `${id}: 会话为 finalized 但缺少 confirmedBy / confirmedAt / finalizedCommit（未经人确认不得定稿）`);
      }
      if ((s.openQuestions || []).length > 0) {
        add('Blocker', `${id}: 会话为 finalized 但仍有 ${s.openQuestions.length} 个未解决 openQuestions`);
      }
    }
    if (s.status === 'awaiting-approval' && (s.openQuestions || []).length > 0) {
      add('Blocker', `${id}: 会话为 awaiting-approval 但仍有 openQuestions，不应进入确认点`);
    }
  }
}

/**
 * 依赖校验只约束"进入确认点"与"定稿"两个时刻，不约束起草。
 * 允许并行起草（in-session / reopened），因为人的真实节奏常常是先让 AI 把一批
 * 文档草出来，再按依赖顺序逐份确认；把顺序卡在审批点上，既不耽误起草，也保住了
 * "下游不能拿未定稿的上游去交付"这条底线。
 */
function checkDependencies(wf, nodes, sessions) {
  const started = (s) => s && ['awaiting-approval', 'finalized'].includes(s.status);
  for (const n of nodes) {
    if (!started(sessions[n.id])) continue;
    for (const dep of n.dependsOn || []) {
      const depSession = sessions[dep];
      if (!depSession || depSession.status !== 'finalized') {
        add('Blocker', `${n.id}: 已${sessions[n.id].status === 'finalized' ? '定稿' : '进入确认点'}，但依赖 ${dep} 未 finalized，编排顺序被跳过`);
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
    const s = sessions[d.targetNode];
    if (d.status === 'resolved') {
      if (s.status !== 'finalized') {
        add('Blocker', `偏差 ${d.id}: 已标记 resolved，但 ${d.targetNode} 会话未 finalized（${s.status}）`);
      }
    } else if (d.status === 'open') {
      if (s.status !== 'reopened' && s.status !== 'in-session') {
        add('Blocker', `偏差 ${d.id}: 未回流到 ${d.targetNode} 会话（当前 ${s.status}），禁止收敛`);
      }
    } else {
      add('Blocker', `偏差 ${d.id}: status 必须为 open 或 resolved`);
    }
  }
  return deviations.length;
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
  checkSessionIntegrity(sessions);
  checkDependencies(wf, nodes, sessions);
  checkReopenedDownstream(nodes, sessions);
  const deviationCount = checkDeviations(wf, sessions);
  summarize(wf, sessions, deviationCount);
}

main();
