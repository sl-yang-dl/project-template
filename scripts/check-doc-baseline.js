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

const results = [];
const add = (level, message) => results.push({ level, message });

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
    add('Blocker', `文档基线状态为 ${status}，Phase B 未开启（需人工批准后置为 approved）`);
  }

  if (status === 'approved' && !baseline.approvedCommit) {
    add('Blocker', '状态为 approved 但缺少 approvedCommit，无法校验文档是否偏离批准版本');
  }

  if (baseline.approvedCommit && docs.length > 0) {
    const changed = git(['diff', '--name-only', baseline.approvedCommit, '--', ...docs]);
    if (changed === null) {
      add('Warning', `无法对比批准提交 ${baseline.approvedCommit}（git 不可用或提交不存在）`);
    } else if (changed) {
      add('Blocker', '文档已偏离批准基线，需重新审批：\n    ' + changed.split('\n').join('\n    '));
    }
  }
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

  const docs = collectDocuments(baseline);
  checkPlaceholders(docs, baseline);
  checkApproval(baseline, docs);
  report();
}

main();
