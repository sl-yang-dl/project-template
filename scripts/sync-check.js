#!/usr/bin/env node
'use strict';

/**
 * 模板漂移检查：对比本项目（模板）与某个衍生项目的共享文件。
 *
 * 用法：
 *   node scripts/sync-check.js ../my-project
 *   node scripts/sync-check.js --all ../..        # 扫描父目录下所有带 .ai/workflow.json 的项目
 *
 * 检查范围：scripts/、AGENTS.md、.github/skills/、.github/agents/、.github/workflows/ai-docs-gate.yml
 * 输出：一致 / 不同（列出文件）/ 缺失（项目里没有该文件）
 * 退出码：全部一致 0；有差异 1（不影响任何门禁，仅用于主动巡检）
 *
 * 为什么需要它：模板修了门禁 bug，实例不会自动拿到新脚本；
 * 漂移不报出来，就会出现"以为在拦、其实跑的是旧门禁"。
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const SHARED_PATHS = [
  'scripts',
  'AGENTS.md',
  // 流程术语表：派生项目要靠它读懂节点/会话/基线这些自造词
  'GLOSSARY.md',
  '.github/skills',
  '.github/agents',
  // 结构模板：派生项目的文档章节校验依赖它，缺了 check-doc-structure 会直接跳过
  '.github/templates',
  // CI 门禁本身就是共享契约：一处修了 bug，其余项目不该继续跑旧版
  '.github/workflows/ai-docs-gate.yml',
  // 门禁脚本的回归测试：脚本相同，风险相同
  'tests',
];
// 模板专属、衍生项目不需要的文件
const TEMPLATE_ONLY = new Set(['scripts/init-project.js']);

function walk(abs, base = abs, acc = new Map()) {
  if (!fs.existsSync(abs)) return acc;
  const stat = fs.statSync(abs);
  if (stat.isFile()) {
    const rel = path.relative(base, abs);
    if (TEMPLATE_ONLY.has(rel)) return acc;
    const hash = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    acc.set(rel, hash);
    return acc;
  }
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (entry.name.startsWith('.DS_Store')) continue;
    walk(path.join(abs, entry.name), base, acc);
  }
  return acc;
}

function collect(root) {
  const map = new Map();
  for (const rel of SHARED_PATHS) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) {
      map.set(rel, null);
      continue;
    }
    walk(abs, root, map);
  }
  return map;
}

function versionOf(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).templateVersion || '(未标注)';
  } catch {
    return '(无 package.json)';
  }
}

function compare(target) {
  const mine = collect(ROOT);
  const theirs = collect(target);
  const differing = [];
  const missing = [];
  for (const [rel, hash] of mine) {
    if (!theirs.has(rel)) missing.push(rel);
    else if (theirs.get(rel) !== hash) differing.push(rel);
  }
  const extra = [...theirs.keys()].filter((rel) => !mine.has(rel));

  console.log(`模板 ${versionOf(ROOT)} → ${path.relative(process.cwd(), target) || '.'}  ${versionOf(target)}`);
  if (differing.length) console.log(`  不同（${differing.length}）：\n    ` + differing.join('\n    '));
  if (missing.length) console.log(`  缺失（${missing.length}）：\n    ` + missing.join('\n    '));
  if (extra.length) console.log(`  该端独有（${extra.length}，通常是项目自己的脚本）：\n    ` + extra.join('\n    '));
  if (!differing.length && !missing.length) {
    console.log('  一致：无需同步');
    return 0;
  }
  // 只报"不同"不够用：给出可直接执行的逐文件命令，由人确认后执行。
  console.log('  同步命令（逐个确认后执行）：');
  for (const rel of [...differing, ...missing]) {
    console.log(`    cp "${path.join(ROOT, rel)}" "${path.join(target, rel)}"`);
  }
  return differing.length + missing.length;
}

/**
 * 已停止维护的派生项目：不删、不动，只是不再纳入同步巡检。
 * 可选配置在 .ai/sync-ignore.json（模板仓库默认没有这个文件）：
 *   { "ignore": ["旧项目名"], "reason": { "旧项目名": "项目已结束" } }
 * 模板仓库本身不存这个文件：是否巡检某个项目，由使用者在本地决定。
 */
function loadIgnore() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, '.ai', 'sync-ignore.json'), 'utf8'));
    return { list: new Set(cfg.ignore || []), reason: cfg.reason || {} };
  } catch {
    return { list: new Set(), reason: {} };
  }
}

function findDerived(parent) {
  if (!fs.existsSync(parent)) return [];
  return fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(parent, e.name))
    .filter((abs) => abs !== ROOT && fs.existsSync(path.join(abs, '.ai', 'workflow.json')));
}

function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  let targets = args.map((a) => path.resolve(a));
  if (process.argv.includes('--all')) {
    const parent = targets[0] ? targets[0] : path.resolve(ROOT, '..');
    const ignored = loadIgnore();
    targets = findDerived(path.resolve(parent)).filter((abs) => {
      const name = path.basename(abs);
      if (ignored.list.has(name)) {
        console.log(`已忽略 ${name}（${ignored.reason[name] || '见 .ai/sync-ignore.json'}）`);
        return false;
      }
      return true;
    });
  }
  if (targets.length === 0) {
    console.log('用法：node scripts/sync-check.js <项目路径> | --all [父目录]');
    process.exitCode = 1;
    return;
  }
  let drift = 0;
  for (const target of targets) {
    if (!fs.existsSync(path.join(target, '.ai', 'workflow.json'))) {
      console.log(`跳过 ${target}：不是模板派生项目（无 .ai/workflow.json）`);
      continue;
    }
    drift += compare(target);
    console.log('');
  }
  if (drift) {
    console.log(`结论：共 ${drift} 处差异 —— 把新版 scripts/、AGENTS.md、.github/ 同步过去，或确认是有意分叉。`);
    process.exitCode = 1;
  } else {
    console.log('结论：全部一致。');
  }
}

main();
