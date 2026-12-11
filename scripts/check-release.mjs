#!/usr/bin/env node
/* =========================================================
   AGCM - KNUST release check (developer-only; not deployed — see .vercelignore). No dependencies.
   Usage:  node scripts/check-release.mjs        (exit code 1 on any failure)

   Enforces:
   1. sw.js VERSION === 'agcm-v' + APP_VERSION (js/version.js).
   2. Every PRECACHE entry exists on disk.
   3. Every ACTIVE page is precached together with its full static ES-module import graph, its
      stylesheets and every other same-origin script it loads. One missing module breaks the whole
      graph offline (a blank portal), so this is a hard failure.
   4. Every page's <link rel="modulepreload"> list equals its module graph (no waterfall, no stale hints).
   5. No module lives at a path that an older service worker cached as a CLASSIC script, so an old
      worker on weak Wi-Fi can never answer a module import with a stale classic file.
   6. Every referenced local file and every import target exists.
   Archived pages (ARCHIVED_PAGES) are exempt from the precache rules (3) but still checked for 4 and 6.
   ========================================================= */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Pages that still exist on disk but are deliberately not offline (redirected / hidden). Remove an entry when the
// page returns. Removed pages (gallery.html and executives.html in v1.11.0) are redirected in vercel.json instead.
export const ARCHIVED_PAGES = [];
// Classic scripts precached by agcm-v1.8.0 and earlier. These paths must never be ES modules.
export const OLD_CLASSIC_PATHS = [
  '/js/app.js', '/js/portal.js', '/data/config.js', '/data/roles.js', '/data/executives.js', '/data/gallery.js'
];
// The synchronous first-paint script stays classic on purpose.
const CLASSIC_ALLOWED = ['/js/theme-init.js'];

const read = rel => fs.readFileSync(path.join(ROOT_DIR, rel.replace(/^\//, '')), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT_DIR, rel.replace(/^\//, '')));
const isLocal = u => typeof u === 'string' && u.startsWith('/') && !u.startsWith('//');
const stripComments = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/* Static import graph from an entry module (site-root path). Returns paths in dependency-first order. */
export function moduleGraph(entry, problems = []) {
  const seen = new Set();
  const order = [];
  const visit = (mod, from) => {
    if (seen.has(mod)) return;
    seen.add(mod);
    if (!exists(mod)) { problems.push(`missing module ${mod}${from ? ` (imported by ${from})` : ''}`); return; }
    const src = stripComments(read(mod));
    const re = /\bimport\s+(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"]+)['"]|\bexport\s+[\w*{}\s,$]+?\s+from\s+['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(src))) {
      const spec = m[1] || m[2];
      if (!spec.startsWith('.') && !spec.startsWith('/')) { problems.push(`${mod}: bare import "${spec}" (no bundler here)`); continue; }
      const target = spec.startsWith('/') ? spec : path.posix.normalize(path.posix.join(path.posix.dirname(mod), spec));
      if (/[?#]/.test(target)) problems.push(`${mod}: import "${spec}" has a query/hash; the service worker ignores them and the module would load twice`);
      visit(target.replace(/[?#].*$/, ''), mod);
    }
    if (/\bimport\s*\(/.test(src)) problems.push(`${mod}: dynamic import() is not checked against PRECACHE — use a static import`);
    order.push(mod);
  };
  visit(entry, null);
  return order;
}

/* Same-origin resources a page loads. */
export function pageResources(html) {
  const attr = (tag, name) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i')); return m ? m[1] : null; };
  const out = { moduleEntries: [], classicScripts: [], styles: [], modulepreload: [], other: [] };
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = attr(tag, 'src');
    if (!src) { out.other.push('INLINE_SCRIPT'); continue; }
    if (!isLocal(src)) continue;
    (/\btype\s*=\s*"module"/i.test(tag) ? out.moduleEntries : out.classicScripts).push(src);
  }
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const rel = (attr(tag, 'rel') || '').toLowerCase();
    const href = attr(tag, 'href');
    if (!isLocal(href)) continue;
    if (rel === 'stylesheet') out.styles.push(href);
    else if (rel === 'modulepreload') out.modulepreload.push(href);
    else if (['manifest', 'icon', 'apple-touch-icon', 'preload'].includes(rel)) out.other.push(href);
  }
  return out;
}

export function swInfo() {
  const sw = read('/sw.js');
  const version = (sw.match(/const VERSION = '([^']+)'/) || [])[1];
  const block = (sw.match(/const PRECACHE = \[([\s\S]*?)\];/) || [])[1] || '';
  // Comments are stripped first: an apostrophe in a comment must not be read as a list entry.
  const precache = [...stripComments(block).matchAll(/'([^'\n]+)'/g)].map(m => m[1]);
  return { version, precache };
}
export const appVersion = () => (read('/js/version.js').match(/APP_VERSION = '([^']+)'/) || [])[1];

export function listPages() {
  const pages = fs.readdirSync(ROOT_DIR).filter(f => f.endsWith('.html')).map(f => '/' + f);
  if (fs.existsSync(path.join(ROOT_DIR, 'tools'))) {
    fs.readdirSync(path.join(ROOT_DIR, 'tools')).filter(f => f.endsWith('.html')).forEach(f => pages.push('/tools/' + f));
  }
  return pages.sort();
}

export function runChecks() {
  const errors = [];
  const notes = [];
  const { version, precache } = swInfo();
  const av = appVersion();
  const pre = new Set(precache);

  if (!av) errors.push('js/version.js: APP_VERSION not found');
  if (!version) errors.push('sw.js: VERSION not found');
  if (av && version && version !== 'agcm-v' + av) errors.push(`sw.js VERSION is "${version}" but APP_VERSION is "${av}" (expected "agcm-v${av}")`);

  precache.forEach(u => {
    const file = u === '/' ? '/index.html' : u;
    if (!exists(file)) errors.push(`PRECACHE entry ${u} does not exist on disk`);
  });
  const dupes = precache.filter((u, i) => precache.indexOf(u) !== i);
  if (dupes.length) errors.push('PRECACHE has duplicates: ' + dupes.join(', '));

  const allModules = new Set();
  for (const page of listPages()) {
    const archived = ARCHIVED_PAGES.includes(page);
    const res = pageResources(read(page));
    const problems = [];
    const graph = [];
    res.moduleEntries.forEach(e => moduleGraph(e, problems).forEach(m => { if (!graph.includes(m)) graph.push(m); }));
    problems.forEach(p => errors.push(`${page}: ${p}`));
    graph.forEach(m => allModules.add(m));
    if (res.other.includes('INLINE_SCRIPT')) errors.push(`${page}: inline <script> (CSP is script-src 'self')`);

    [...res.classicScripts, ...res.styles, ...res.modulepreload, ...res.other.filter(x => x !== 'INLINE_SCRIPT')]
      .forEach(u => { if (!exists(u)) errors.push(`${page}: references missing file ${u}`); });
    res.classicScripts.forEach(s => { if (!CLASSIC_ALLOWED.includes(s)) errors.push(`${page}: classic <script src="${s}"> — use type="module" (only ${CLASSIC_ALLOWED.join(', ')} stays classic)`); });

    const pre1 = new Set(res.modulepreload);
    const missingPreload = graph.filter(m => !pre1.has(m));
    const extraPreload = res.modulepreload.filter(m => !graph.includes(m));
    if (missingPreload.length) errors.push(`${page}: modulepreload missing ${missingPreload.join(', ')}`);
    if (extraPreload.length) errors.push(`${page}: modulepreload lists modules it never imports: ${extraPreload.join(', ')}`);

    if (archived) {
      notes.push(`${page}: archived — exempt from PRECACHE (${graph.length} modules checked for existence only)`);
      if (pre.has(page)) errors.push(`${page} is archived but still in PRECACHE`);
      continue;
    }
    const needed = [page, ...graph, ...res.classicScripts, ...res.styles];
    const missing = needed.filter(u => !pre.has(u));
    if (missing.length) errors.push(`${page}: not in sw.js PRECACHE (breaks offline): ${missing.join(', ')}`);
    notes.push(`${page}: ${graph.length} modules, all precached`);
  }

  [...allModules].forEach(m => {
    if (OLD_CLASSIC_PATHS.includes(m)) errors.push(`${m} is an ES module at a path older workers cached as a classic script — give it a new path`);
  });
  OLD_CLASSIC_PATHS.forEach(p => { if (pre.has(p)) errors.push(`PRECACHE still lists removed classic file ${p}`); });

  return { errors, notes, version, appVersion: av, precacheCount: precache.length, moduleCount: allModules.size };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const r = runChecks();
  r.notes.forEach(n => console.log('  ok   ' + n));
  if (r.errors.length) {
    r.errors.forEach(e => console.error('  FAIL ' + e));
    console.error(`\ncheck-release: ${r.errors.length} problem(s).`);
    process.exit(1);
  }
  console.log(`\ncheck-release: OK — APP_VERSION ${r.appVersion}, sw ${r.version}, ${r.precacheCount} precached files, ${r.moduleCount} modules.`);
}
