'use strict';

/**
 * 文档结构模板的读取与匹配。
 *
 * 单一来源：`.github/templates/<doc-type>.md`，文件顶部 front-matter 声明
 * `targets`（该模板作用于哪些文档）与 `requiredSections`（必填章节）。
 * 被三个脚本共用，避免"init 一套章节、示例一套章节、Agent 又一套"：
 * - `init-project.js`：按模板生成新项目的文档骨架
 * - `check-doc-structure.js`：校验文档是否缺必填章节
 * - `session.js --prompt`：把必填章节渲染进开场 prompt
 */

const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_DIR = '.github/templates';

/**
 * 极简 front-matter 解析：只支持 `key: 标量` 与 `key:` + `  - 列表项`。
 * 不引入 YAML 依赖——模板只需要这两种形态。
 */
function parseFrontMatter(text) {
  const meta = {};
  if (!text.startsWith('---\n')) return { meta, body: text };
  const end = text.indexOf('\n---', 4);
  if (end === -1) return { meta, body: text };
  const head = text.slice(4, end).split('\n');
  let bodyStart = text.indexOf('\n', end + 1);
  const body = bodyStart === -1 ? '' : text.slice(bodyStart + 1);

  let key = null;
  for (const raw of head) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item) {
      if (key && Array.isArray(meta[key])) meta[key].push(item[1].trim());
      continue;
    }
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1];
    meta[key] = kv[2] === '' ? [] : kv[2].trim();
  }
  return { meta, body };
}

/** 与 check-doc-baseline 的偏离排除同一套语义：`*` 匹配单段，`**` 匹配跨段。 */
function globToRegExp(pattern) {
  const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const withStars = escaped.replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*');
  return new RegExp(`^${withStars}$`);
}

function loadTemplates(root) {
  const dir = path.join(root, TEMPLATE_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((file) => {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      const { meta, body } = parseFrontMatter(text);
      return {
        file: path.posix.join(TEMPLATE_DIR, file),
        name: meta.template || file.replace(/\.md$/, ''),
        targets: typeof meta.targets === 'string' ? meta.targets : '',
        requiredSections: Array.isArray(meta.requiredSections) ? meta.requiredSections : [],
        body,
      };
    });
}

/** 某份文档适用的模板（按 targets 匹配；一份文档可能匹配多个模板）。 */
function templatesFor(root, relPath) {
  const p = String(relPath).split(path.sep).join('/');
  return loadTemplates(root).filter((t) => t.targets && globToRegExp(t.targets).test(p));
}

/** 某份文档的必填章节（多个模板时取并集）。 */
function requiredSectionsFor(root, relPath) {
  const out = [];
  for (const t of templatesFor(root, relPath)) {
    for (const s of t.requiredSections) if (!out.includes(s)) out.push(s);
  }
  return out;
}

/** 文档里出现的二级到六级标题（去尾空白）。 */
function headingsOf(text) {
  const out = [];
  for (const m of text.matchAll(/^#{2,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)) out.push(m[1].trim());
  return out;
}

/** 缺哪些必填章节：标题全等或以该标题开头都算存在（允许「需求列表（FR）」这类后缀）。 */
function missingSections(text, required) {
  const headings = headingsOf(text);
  return required.filter((r) => !headings.some((h) => h === r || h.startsWith(r)));
}

/** 把模板里的 {{key}} 换成实际值。 */
function renderTemplate(body, vars = {}) {
  return body.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
}

module.exports = {
  TEMPLATE_DIR,
  parseFrontMatter,
  globToRegExp,
  loadTemplates,
  templatesFor,
  requiredSectionsFor,
  headingsOf,
  missingSections,
  renderTemplate,
};
