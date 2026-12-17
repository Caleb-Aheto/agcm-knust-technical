/* =========================================================
   AGCM – KNUST Technical Department  |  sw.js  (service worker)
   Keeps the site and the FOH Audio Portal usable when venue Wi-Fi or mobile data drops.

   Strategy (zero-build site, no hashed filenames):
   • Pages, CSS, JS and data/*.js: NETWORK FIRST with a short timeout, falling back to the cache.
     Every good network response refreshes the cache, so online visitors always get the live release
     and nobody is pinned to a stale copy if VERSION is not bumped.
   • /assets/* (font, icons, logos): CACHE FIRST. vercel.json serves them "immutable", and any change
     must ship under a new filename.
   • Other sites (Spotify embed, Telegram, etc.), non-GET requests and error responses are never cached.

   Release checklist: bump APP_VERSION (js/version.js) and VERSION here together when PRECACHE changes
   (adds/removes/renames) or to purge old caches, then run `node scripts/check-release.mjs`.
   ES modules: never reuse a path an older worker cached as a classic script (check-release enforces it).
   Kill switch: see docs/ARCHITECTURE.md ("Service worker").
   ========================================================= */
// Must equal 'agcm-v' + APP_VERSION in js/version.js (a classic worker cannot import it); scripts/check-release.mjs enforces this.
const VERSION = 'agcm-v1.16.0';
const CACHE = VERSION + '-shell';
const NAV_TIMEOUT_MS = 3500;
const ASSET_TIMEOUT_MS = 3000;

const PRECACHE = [
  '/',
  '/index.html',
  '/404.html',
  '/tools/foh-portal.html',
  '/css/styles.css',
  '/css/portal.css',
  '/js/theme-init.js',
  // ES modules: every file of every active page's import graph (one missing file breaks the whole page offline).
  '/js/version.js',
  '/js/core.js',
  '/js/layout.js',
  '/js/site.js',
  '/js/pages/home.js',
  '/js/portal/main.js',
  '/js/portal/schema.js',
  '/js/portal/migrate.js',
  '/js/portal/state.js',
  '/js/portal/rig-editor.js',
  '/js/portal/helpers.js',
  '/js/portal/modules/planner.js',
  '/js/portal/modules/rig-patch.js',
  '/js/portal/modules/channels.js',
  '/js/portal/modules/soundcheck.js',
  '/js/portal/modules/recording-mastering.js',
  '/js/portal/modules/reference.js',
  '/js/portal/modules/gear.js',
  '/data/modules.js',
  '/data/site.js',
  '/data/rigs/agcm-default.js',
  '/js/rig/tokens.js',
  '/js/rig/schema.js',
  '/js/rig/derive.js',
  '/js/rig/presets.js',
  '/js/rig/editor.js',
  '/data/hardware.js',
  '/data/content/defaults.js',
  '/data/content/eq-guides.js',
  '/data/content/checklists.js',
  '/data/content/strategies.js',
  '/data/content/sops.js',
  '/data/content/roles.js',
  '/data/content/leadership.js',
  '/manifest.webmanifest',
  '/assets/fonts/inter-var-latin-v4.woff2',
  '/assets/favicon.png',
  '/assets/logo-88.webp',
  '/assets/logo-88.png',
  '/assets/logo-224.webp',
  '/assets/logo-224.png',
  '/assets/logo-952.webp',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/ui-v1.svg'
];
const MATCH = { ignoreSearch: true, ignoreVary: true };

/* A response that followed a redirect cannot be replayed for a navigation, so store a clean copy. */
async function storable(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}
const cacheable = res => res && res.ok && res.type === 'basic';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' skips the HTTP cache so a new release never precaches yesterday's files.
    await Promise.all(PRECACHE.map(async url => {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!cacheable(res)) throw new Error('Precache failed: ' + url + ' (' + res.status + ')');
      await cache.put(url, await storable(res));
    }));
    // Safe to take over at once: network-first never pins pages to an older release.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('agcm-') && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

/* Network first. Resolves to { res, fromCache }. The network request keeps running after a timeout
   and still refreshes the cache for next time. */
async function savedCopy(cacheKeys) {
  const cache = await caches.open(CACHE);
  for (const key of cacheKeys) {
    const hit = await cache.match(key, MATCH);
    if (hit) return hit;
  }
  return null;
}

/* "Lie-fi" guard: after a timeout or network error, treat the network as degraded for a short window
   and answer straight from the saved copy instead of making every file wait out its own timeout
   (hung requests also hold the browser's per-host connection slots). A fast success ends the window. */
const DEGRADED_WINDOW_MS = 30000;
let degradedUntil = 0;

function networkFirst(event, cacheKeys, timeoutMs) {
  if (Date.now() < degradedUntil) {
    return savedCopy(cacheKeys).then(hit => hit ? { res: hit, fromCache: true } : networkFirstLive(event, cacheKeys, timeoutMs));
  }
  return networkFirstLive(event, cacheKeys, timeoutMs);
}

function networkFirstLive(event, cacheKeys, timeoutMs) {
  // Started synchronously inside the fetch event so waitUntil is legal and the refresh outlives the timeout.
  const started = Date.now();
  const network = fetch(event.request).then(async res => {
    if (Date.now() - started < timeoutMs) degradedUntil = 0;
    if (cacheable(res)) {
      const cache = await caches.open(CACHE);
      await cache.put(cacheKeys[0], await storable(res.clone()));
    }
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  return (async () => {
    try {
      const res = await Promise.race([network, timeout(timeoutMs)]);
      if (res.status >= 500) {
        // Upstream / captive-portal hiccup: a saved copy beats an error page mid-service.
        const hit = await savedCopy(cacheKeys);
        if (hit) return { res: hit, fromCache: true };
      }
      return { res, fromCache: false };
    } catch (err) {
      degradedUntil = Date.now() + DEGRADED_WINDOW_MS;
      const hit = await savedCopy(cacheKeys);
      if (hit) return { res: hit, fromCache: true };
      // Slow network and nothing saved: keep waiting for the network after all.
      return { res: await network, fromCache: false };
    }
  })();
}

async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(event.request, MATCH);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (cacheable(res)) await cache.put(event.request, await storable(res.clone()));
  return res;
}

/* ── "Was this page served from the saved copy?" ──
   Pages ask (js/site.js) after attaching their listener; the worker only ever answers, never pushes,
   so the reply cannot be lost to a race. Entries expire after a minute. */
const savedCopyServed = new Map();
const pageKey = href => { const u = new URL(href); return u.origin + u.pathname; };
function rememberSavedCopy(event) {
  const now = Date.now();
  if (event.resultingClientId) savedCopyServed.set('client:' + event.resultingClientId, now);
  savedCopyServed.set('url:' + pageKey(event.request.url), now);
}
self.addEventListener('message', event => {
  const data = event.data;
  if (!data || data.type !== 'agcm-page-status?' || !event.source) return;
  const now = Date.now();
  for (const [k, t] of savedCopyServed) if (now - t > 60000) savedCopyServed.delete(k);
  const byClient = 'client:' + event.source.id;
  const byUrl = typeof data.url === 'string' ? 'url:' + pageKey(data.url) : '';
  const fromCache = savedCopyServed.has(byClient) || (byUrl && savedCopyServed.has(byUrl));
  savedCopyServed.delete(byClient);
  if (byUrl) savedCopyServed.delete(byUrl);
  event.source.postMessage({ type: 'agcm-page-status', fromCache: !!fromCache });
});

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline | AGCM - KNUST Technical Department</title>
<link rel="stylesheet" href="/css/styles.css"></head><body><main id="main"><section class="err"><div class="err__copy">
<p class="kicker">No connection</p>
<h1 class="err__title">You're offline</h1>
<p class="lead text-sec offline-note">This page hasn't been saved on this device yet. The saved pages still work:</p>
<p class="hero-actions offline-actions"><a class="btn" href="/tools/foh-portal.html">Open the Crew Portal</a> <a class="btn-subtle" href="/">Home</a></p>
</div></section></main></body></html>`;

async function handleNavigation(event) {
  const path = new URL(event.request.url).pathname;
  // "/" and "/index.html" are the same page: either saved copy satisfies both.
  const keys = path === '/' || path === '/index.html' ? [path, path === '/' ? '/index.html' : '/'] : [path];
  try {
    const { res, fromCache } = await networkFirst(event, keys, NAV_TIMEOUT_MS);
    if (fromCache) rememberSavedCopy(event);
    return res;
  } catch (err) {
    return new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(event));
  } else if (/\.(?:css|js|webmanifest)$/.test(url.pathname)) {
    event.respondWith(networkFirst(event, [url.pathname], ASSET_TIMEOUT_MS).then(r => r.res));
  }
  // Anything else (robots.txt, sitemap.xml, future API routes) goes straight to the network, uncached.
});
