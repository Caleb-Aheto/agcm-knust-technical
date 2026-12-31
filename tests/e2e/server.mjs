/* Static server for the browser tests (developer-only, never deployed). It serves the repo root with the headers
   and redirects of vercel.json, so a Content-Security-Policy violation fails a test here, not on the live site.
   Only upgrade-insecure-requests is dropped: this server is plain HTTP. */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.E2E_PORT) || 4179;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml'
};

const vercel = JSON.parse(await fs.readFile(path.join(ROOT, 'vercel.json'), 'utf8'));
const rules = vercel.headers.map(r => ({ match: new RegExp(`^${r.source}$`), headers: r.headers }));

function headersFor(pathname) {
  const out = {};
  rules.filter(r => r.match.test(pathname)).forEach(r => r.headers.forEach(({ key, value }) => { out[key] = value; }));
  out['Content-Security-Policy'] = out['Content-Security-Policy'].replace(/;?\s*upgrade-insecure-requests/, '');
  return out;
}
async function readSiteFile(pathname) {
  const file = path.join(ROOT, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(ROOT + path.sep)) return null;
  try { return { file, body: await fs.readFile(file) }; } catch { return null; }
}

http.createServer(async (req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  const redirect = vercel.redirects.find(r => r.source === pathname);
  if (redirect) { res.writeHead(307, { Location: redirect.destination }).end(); return; }
  const found = await readSiteFile(pathname);
  const { file, body } = found || await readSiteFile('/404.html');
  res.writeHead(found ? 200 : 404, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', ...headersFor(pathname) });
  res.end(body);
}).listen(PORT, '127.0.0.1', () => console.log(`Serving ${ROOT} on http://127.0.0.1:${PORT}`));
