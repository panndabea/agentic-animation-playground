// Documentation checks: required page metadata, internal links, and references to repository
// files. Run with `npm run docs:check`; CI runs it on every push.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
const REPO_URL = 'https://github.com/panndabea/agentic-animation-playground/blob/main/';
const STATUSES = ['verified', 'partial', 'planned', 'experimental', 'deprecated', 'limitation', 'archived', 'superseded', 'reference'];
const ROOT_FILES = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'ARCHITECTURE.md'];
const SECRET = /\b(sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|v1\.[A-Za-z0-9_-]{40,})\b/;

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  if (f === 'node_modules' || f === '.vitepress' || f === 'design') return [];
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : [];
});

const errors = [];
const err = (file, msg) => errors.push(`${relative(ROOT, file)}: ${msg}`);

function frontmatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(src);
  if (!m) return null;
  return Object.fromEntries(m[1].split(/\r?\n/).map((l) => /^([a-zA-Z_]+):\s*(.*)$/.exec(l)).filter(Boolean).map((x) => [x[1], x[2].replace(/^['"]|['"]$/g, '')]));
}

function pageExists(from, target) {
  const clean = target.split('#')[0].split('?')[0];
  if (!clean) return true;
  const base = clean.startsWith('/') ? join(DOCS, clean) : resolve(dirname(from), clean);
  const cands = [base, `${base}.md`, join(base, 'index.md'), base.replace(/\.html$/, '.md')];
  if (clean.startsWith('/')) cands.push(join(DOCS, 'public', clean));
  return cands.some((c) => existsSync(c));
}

const files = [...walk(DOCS), ...ROOT_FILES.map((f) => join(ROOT, f)).filter(existsSync)];
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const inDocs = file.startsWith(DOCS);
  const archived = file.includes(`${join('docs', 'requirements', 'archive')}`);
  if (inDocs && !archived) {
    const fm = frontmatter(src);
    if (!fm) err(file, 'missing front matter (status, verified)');
    else {
      if (!STATUSES.includes(fm.status)) err(file, `status must be one of ${STATUSES.join(', ')} (got "${fm.status ?? ''}")`);
      if (fm.status !== 'planned' && !/^\d{4}-\d{2}-\d{2}$/.test(fm.verified || '')) err(file, 'verified must be a YYYY-MM-DD date');
    }
  }
  if (SECRET.test(src)) err(file, 'looks like it contains a credential');
  const body = src.replace(/```[\s\S]*?```/g, '');
  for (const [, target] of body.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    if (target.startsWith(REPO_URL)) {
      const path = target.slice(REPO_URL.length).split('#')[0];
      if (!existsSync(join(ROOT, path))) err(file, `links to missing repository file ${path}`);
      continue;
    }
    if (/^(https?:|mailto:|data:)/.test(target)) continue;
    if (!inDocs) {
      const p = resolve(dirname(file), target.split('#')[0]);
      if (target.split('#')[0] && !existsSync(p)) err(file, `broken link ${target}`);
      continue;
    }
    if (!pageExists(file, target)) err(file, `broken link ${target}`);
  }
  for (const [, path] of body.matchAll(/`((?:js|tests|scripts|data|css|vendor)\/[A-Za-z0-9_./-]+\.[a-z]+)`/g)) {
    if (!existsSync(join(ROOT, path))) err(file, `mentions missing file ${path}`);
  }
}

if (errors.length) {
  console.error(`Documentation check failed (${errors.length}):\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  process.exit(1);
}
console.log(`Documentation check passed: ${files.length} files.`);
