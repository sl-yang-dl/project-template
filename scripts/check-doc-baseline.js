#!/usr/bin/env node
'use strict';

/**
 * 文档基线检查（Quality Gate 骨架）
 *
 * 作用：在 AI 进入 Phase B（代码实施）前，机械检查文档完整性与审批状态。
 * 运行：node scripts/check-doc-baseline.js
 *      （如项目使用 npm，可加 "ai:docs:check": "node scripts/check-doc-baseline.js"）
 *
 * 这是骨架，只覆盖可自动判定的检查项。以下仍需 Reviewer Agent / 人工审查：
 * FR 是否有对应 AC、设计是否与需求一致、是否存在未解决的关键问题、
 * 需求追踪链完整性、代码是否偏离批准的设计。
 *
 * 注意：本地脚本与 Agent 指令不是完整的权限隔离机制。要防止绕过，还需
 * GitHub Actions 必需检查、受保护分支、PR 审批及必要的工作区权限隔离。
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const BASELINE_FILE = path.join(ROOT, '.ai', 'project-baseline.json');
const APPROVED_STATUSES = ['approved', 'implementing', 'completed'];
const PLACEHOLDER = /待补充|待填写|TODO/;
// --allow-draft：基线尚未批准（draft / reviewing）时不因"未批准"本身失败，
// 用于在 PR 上长期运行门禁；其余检查（占位内容、批准后偏离、提前写代码）照常阻断。
const ALLOW_DRAFT = process.argv.includes('--allow-draft');
let CURRENT_STATUS = null;
const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|java|kt|rs|cs|php|rb)$/;
const IGNORED_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.next', 'target']);

const results = [];
const add = (level, message) => results.push({ level, message });

/**
 * 文档偏离检查的排除项：tasks.md 的任务状态是执行记录，随 Phase B 推进变化，
 * 不属于被基线锁定的"规格与设计"。模式支持 * 与 **，分别匹配单段与跨段。
 */
function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const withStars = escaped.replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*');
  return new RegExp(`^${withStars}$`);
}

function isExcludedFromDrift(rel, patterns) {
  return (patterns || []).some((p) => globToRegExp(p).test(rel));
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function collectDocuments(baseline) {
  const docs = [...(baseline.requiredDocuments || [])];
  const featureDir = baseline.featureDir || 'docs/features';
  const artifacts = baseline.requiredFeatureArtifacts || ['spec.md', 'design.md', 'tasks.md'];
  const absDir = path.join(ROOT, featureDir);

  if (!fs.existsSync(absDir)) {
    add('Blocker', `功能目录不存在：${featureDir}/`);
    return docs;
  }

  const features = fs.readdirSync(absDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  if (features.length === 0) add('Warning', `${featureDir}/ 下暂无功能目录`);

  for (const feature of features) {
    for (const artifact of artifacts) {
      const rel = path.join(featureDir, feature, artifact);
      if (!fs.existsSync(path.join(ROOT, rel))) {
        add('Blocker', `功能 ${feature} 缺少 ${artifact}`);
      } else {
        docs.push(rel);
      }
    }
  }
  return docs;
}

function checkPlaceholders(docs, baseline) {
  // 基线已批准/实施中时，占位内容不再是提醒而是硬阻断：
  // 批准一份写着"待补充"的文档等于批准了空契约。
  const approved = APPROVED_STATUSES.includes(baseline.status);
  for (const rel of docs) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      add('Blocker', `必需文档缺失：${rel}`);
      continue;
    }
    if (!PLACEHOLDER.test(fs.readFileSync(abs, 'utf8'))) continue;
    if (approved) {
      add('Blocker', `基线为 ${baseline.status}，但文档仍为占位内容：${rel}`);
    } else {
      add('Warning', `仍为模板占位内容：${rel}`);
    }
  }
}

function checkApproval(baseline, docs) {
  const status = baseline.status;
  if (!APPROVED_STATUSES.includes(status)) {
    if (ALLOW_DRAFT) {
      add('Pass', `文档基线状态为 ${status}，Phase B 未开启（--allow-draft：不作为阻断）`);
    } else {
      add('Blocker', `文档基线状态为 ${status}，Phase B 未开启（需人工批准后置为 approved）`);
    }
  }

  if (status === 'approved' && !baseline.approvedCommit) {
    add('Blocker', '状态为 approved 但缺少 approvedCommit，无法校验文档是否偏离批准版本');
  }

  const lockedDocs = docs.filter((rel) => !isExcludedFromDrift(rel, baseline.excludeFromDrift));
  if (baseline.approvedCommit && lockedDocs.length > 0) {
    const changed = git(['diff', '--name-only', baseline.approvedCommit, '--', ...lockedDocs]);
    if (changed === null) {
      add('Warning', `无法对比批准提交 ${baseline.approvedCommit}（git 不可用或提交不存在）`);
    } else if (changed) {
      add('Blocker', '文档已偏离批准基线，需重新审批：\n    ' + changed.split('\n').join('\n    '));
    }
  }
}

/**
 * "文档审核通过之前不允许写业务代码"这条铁律的机械校验。
 * 基线未批准时，src/ 下不允许出现源代码文件（README 等文档除外）。
 */
function findSourceFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findSourceFiles(abs, acc);
    } else if (SOURCE_EXT.test(entry.name)) {
      acc.push(path.relative(ROOT, abs));
    }
  }
  return acc;
}

function checkNoSourceBeforeApproval(baseline) {
  if (APPROVED_STATUSES.includes(baseline.status)) return;
  const files = findSourceFiles(path.join(ROOT, 'src'));
  if (files.length === 0) return;
  const preview = files.slice(0, 10).join('\n    ');
  const more = files.length > 10 ? `\n    …（共 ${files.length} 个文件）` : '';
  add(
    'Blocker',
    `基线为 ${baseline.status}，src/ 下不得出现业务源代码（先完成文档并批准基线）：\n    ${preview}${more}`,
  );
}

function report() {
  const counts = { Pass: 0, Warning: 0, Blocker: 0 };
  console.log('文档基线检查 / Documentation Baseline Check');
  console.log('─'.repeat(64));
  for (const r of results) {
    counts[r.level]++;
    console.log(`[${r.level.padEnd(7)}] ${r.message}`);
  }
  if (results.length === 0) console.log('[Pass   ] 必需文档齐全，审批状态有效');
  console.log('─'.repeat(64));
  console.log(`结果：Blocker ${counts.Blocker} / Warning ${counts.Warning}`);

  if (counts.Blocker) {
    console.log('结论：Blocker —— 禁止开始业务代码实施（Phase B）。');
    process.exitCode = 1;
  } else if (counts.Warning) {
    console.log('结论：Warning —— 可继续，但需人工确认占位内容。');
  } else if (ALLOW_DRAFT && CURRENT_STATUS && !APPROVED_STATUSES.includes(CURRENT_STATUS)) {
    console.log('结论：Pass —— 文档检查通过；Phase B 仍关闭（基线未批准）。');
  } else {
    console.log('结论：Pass —— 可进入 Phase B。');
  }
}

function main() {
  if (!fs.existsSync(BASELINE_FILE)) {
    add('Blocker', '缺少 .ai/project-baseline.json，无法判定审批状态');
    report();
    return;
  }

  let baseline;
  try {
    baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'));
  } catch (err) {
    add('Blocker', `.ai/project-baseline.json 解析失败：${err.message}`);
    report();
    return;
  }

  CURRENT_STATUS = baseline.status;
  const docs = collectDocuments(baseline);
  checkPlaceholders(docs, baseline);
  checkApproval(baseline, docs);
  checkNoSourceBeforeApproval(baseline);
  report();
}

main();
