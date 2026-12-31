#!/usr/bin/env node
/* =========================================================
   AGCM - KNUST HTML, link and CSP check (developer-only; not deployed — see .vercelignore). No dependencies.
   Usage:  node scripts/check-html.mjs        (exit code 1 on any failure)
   HTML validity itself is html-validate's job (see .htmlvalidate.json); this script checks what it cannot:

   1. Links: every local href / src / srcset / poster in the pages, every literal local path in the
      shared templates (js/, sw.js), the manifest's start_url and icons, url() in the stylesheets,
      sitemap.xml <loc> entries and /assets paths in data/ resolve to files in the repo.
   2. Icons: every sprite symbol used (#i-name in markup, icon('name') and icon: 'name' in js/ and data/)
      exists in assets/icons/ui-v1.svg.
   3. Ids: no duplicate id in a page; every for / aria-controls / aria-labelledby / aria-describedby /
      href="#id" in a page points at an id in that page (static markup or the page's own templates).
   4. CSP lint (style-src 'self', script-src 'self'), over every page, every served script and sw.js:
      no style="" attributes, no setAttribute('style'), no <style> element, no on*= handler attributes,
      no inline <script> and no javascript: URLs. The only allowed <style> is the one in the downloadable
      patch sheet (js/portal/modules/rig-patch.js), which is saved to disk and never served. vercel.json must not
      allow 'unsafe-inline' or 'unsafe-eval'.
   5. Offline page: sw.js's generated offline HTML loads the precached /css/styles.css and nothing inline.
   6. Contact email: data/site.js (SITE.contactEmail) is the only script that spells out the department
      address, and every literal mailto: address in a page (the <noscript> fallbacks) matches it.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ORIGIN = 'https://agcm-knust-technical.vercel.app';
const SPRITE = 'assets/icons/ui-v1.svg';
// The downloadable patch sheet embeds its own stylesheet (opened from disk, no CSP there).
const STYLE_ELEMENT_ALLOWED = { 'js/portal/modules/rig-patch.js': 1 };

const errors = [];
const notes = [];
const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
const exists = rel => { try { return fs.statSync(path.join(ROOT_DIR, rel)).isFile(); } catch { return false; } };
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;
const SKIP_DIRS = new Set(['.git', 'node_modules', '.github', '.claude', '.vscode', '.idea', 'scripts', 'tests', 'docs']);
function walk(dir = '', out = []) {
  for (const e of fs.readdirSync(path.join(ROOT_DIR, dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(rel, out); } else out.push(rel);
  }
  return out;
}
const FILES = walk();
const PAGES = FILES.filter(f => f.endsWith('.html'));
const SCRIPTS = FILES.filter(f => /\.(m?js)$/.test(f)); // js/, data/, sw.js (scripts/ is not served)
const STYLES = FILES.filter(f => f.endsWith('.css'));

const stripHtmlComments = s => s.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));
const stripJsComments = s => s
  .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
const stripCssComments = s => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));

/* Resolve a URL found in `from` to a repo file, or null when it is not a local file reference. */
function localTarget(url, from) {
  url = url.trim();
  if (!url || url.startsWith('#') || url.includes('${')) return null;
  if (url.startsWith(SITE_ORIGIN)) url = url.slice(SITE_ORIGIN.length) || '/';
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return null; // https:, mailto:, tel:, data:, blob:, //cdn
  url = url.replace(/[?#].*$/, '');
  if (!url) return null;
  let rel = url.startsWith('/') ? url.slice(1) : path.posix.join(path.posix.dirname(from), url);
  rel = path.posix.normalize(rel);
  if (rel === '' || rel === '.' || rel.endsWith('/')) rel = path.posix.join(rel, 'index.html');
  return rel.replace(/^\.\//, '');
}
function checkLink(url, from, line, what) {
  const t = localTarget(url, from);
  if (t !== null && !exists(t)) errors.push(`${from}:${line} ${what} "${url}" → ${t} does not exist`);
  return t;
}
const linkCount = { n: 0 };

/* Minimal tag/attribute scanner (comments stripped first). */
function* tags(src) {
  for (const m of src.matchAll(/<([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/g)) {
    const attrs = {};
    for (const a of m[2].matchAll(/([^\s=/>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
      attrs[a[1].toLowerCase()] = a[2] === undefined ? '' : a[2].replace(/^["']|["']$/g, '');
    }
    yield { name: m[1].toLowerCase(), attrs, index: m.index, raw: m[0] };
  }
}

// ── 1 + 3. Pages: links, ids, references ──
const spriteSrc = read(SPRITE);
const spriteIds = new Set([...spriteSrc.matchAll(/<symbol[^>]*\sid="([^"]+)"/g)].map(m => m[1]));
const usedIcons = new Map(); // name -> first "file:line"
const useIcon = (name, where) => { if (!usedIcons.has(name)) usedIcons.set(name, where); };

for (const page of PAGES) {
  const src = stripHtmlComments(read(page));
  const ids = new Map();
  const refs = [];
  for (const t of tags(src)) {
    const line = lineOf(src, t.index);
    const a = t.attrs;
    for (const k of ['href', 'src', 'poster', 'data-src']) {
      if (a[k] === undefined) continue;
      if (k === 'href' && a[k].startsWith('#') && a[k].length > 1) refs.push({ id: a[k].slice(1), what: 'href', line });
      const sprite = a[k].match(/ui-v1\.svg#(i-[a-z0-9-]+)$/);
      if (sprite) useIcon(sprite[1], `${page}:${line}`);
      if (t.name === 'a' && k === 'href' && /^https?:/i.test(a[k]) && !a[k].startsWith(SITE_ORIGIN)) continue;
      if (t.name === 'link' && /\b(?:preconnect|dns-prefetch|canonical|alternate)\b/.test(a.rel || '')) continue;
      checkLink(a[k], page, line, `${t.name} ${k}`); linkCount.n++;
    }
    for (const k of ['srcset', 'imagesrcset']) {
      if (!a[k]) continue;
      for (const part of a[k].split(',')) { checkLink(part.trim().split(/\s+/)[0], page, line, `${t.name} ${k}`); linkCount.n++; }
    }
    if (t.name === 'meta' && /^(?:og:image|twitter:image)$/.test(a.property || a.name || '') && a.content) { checkLink(a.content, page, line, 'meta image'); linkCount.n++; }
    if (a.id !== undefined) {
      if (ids.has(a.id)) errors.push(`${page}:${line} duplicate id "${a.id}" (first on line ${ids.get(a.id)})`);
      else ids.set(a.id, line);
    }
    if (a.for) refs.push({ id: a.for, what: 'for', line });
    for (const k of ['aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-owns', 'aria-activedescendant', 'list', 'form']) {
      if (a[k] && !a[k].includes('${')) a[k].split(/\s+/).filter(Boolean).forEach(id => refs.push({ id, what: k, line }));
    }
  }
  // Ids the page's own scripts render (header/footer template, module rail, views): literal id="…" in its module graph.
  // Templated ids (id="tab-btn-${m.id}") match when the variable part is a string literal in those modules
  // (e.g. the module ids in data/modules.js).
  const scriptIds = new Set();
  const templIds = [];
  const literals = new Set();
  for (const s of src.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) {
    const entry = localTarget(s[1], page);
    for (const f of moduleClosure(entry)) {
      const js = read(f);
      for (const m of js.matchAll(/\bid="([A-Za-z][\w-]*)"/g)) scriptIds.add(m[1]);
      for (const m of js.matchAll(/\bid="([\w-]*)\$\{[^}]*\}([\w-]*)"/g)) templIds.push(m);
      for (const m of js.matchAll(/['"]([A-Za-z][\w-]*)['"]/g)) literals.add(m[1]);
    }
  }
  const fromTemplate = id => templIds.some(([, pre, post]) => id.length > pre.length + post.length && id.startsWith(pre) && id.endsWith(post)
    && literals.has(id.slice(pre.length, id.length - post.length)));
  for (const r of refs) if (!ids.has(r.id) && !scriptIds.has(r.id) && !fromTemplate(r.id)) errors.push(`${page}:${r.line} ${r.what}="${r.id}" points at no element with that id`);
}

/* Static ES-module closure of an entry file (repo-relative paths). */
function moduleClosure(entry, seen = new Set()) {
  if (!entry || seen.has(entry) || !exists(entry)) return seen;
  seen.add(entry);
  const src = stripJsComments(read(entry));
  for (const m of src.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    if (spec.startsWith('.') || spec.startsWith('/')) moduleClosure(localTarget(spec, entry), seen);
  }
  return seen;
}

// ── 1. Scripts: literal local paths in templates; icon names ──
for (const f of SCRIPTS) {
  const src = stripJsComments(read(f));
  for (const m of src.matchAll(/\b(?:href|src)="(\/[^"$]*)"/g)) { checkLink(m[1], f, lineOf(src, m.index), 'template link'); linkCount.n++; }
  for (const m of src.matchAll(/ui-v1\.svg#(i-[a-z0-9-]+)/g)) useIcon(m[1], `${f}:${lineOf(src, m.index)}`);
  for (const m of src.matchAll(/\bicon\(\s*['"]([a-z0-9-]+)['"]/g)) useIcon('i-' + m[1], `${f}:${lineOf(src, m.index)}`);
  for (const m of src.matchAll(/\bicon\s*:\s*['"]([a-z0-9-]+)['"]/g)) useIcon('i-' + m[1], `${f}:${lineOf(src, m.index)}`);
  if (f.startsWith('data/')) {
    for (const m of src.matchAll(/['"`](\/?assets\/[^'"`\s]+)['"`]/g)) { checkLink('/' + m[1].replace(/^\//, ''), f, lineOf(src, m.index), 'data asset'); linkCount.n++; }
  }
}

// ── 1. Manifest, stylesheets, sitemap ──
{
  const man = JSON.parse(read('manifest.webmanifest'));
  for (const u of [man.start_url, ...(man.icons || []).map(i => i.src), ...(man.screenshots || []).map(i => i.src)].filter(Boolean)) {
    checkLink(u, 'manifest.webmanifest', 1, 'manifest'); linkCount.n++;
  }
  for (const f of STYLES) {
    const src = stripCssComments(read(f));
    for (const m of src.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) { checkLink(m[2], f, lineOf(src, m.index), 'css url()'); linkCount.n++; }
  }
  const sitemap = read('sitemap.xml');
  for (const m of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (!m[1].startsWith(SITE_ORIGIN)) errors.push(`sitemap.xml: <loc>${m[1]}</loc> is not on ${SITE_ORIGIN}`);
    checkLink(m[1], 'sitemap.xml', lineOf(sitemap, m.index), 'sitemap loc'); linkCount.n++;
  }
}
if (!errors.some(e => / does not exist$/.test(e))) notes.push(`${linkCount.n} local references across ${PAGES.length} pages, ${SCRIPTS.length} scripts, ${STYLES.length} stylesheets, the manifest and the sitemap resolve`);

// ── 2. Sprite symbols ──
const missingIcons = [...usedIcons].filter(([name]) => !spriteIds.has(name));
missingIcons.forEach(([name, where]) => errors.push(`${where} icon "${name}" is not a <symbol> in ${SPRITE}`));
if (!missingIcons.length) notes.push(`${usedIcons.size} icon names used, all present in ${SPRITE} (${spriteIds.size} symbols)`);

// ── 4. CSP lint ──
function cspLint(file, src, kind) {
  const at = i => `${file}:${lineOf(src, i)}`;
  const rules = [
    [/[\s"'`]style\s*=\s*(?:"|'|\\"|\\'|`|\$\{)/g, 'style="" attribute (blocked by style-src \'self\'): use a class, or the CSS object model for computed values'],
    [/setAttribute\(\s*['"`]style['"`]/gi, "setAttribute('style') (blocked by style-src 'self'): use a class or el.style.setProperty()"],
    [/\.style\.cssText\s*=|\.style\s*=(?!=)/g, 'whole-attribute style write: use a class or el.style.setProperty()'],
    [/[\s"'`]on[a-z]+\s*=\s*(?:"|'|\\"|\\')/g, 'inline on*= event handler (blocked by script-src \'self\'): use addEventListener / data-action'],
    [/javascript:/gi, 'javascript: URL (blocked by script-src \'self\')'],
  ];
  for (const [re, msg] of rules) for (const m of src.matchAll(re)) errors.push(`${at(m.index)} ${msg}`);
  const styleEls = [...src.matchAll(/<style[\s>]/gi)];
  const allowed = STYLE_ELEMENT_ALLOWED[file] || 0;
  if (styleEls.length > allowed) styleEls.slice(allowed).forEach(m => errors.push(`${at(m.index)} <style> element (blocked by style-src 'self'): move the rules into css/`));
  if (allowed && styleEls.length !== allowed) errors.push(`${file}: expected ${allowed} allowlisted <style> element(s) (the downloadable patch sheet), found ${styleEls.length} — update STYLE_ELEMENT_ALLOWED`);
  if (kind === 'html') {
    for (const t of tags(src)) {
      if (t.name === 'script' && t.attrs.src === undefined && !/^application\/(?:ld\+)?json$/i.test(t.attrs.type || '')) errors.push(`${at(t.index)} inline <script> (blocked by script-src 'self'): move it into js/`);
    }
  }
}
const errorsBeforeCsp = errors.length;
for (const f of PAGES) cspLint(f, stripHtmlComments(read(f)), 'html');
for (const f of SCRIPTS) cspLint(f, stripJsComments(read(f)), 'js');
{
  const vj = JSON.parse(read('vercel.json'));
  const csp = (vj.headers || []).flatMap(h => h.headers || []).filter(h => /^content-security-policy$/i.test(h.key)).map(h => h.value);
  if (!csp.length) errors.push('vercel.json: no Content-Security-Policy header');
  for (const v of csp) {
    if (/'unsafe-(?:inline|eval)'/.test(v)) errors.push(`vercel.json: CSP allows ${v.match(/'unsafe-(?:inline|eval)'/)[0]}`);
    if (!/(?:^|;)\s*style-src 'self'\s*(?:;|$)/.test(v)) errors.push("vercel.json: CSP style-src must be exactly 'self'");
    if (!/(?:^|;)\s*script-src 'self'\s*(?:;|$)/.test(v)) errors.push("vercel.json: CSP script-src must be exactly 'self'");
  }
  if (errors.length === errorsBeforeCsp) notes.push(`CSP lint clean over ${PAGES.length} pages and ${SCRIPTS.length} scripts (incl. sw.js); vercel.json: style-src 'self', script-src 'self'`);
}

// ── 5. Offline fallback page generated by sw.js ──
{
  const sw = read('sw.js');
  const m = sw.match(/const OFFLINE_HTML\s*=\s*`([\s\S]*?)`;/);
  if (!m) errors.push('sw.js: OFFLINE_HTML template not found');
  else {
    const html = m[1];
    const before = errors.length;
    const sheets = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(x => x[1]);
    const precache = (sw.match(/const PRECACHE\s*=\s*\[([\s\S]*?)\]/) || [, ''])[1];
    if (!sheets.includes('/css/styles.css')) errors.push('sw.js: OFFLINE_HTML must load /css/styles.css');
    for (const s of sheets) if (!precache.includes(`'${s}'`)) errors.push(`sw.js: OFFLINE_HTML stylesheet ${s} is not in PRECACHE, so the offline page would be unstyled`);
    if (/<style[\s>]/i.test(html) || /\sstyle\s*=/.test(html) || /<script/i.test(html)) errors.push('sw.js: OFFLINE_HTML must not contain <style>, style="" or <script>');
    if (errors.length === before) notes.push(`sw.js offline page: ${sheets.join(', ')} (precached), no inline style or script`);
  }
}

// ── 6. Contact email: one source (data/site.js), matching literal fallbacks in the pages ──
{
  const before = errors.length;
  const m = read('data/site.js').match(/contactEmail:\s*"([^"]+)"/);
  if (!m) errors.push('data/site.js: SITE.contactEmail not found');
  else {
    const email = m[1];
    for (const f of SCRIPTS) {
      if (f === 'data/site.js') continue;
      const src = read(f);
      if (src.includes(email)) errors.push(`${f}:${lineOf(src, src.indexOf(email))}: spells out the contact email; import SITE.contactEmail from data/site.js instead`);
    }
    for (const f of PAGES) {
      const src = read(f);
      for (const x of src.matchAll(/mailto:([^"'?\s<>`$]+)/g)) {
        if (x[1] !== email) errors.push(`${f}:${lineOf(src, x.index)}: mailto:${x[1]} differs from SITE.contactEmail (${email})`);
      }
    }
    if (errors.length === before) notes.push(`contact email: only data/site.js spells it out; every mailto: in the pages matches it`);
  }
}

notes.forEach(n => console.log('  ok   ' + n));
if (errors.length) {
  errors.forEach(e => console.error('  FAIL ' + e));
  console.error(`\ncheck-html: ${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`\ncheck-html: OK — ${PAGES.length} pages, ${SCRIPTS.length} scripts, links, icons, ids and CSP lint.`);
