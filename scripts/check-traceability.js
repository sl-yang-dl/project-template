#!/usr/bin/env node
'use strict';

/**
 * 追踪链检查：BR → 需求 → 设计落点 → 任务 → 验收标准 的引用完整性。
 *
 * 用法：
 *   node scripts/check-traceability.js            # 只告警，退出码 0
 *   node scripts/check-traceability.js --strict   # 有问题即退出码 1
 *
 * 这是轻量正则扫描，不是语义分析：它查"编号有没有闭合"，
 * 查不出"设计写得对不对"——后者仍归 documentation-audit 与人工。
 *
 * 检查项：
 * - 每条需求在 design.md 里是否有落点
 * - 每条需求在 tasks.md 里是否被任务覆盖
 * - spec 是否写了验收标准（AC-xxx）
 * - 文档引用的 BR-xxx 是否在 domain.md 中定义
 * - design / tasks 是否引用了 spec 中不存在的需求编号
 */

const fs = require('node:fs');
const path = require('node:path');

const rootArg = process.argv.indexOf('--root');
const ROOT = rootArg > -1 && process.argv[rootArg + 1]
  ? path.resolve(process.argv[rootArg + 1])
  : path.resolve(__dirname, '..');
const STRICT = process.argv.includes('--strict');
// 需求编号支持多段前缀：`UM-001`、`FR-OC-001`、`QB-002`
const ID = /\b((?:[A-Z][A-Z0-9]{1,9}-)+)(\d{2,})\b/g;
// 这些前缀是"编号体系里的容器"，不是需求本身
const NON_REQUIREMENT = new Set(['BR', 'AC', 'T', 'ADR', 'DEV', 'DB', 'API', 'HTTP', 'RFC', 'ISO', 'GB', 'UTC']);
// `AC-UM-004`、`T-UM-001`、`BR-002` 里嵌着的 `UM-004` 是引用，不是需求编号本身。
// 提取需求前先把这些容器编号整体剥掉，避免把 AC 序号误当成需求。
const CONTAINER_ID = /\b(?:AC|T|BR|ADR|DEV|DB)-[A-Za-z0-9-]*?\d{1,}\b/g;

const results = [];
const add = (level, message, feature) => results.push({ level, message, feature });

const read = (rel) => {
  const abs = path.join(ROOT, rel);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
};

/**
 * "定义位置"提取：需求编号出现在表格第一列、标题、或列表项开头，
 * 才算这个功能自己的需求。正文中顺带提到的编号（比如"沿用 QB-002"）是引用，不算定义。
 */
function definitionsIn(text) {
  const out = new Set();
  const re = /^(?:\|\s*|#{2,6}\s*|[-*]\s+)(?:\*\*)?((?:[A-Z][A-Z0-9]{1,9}-)+)(\d{2,})\b/gm;
  for (const m of text.matchAll(re)) {
    const prefix = m[1].replace(/-$/, '');
    if (NON_REQUIREMENT.has(prefix.split('-')[0])) continue;
    out.add(`${prefix}-${m[2]}`);
  }
  return out;
}

function idsIn(text, prefixFilter) {
  const out = new Set();
  const cleaned = text.replace(CONTAINER_ID, ' ');
  for (const m of cleaned.matchAll(ID)) {
    const prefix = m[1].replace(/-$/, '');
    if (NON_REQUIREMENT.has(prefix.split('-')[0])) continue;
    if (!/^\d{2,}$/.test(m[2])) continue;
    if (prefixFilter && !prefixFilter.has(prefix)) continue;
    out.add(`${prefix}-${m[2]}`);
  }
  return out;
}

function main() {
  const baseline = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(ROOT, '.ai', 'project-baseline.json'), 'utf8'));
    } catch {
      return null;
    }
  })();
  const featureDir = (baseline && baseline.featureDir) || 'docs/features';
  const domain = read('docs/project/domain.md');

  const absDir = path.join(ROOT, featureDir);
  if (!fs.existsSync(absDir)) {
    console.log(`功能目录不存在：${featureDir}/，无需检查追踪链。`);
    return;
  }

  const features = fs
    .readdirSync(absDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  let checked = 0;
  const drafting = []; // 还没有任何需求编号：Phase A 未起草，不算断链
  for (const feature of features) {
    const spec = read(`${featureDir}/${feature}/spec.md`);
    const design = read(`${featureDir}/${feature}/design.md`);
    const tasks = read(`${featureDir}/${feature}/tasks.md`);
    if (!spec) {
      add('Warning', `${feature}: 缺少 spec.md，无法检查追踪链`, feature);
      continue;
    }
    checked++;

    // 需求编号集合：以 spec 里"定义位置"出现的编号为准（排除容器前缀与顺带引用）
    const reqs = definitionsIn(spec);
    if (reqs.size === 0) {
      drafting.push(feature);
      continue;
    }
    const prefixes = new Set([...reqs].map((r) => r.replace(/-\d+$/, '')));

    if (!/\bAC-[A-Za-z0-9-]*\d{2,}\b/.test(spec)) {
      add('Warning', `${feature}/spec.md: 有 ${reqs.size} 条需求但没有任何 AC-xxx 验收标准`, feature);
    }

    // 设计落点
    if (!design) {
      add('Blocker', `${feature}: 缺少 design.md（每个需求都需要设计落点）`, feature);
    } else {
      const designReqs = idsIn(design, prefixes);
      for (const r of reqs) {
        if (!designReqs.has(r)) add('Warning', `${feature}: 需求 ${r} 在 design.md 中没有落点`, feature);
      }
    }

    // 任务覆盖
    if (!tasks) {
      add('Blocker', `${feature}: 缺少 tasks.md（需求必须有任务覆盖）`, feature);
    } else {
      const taskReqs = idsIn(tasks, prefixes);
      for (const r of reqs) {
        if (!taskReqs.has(r)) add('Warning', `${feature}: 需求 ${r} 没有对应任务`, feature);
      }
    }

    // BR 引用闭合
    if (domain) {
      const definedBR = new Set([...domain.matchAll(/BR-\d{2,}/g)].map((m) => m[0]));
      for (const doc of [
        ['spec.md', spec],
        ['design.md', design],
        ['tasks.md', tasks],
      ]) {
        if (!doc[1]) continue;
        const refs = new Set([...doc[1].matchAll(/BR-\d{2,}/g)].map((m) => m[0]));
        for (const r of refs) {
          if (!definedBR.has(r)) add('Warning', `${feature}/${doc[0]}: 引用了 domain.md 中不存在的 ${r}`, feature);
        }
      }
    }

    // 悬空需求引用
    for (const [name, text] of [
      ['design.md', design],
      ['tasks.md', tasks],
    ]) {
      if (!text) continue;
      for (const r of idsIn(text, prefixes)) {
        if (!reqs.has(r)) add('Warning', `${feature}/${name}: 引用了 spec.md 中不存在的需求 ${r}`, feature);
      }
    }
  }

  // 汇总
  const out = [];
  out.push('追踪链检查 / Traceability Check');
  out.push('─'.repeat(64));
  if (drafting.length) {
    out.push(`[Note   ] ${drafting.join('、')}：spec.md 尚未定义需求编号（Phase A 起草中，不计断链）`);
  }
  if (results.length === 0) {
    out.push(`[Pass   ] ${checked} 个功能的 BR → 需求 → 设计 → 任务 → AC 编号闭合，未发现断链`);
  } else {
    const groups = new Map();
    for (const r of results) {
      const key = r.feature || '(项目级)';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    for (const [feature, list] of groups) {
      const shown = list.slice(0, 5);
      for (const r of shown) out.push(`[${r.level.padEnd(7)}] ${r.message}`);
      if (list.length > shown.length) out.push(`[${'…'.padEnd(7)}] ${feature} 另有 ${list.length - shown.length} 处同类断链`);
    }
  }
  out.push('─'.repeat(64));
  const blockers = results.length;
  if (!blockers) {
    out.push(`结论：Pass（检查了 ${checked} 个功能）`);
  } else if (STRICT) {
    out.push(`结论：${blockers} 处断链（--strict 视为失败）`);
    process.exitCode = 1;
  } else {
    out.push(`结论：${blockers} 处断链 —— 仅告警，交 documentation-audit / 人工判定是否阻断`);
  }
  for (const line of out) console.log(line);

  // --report <path>：把同样的结果写成 markdown 清单，便于逐条销账
  const reportArg = process.argv.indexOf('--report');
  if (reportArg > -1 && process.argv[reportArg + 1]) {
    const rel = process.argv[reportArg + 1];
    const abs = path.isAbsolute(rel) ? rel : path.join(ROOT, rel);
    const now = new Date();
    const md = [
      `# 追踪链断链清单（${now.toISOString().slice(0, 10)}）`,
      '',
      `> 由 \`node scripts/check-traceability.js --report\` 生成。检查项：需求是否有设计落点与任务覆盖、AC 是否存在、BR 引用是否闭合。`,
      '> 这是编号闭合检查，不判断设计内容质量；补写后重跑即可消项。',
      '',
      `检查功能数：${checked}　断链：${results.length}`,
      '',
      ...results.map((r) => `- [ ] ${r.message}`),
      '',
    ].join('\n');
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, md);
    console.log(`清单已写入 ${path.relative(ROOT, abs) || abs}`);
  }
}

main();
