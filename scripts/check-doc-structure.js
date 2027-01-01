#!/usr/bin/env node
'use strict';

/**
 * 文档结构检查：每份文档是否具备其结构模板声明的必填章节。
 *
 * 结构与内容的边界：本脚本只查"章节在不在"，不判断写得好不好。
 * 模板来源唯一：`.github/templates/*.md` 的 front-matter（targets / requiredSections）。
 *
 * 运行：node scripts/check-doc-structure.js [--root 路径] [--json]
 * 严重级别与占位检查一致：基线未批准（draft / reviewing）记 Warning，已批准记 Blocker。
 * 退出码：有 Blocker 时为 1。
 */

const fs = require('node:fs');
const path = require('node:path');
const { loadTemplates, missingSections, TEMPLATE_DIR } = require('./doc-templates');

const rootArg = process.argv.indexOf('--root');
const ROOT = rootArg > -1 && process.argv[rootArg + 1]
  ? path.resolve(process.argv[rootArg + 1])
  : path.resolve(__dirname, '..');
const JSON_OUT = process.argv.includes('--json');
const APPROVED_STATUSES = ['approved', 'implementing', 'completed'];

const results = [];
const add = (level, message) => results.push({ level, message });

function baselineStatus() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, '.ai', 'project-baseline.json'), 'utf8')).status;
  } catch {
    return 'draft';
  }
}

/** 展开模板的 targets：只支持单段 `*`（够用，且行为可预测）。 */
function expandTargets(pattern) {
  const parts = String(pattern).split('/');
  let candidates = [''];
  for (const part of parts) {
    const next = [];
    for (const base of candidates) {
      if (part === '*' || part === '**') {
        const dir = path.join(ROOT, base);
        if (!fs.existsSync(dir)) continue;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.isDirectory()) next.push(path.posix.join(base, entry.name));
        }
      } else {
        const rel = path.posix.join(base, part);
        if (fs.existsSync(path.join(ROOT, rel))) next.push(rel);
      }
    }
    candidates = next;
  }
  return candidates.filter((rel) => fs.statSync(path.join(ROOT, rel)).isFile());
}

function main() {
  const templates = loadTemplates(ROOT);
  const status = baselineStatus();
  const approved = APPROVED_STATUSES.includes(status);
  const level = (msg) => add(approved ? 'Blocker' : 'Warning', msg);

  if (templates.length === 0) {
    add('Warning', `未找到结构模板（${TEMPLATE_DIR}/），跳过章节检查`);
    return;
  }

  let checked = 0;
  for (const t of templates) {
    if (!t.targets) {
      add('Warning', `${t.file}: 缺少 targets，无法确定作用范围`);
      continue;
    }
    const files = expandTargets(t.targets);
    if (files.length === 0) continue;
    for (const rel of files) {
      const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const missing = missingSections(text, t.requiredSections);
      checked++;
      if (missing.length) {
        level(`${rel} 缺少必填章节（模板 ${t.name}）：${missing.join('、')}`);
      }
    }
  }

  if (JSON_OUT) {
    const counts = { Pass: 0, Warning: 0, Blocker: 0 };
    for (const r of results) counts[r.level]++;
    const conclusion = counts.Blocker ? 'Blocker' : counts.Warning ? 'Warning' : 'Pass';
    console.log(JSON.stringify({ status, conclusion, counts, checked, results }, null, 2));
    if (counts.Blocker) process.exitCode = 1;
    return;
  }

  console.log('文档结构检查 / Documentation Structure Check');
  console.log('─'.repeat(64));
  for (const r of results) console.log(`[${r.level.padEnd(7)}] ${r.message}`);
  if (results.length === 0) console.log(`[Pass   ] ${checked} 份文档具备模板要求的必填章节`);
  console.log('─'.repeat(64));

  const blockers = results.filter((r) => r.level === 'Blocker').length;
  if (blockers) {
    console.log(`结论：Blocker（${blockers}）—— 补齐章节，或调整 ${TEMPLATE_DIR}/ 的 requiredSections。`);
    process.exitCode = 1;
  } else if (results.length) {
    console.log('结论：Warning —— 章节不齐但基线未批准，起草期允许。');
  } else {
    console.log(`结论：Pass（检查了 ${checked} 份文档）`);
  }
}

main();
