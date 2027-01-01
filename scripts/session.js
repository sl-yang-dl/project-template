#!/usr/bin/env node
'use strict';

/**
 * 会话推进 CLI：把 .ai/sessions/<node>.json 的状态迁移变成命令，而不是手写 JSON。
 *
 * 为什么需要：门禁能查"finalized 必须有 confirmedBy"，但"推进会话"这个动作本身
 * 没有任何工具，Agent 或人都可以直接编辑 JSON 绕过所有语义。收进命令后：
 * - confirmedBy / confirmedAt / finalizedCommit 只能由 --finalize 写入；
 * - round / drafts / openQuestions 结构统一，不会各写各的；
 * - 定稿前自动校验依赖已 finalized（与 check-workflow.js 同一条规则）。
 *
 * 这是约定与防手误，不是权限隔离：真正防止绕过仍靠 CI 必需检查 + 分支保护 + PR 审批。
 *
 * 用法：
 *   node scripts/session.js <node> --prompt                输出本轮开场 prompt（可直接粘给 AI）
 *   node scripts/session.js <node> --show                  查看当前会话
 *   node scripts/session.js <node> --ask "问题"             追加待澄清问题（→ in-session）
 *   node scripts/session.js <node> --resolve 2|all          解决第 2 个（从 1 起）或全部问题
 *   node scripts/session.js <node> --draft "本轮结论"        追加草稿、round+1（→ in-session）
 *   node scripts/session.js <node> --ready                  置 awaiting-approval（要求问题清空）
 *   node scripts/session.js <node> --reopen                 偏差回流：置 reopened，清确认字段
 *   node scripts/session.js <node> --finalize --as "名字"    人工定稿：写确认人与提交
 *
 * 通用参数：--root <路径>　--dry-run
 * 退出码：0 成功；1 前置条件不满足或用法错误。
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { requiredSectionsFor } = require('./doc-templates');

const ACTIONS = ['prompt', 'show', 'ask', 'resolve', 'draft', 'ready', 'reopen', 'finalize'];
const VALUED = new Set(['root', 'ask', 'resolve', 'draft', 'as']);
const argv = process.argv.slice(2);

const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i > -1 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null;
};
const has = (name) => argv.includes(`--${name}`);

const ROOT = path.resolve(flag('root') || path.join(__dirname, '..'));
const DRY = has('dry-run');

function usage(code = 1) {
  console.log('用法：node scripts/session.js <node> --prompt|--show|--ask "问题"|--resolve 2|all|--draft "结论"|--ready|--reopen|--finalize [--as 名字]');
  process.exitCode = code;
}

// 位置参数：既不是 --flag，也不是某个带值选项的值
let nodeId = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    if (VALUED.has(a.slice(2))) i++;
    continue;
  }
  if (!nodeId) nodeId = a;
}

const actions = ACTIONS.filter((a) => has(a));
const workflowFile = path.join(ROOT, '.ai', 'workflow.json');

const readJSON = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};
const writeJSON = (p, obj) => fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
const fail = (msg) => {
  console.error(`✗ ${msg}`);
  process.exitCode = 1;
};
const git = (args) => {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};

const workflow = readJSON(workflowFile);
if (!workflow) {
  fail('缺少 .ai/workflow.json，不是本模板的仓库。');
  return;
}
if (!nodeId) {
  usage();
  return;
}
if (actions.length !== 1) {
  fail(`一次只能做一个动作，当前：${actions.length ? actions.map((a) => `--${a}`).join(' ') : '(未指定)'}`);
  usage();
  return;
}

const node = (workflow.nodes || []).find((n) => n.id === nodeId);
if (!node) {
  fail(`编排清单里没有节点 ${nodeId}。可用节点：${(workflow.nodes || []).map((n) => n.id).join(', ')}`);
  return;
}

const sessionDir = path.join(ROOT, workflow.sessionDir || '.ai/sessions');
const sessionPath = path.join(sessionDir, `${nodeId}.json`);
const session = readJSON(sessionPath);
if (!session) {
  fail(`缺少会话文件 ${path.relative(ROOT, sessionPath)}`);
  return;
}
if (session.node !== nodeId || session.document !== node.document) {
  fail(`会话文件的 node/document 与编排清单不一致（${session.node} / ${session.document}）`);
  return;
}

const action = actions[0];
const status = session.status || 'not-started';

// 定稿之后只有 --reopen 能改：否则"已确认"会被后续草稿悄悄覆盖。
if (status === 'finalized' && !['prompt', 'show', 'reopen'].includes(action)) {
  fail(`${nodeId} 已 finalized，需先 --reopen 才能继续修订`);
  return;
}

const nextRound = () => (Number.isInteger(session.round) ? session.round : 0) + 1;

function save(update, describe) {
  const before = JSON.stringify(session);
  Object.assign(session, update);
  if (JSON.stringify(session) === before) {
    console.log(`${nodeId}：无变化（${describe}）`);
    return;
  }
  if (DRY) {
    console.log(`[dry-run] ${nodeId}：${describe}`);
    return;
  }
  writeJSON(sessionPath, session);
  console.log(`${nodeId}：${describe}`);
}

/**
 * 开场 prompt：把节点契约、输入、完成标准与当前会话状态渲染成一段可直接粘贴给任意 AI 的开场白。
 * 目的：多轮会话不再靠人脑组织"这一轮从哪开始"。
 */
function buildPrompt() {
  const out = [];
  const drafts = session.drafts || [];
  const questions = session.openQuestions || [];

  out.push(`# 会话开场：${nodeId}`);
  out.push('');
  out.push(`你是 ${node.role || '文档 Agent'}，本轮只负责一份文档：\`${node.document}\`（节点 \`${nodeId}\`）。`);
  out.push('');

  out.push('## 先恢复上下文');
  for (const input of node.inputs || []) {
    out.push(`- ${input.startsWith('docs/') ? '读' : '依据'}：${input}`);
  }
  out.push(`- 会话状态：\`.ai/sessions/${nodeId}.json\`（当前 ${status}，已进行 ${session.round || 0} 轮）`);
  if (node.agent) out.push(`- 角色契约：\`${node.agent}\``);
  if ((node.skills || []).length) out.push(`- 工作方法：${node.skills.join('、')}`);
  if ((node.speckitCommands || []).length) out.push(`- 可用的 Spec Kit 命令：${node.speckitCommands.join('、')}`);
  out.push('');

  out.push('## 完成标准（全部满足才能进入确认点）');
  (node.doneCriteria || []).forEach((c, i) => out.push(`${i + 1}. ${c}`));
  out.push('');

  // 结构模板是章节的唯一来源：先把"必须有哪几节"写进开场白，
  // 免得 Agent 自由发挥后再被 check-doc-structure 拦回来。
  const sections = requiredSectionsFor(ROOT, node.document);
  if (sections.length) {
    out.push('## 必填章节（来自 .github/templates，缺一节就过不了门禁）');
    sections.forEach((s) => out.push(`- ## ${s}`));
    out.push('');
  }

  if (questions.length) {
    out.push('## 未解决的待澄清问题（不猜测，先问人）');
    questions.forEach((q, i) => out.push(`${i + 1}. ${q}`));
    out.push('');
  }

  if (drafts.length) {
    out.push('## 上一轮结论');
    drafts.slice(-3).forEach((d) => out.push(`- 第 ${d.round} 轮：${d.summary}`));
    out.push('');
  }

  out.push('## 约束');
  out.push(`- 只写 \`${node.document}\` 与 \`.ai/sessions/${nodeId}.json\`，不碰其它节点的文档。`);
  out.push('- 需求不明确必须提问，不擅自补充业务规则；不生成业务源代码。');
  out.push('- 定稿由人执行，你只能把会话推到待确认。');
  out.push('');

  out.push('## 收尾（本轮结束时执行）');
  out.push('```bash');
  out.push(`npm run ai:session -- ${nodeId} --draft "本轮结论一句话"`);
  out.push(`npm run ai:session -- ${nodeId} --ready`);
  out.push('```');
  return out.join('\n');
}

switch (action) {
  case 'prompt': {
    console.log(buildPrompt());
    if (status === 'finalized') console.log('\n> 该节点已定稿；如需修订先 `--reopen`。');
    break;
  }

  case 'show': {
    console.log(`${nodeId}　${session.status}　round ${session.round}`);
    console.log(`文档：${node.document}`);
    if (session.confirmedBy) console.log(`确认：${session.confirmedBy} @ ${session.confirmedAt}（${String(session.finalizedCommit || '').slice(0, 8)}）`);
    const questions = session.openQuestions || [];
    console.log(`待澄清（${questions.length}）：`);
    questions.forEach((q, i) => console.log(`  ${i + 1}. ${q}`));
    const drafts = session.drafts || [];
    if (drafts.length) {
      console.log(`草稿（${drafts.length} 轮）：`);
      for (const d of drafts.slice(-5)) console.log(`  r${d.round} ${d.summary}${d.commit ? ` @${String(d.commit).slice(0, 8)}` : ''}`);
    }
    break;
  }

  case 'ask': {
    const question = flag('ask');
    if (!question) {
      fail('--ask 需要一个具体问题，例如：--ask "运营能否代客下单"');
      break;
    }
    // 变更必须经 update 传入：save 会先做快照比较，直接改 session 会被判成"无变化"而丢写。
    const questions = [...(session.openQuestions || []), question];
    save({ openQuestions: questions, status: 'in-session' }, `新增待澄清问题（共 ${questions.length} 个）→ in-session`);
    break;
  }

  case 'resolve': {
    const arg = flag('resolve');
    const questions = session.openQuestions || [];
    if (!arg) {
      fail('--resolve 需要序号（从 1 起）或 all');
      break;
    }
    if (questions.length === 0) {
      console.log(`${nodeId}：没有待澄清问题`);
      break;
    }
    let remaining;
    if (arg === 'all') {
      remaining = [];
    } else {
      const index = Number(arg);
      if (!Number.isInteger(index) || index < 1 || index > questions.length) {
        fail(`--resolve ${arg} 越界：当前有 ${questions.length} 个问题`);
        break;
      }
      remaining = questions.filter((_, i) => i !== index - 1);
    }
    save({ openQuestions: remaining }, `已解决待澄清问题，剩 ${remaining.length} 个`);
    break;
  }

  case 'draft': {
    const summary = flag('draft');
    if (!summary) {
      fail('--draft 需要本轮结论摘要');
      break;
    }
    const round = nextRound();
    const commit = git(['rev-parse', '--short=8', 'HEAD']);
    const drafts = [...(session.drafts || []), { round, summary, ...(commit ? { commit } : {}) }];
    // reopened 保持 reopened：下游仍然需要重新确认，不能被一次草稿悄悄解除阻塞。
    const next = status === 'reopened' ? 'reopened' : 'in-session';
    save({ drafts, round, status: next }, `第 ${round} 轮草稿落盘 → ${next}`);
    break;
  }

  case 'ready': {
    if (status === 'not-started') {
      fail(`${nodeId} 还没开始会话：先 --draft 落一轮草稿，再置待确认`);
      break;
    }
    const questions = session.openQuestions || [];
    if (questions.length) {
      fail(`还有 ${questions.length} 个待澄清问题，不能进入确认点：\n  ${questions.map((q) => `- ${q}`).join('\n  ')}`);
      break;
    }
    save({ status: 'awaiting-approval' }, '→ awaiting-approval（等待人工确认）');
    break;
  }

  case 'reopen': {
    save(
      { status: 'reopened', confirmedBy: null, confirmedAt: null, finalizedCommit: null },
      '→ reopened（确认字段已清空，修订后重走确认点）',
    );
    break;
  }

  case 'finalize': {
    if (!['awaiting-approval', 'in-session', 'reopened'].includes(status)) {
      fail(`${nodeId} 当前为 ${status}，不能直接定稿`);
      break;
    }
    const questions = session.openQuestions || [];
    if (questions.length) {
      fail(`还有 ${questions.length} 个待澄清问题，不能定稿`);
      break;
    }
    // 与 check-workflow.js 同一条规则：定稿必须依赖已定稿。
    const blocked = [];
    for (const dep of node.dependsOn || []) {
      const depSession = readJSON(path.join(sessionDir, `${dep}.json`));
      if (!depSession || depSession.status !== 'finalized') blocked.push(dep);
    }
    if (blocked.length) {
      fail(`依赖未定稿，不能定稿：${blocked.join(', ')}`);
      break;
    }
    const head = git(['rev-parse', 'HEAD']);
    if (!head) {
      fail('无法读取 git HEAD：先提交当前文档，再定稿');
      break;
    }
    const approver = flag('as') || git(['config', 'user.name']);
    if (!approver) {
      fail('缺少确认人：用 --as "你的名字" 指定（脚本不会自己发明一个批准人）');
      break;
    }
    const now = new Date().toISOString();
    save(
      { status: 'finalized', confirmedBy: approver, confirmedAt: now, finalizedCommit: head },
      `→ finalized（确认人 ${approver}，提交 ${head.slice(0, 8)}）`,
    );
    if (!DRY) console.log('下一步：全部节点定稿后跑 npm run ai:approve 批准基线。');
    break;
  }

  default:
    usage();
}
