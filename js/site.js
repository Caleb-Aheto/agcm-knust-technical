/* =========================================================
   AGCM – KNUST Technical Department  |  js/site.js
   Entry module for every page: shared header/footer, theme control, lightbox, nav auto-hide,
   hero meter, scroll reveal, offline indicator and service-worker registration.
   Page-specific code lives in js/pages/*.js and js/portal/*.js, which import this module first.
   js/theme-init.js (classic, synchronous, in <head>) has already applied the theme before first paint.
   ========================================================= */
import { $, $$, store, ROOT, toast, attachReveal, prefersReducedMotion } from './core.js';
import { renderLayout } from './layout.js';

renderLayout();

const calm = prefersReducedMotion();

/* ── Theme: Light / Dark / Booth (3-segment radiogroup) ──
   A theme is saved ONLY when the visitor picks one, so first-time visitors keep following
   prefers-color-scheme (including live OS switches). Booth is never chosen automatically.
   agcm_theme stays its own key (not in PortalState): theme-init.js must read it synchronously. */
const THEMES = ['light', 'dark', 'booth'];
const savedTheme = () => { const t = store.get('agcm_theme'); return THEMES.includes(t) ? t : null; };
const systemTheme = () => (typeof window.agcmSystemTheme === 'function' ? window.agcmSystemTheme() : 'light');
export function currentTheme() {
  const r = document.documentElement;
  return r.dataset.tone === 'booth' ? 'booth' : (r.dataset.theme === 'dark' ? 'dark' : 'light');
}
function syncThemeControls(mode) {
  $$('.theme-switch [data-theme-target]').forEach(b => {
    const on = b.dataset.themeTarget === mode;
    b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
}
function applyTheme(t) {
  let mode = THEMES.includes(t) ? t : 'light';
  if (typeof window.agcmApplyTheme === 'function') mode = window.agcmApplyTheme(mode);
  else {
    const r = document.documentElement;
    r.setAttribute('data-theme', mode === 'light' ? 'light' : 'dark');
    if (mode === 'booth') r.setAttribute('data-tone', 'booth');
    else r.removeAttribute('data-tone');
  }
  syncThemeControls(mode);
  window.dispatchEvent(new CustomEvent('agcm-theme-change', { detail: mode }));
  return mode;
}
/* A theme the visitor picks crossfades for 180ms through a same-document View Transition.
   html.theme-xfade scopes the transition styles in css/styles.css to this transition only, so
   page-to-page navigations keep their own. A newer pick skips an older transition; the class is
   removed only when the latest one finishes. No crossfade under reduced motion or without the API. */
let xfadeSeq = 0;
function withThemeCrossfade(change) {
  const root = document.documentElement;
  if (calm || typeof document.startViewTransition !== 'function') { change(); return; }
  const seq = ++xfadeSeq;
  root.classList.add('theme-xfade');
  const vt = document.startViewTransition(change);
  vt.finished.finally(() => { if (seq === xfadeSeq) root.classList.remove('theme-xfade'); });
}
export function setTheme(t) {
  const mode = THEMES.includes(t) ? t : 'light';
  store.set('agcm_theme', mode);
  withThemeCrossfade(() => applyTheme(mode));
  return mode;
}
$$('.theme-switch').forEach(group => {
  group.addEventListener('click', e => {
    const seg = e.target.closest('[data-theme-target]');
    if (seg) setTheme(seg.dataset.themeTarget);
  });
  // WAI-ARIA radiogroup keys: arrows cycle Light -> Dark -> Booth (wrapping), Home/End jump.
  group.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    let next = null;
    if (step) next = THEMES[(THEMES.indexOf(currentTheme()) + step + THEMES.length) % THEMES.length];
    else if (e.key === 'Home') next = THEMES[0];
    else if (e.key === 'End') next = THEMES[THEMES.length - 1];
    if (!next) return;
    e.preventDefault();
    setTheme(next);
    const btn = group.querySelector(`[data-theme-target="${next}"]`);
    if (btn) btn.focus();
  });
});
syncThemeControls(currentTheme());
try {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!savedTheme()) applyTheme(systemTheme());
  });
} catch (e) { /* very old Safari: no live follow */ }

/* ── Print / Save PDF always uses the light, ink-friendly palette ──
   Many dark-mode rules hard-code light text colours, so the live attributes switch to Light for the
   duration of the print and the visitor's theme comes back afterwards (nothing is saved). css/styles.css
   also forces light tokens inside @media print as a fallback. */
(function printPaletteGuard() {
  let restore = null;
  window.addEventListener('beforeprint', () => {
    if (restore !== null) return;
    restore = currentTheme();
    if (restore !== 'light' && typeof window.agcmApplyTheme === 'function') window.agcmApplyTheme('light');
  });
  window.addEventListener('afterprint', () => {
    if (restore && restore !== 'light' && typeof window.agcmApplyTheme === 'function') window.agcmApplyTheme(restore);
    restore = null;
  });
})();

/* ── Logo lightbox: the header crest opens a larger copy. Esc, the close button or a backdrop click closes it,
   and focus returns to the control that opened it. (The multi-image gallery carousel was removed with the
   gallery page in v1.11; this is all that remains.) ── */
const lm = $('#lm');
const lmImg = $('#lm-img');
const lmClose = $('#lm-close');
let lastFocusedEl = null;

export function openModalImage(src, altText) {
  if (!lm || !lmImg) return;
  lastFocusedEl = document.activeElement;
  lmImg.src = src;
  lmImg.alt = altText || 'AGCM-KNUST Technical Department preview';
  lm.hidden = false;
  if (lmClose) lmClose.focus();
}
export function closeModalImage() {
  if (!lm || lm.hidden) return;
  lm.hidden = true;
  if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') lastFocusedEl.focus();
}

if ($('#logo')) {
  $('#logo').onclick = () => openModalImage(ROOT + 'assets/logo-952.webp', 'AGCM-KNUST Technical Department crest');
}
if (lm) {
  lm.onclick = e => { if (e.target === lm || e.target === lmClose) closeModalImage(); };
  addEventListener('keydown', e => {
    if (lm.hidden) return;
    if (e.key === 'Escape') closeModalImage();
    else if (e.key === 'Tab' && lmClose) { e.preventDefault(); lmClose.focus(); } // the close button is the only control
  });
}

/* ── Auto-hide top bar on scroll down, restore on scroll up ──
   Not on pages marked <body data-steady-nav> (the Audio Portal): at the console the bar stays put. */
let ly = 0;
addEventListener('scroll', () => {
  if (document.body.hasAttribute('data-steady-nav')) return;
  const y  = scrollY;
  const tn = $('.topnav');
  if (tn) tn.classList.toggle('hide', y > ly && y > 140);
  ly = y;
}, { passive: true });

/* ── Hero level meter ──
   The bars settle once from silence to a fixed resting profile (CSS meter-settle, staggered by --i) and
   then hold still: no animation loop. Moving a mouse over the meter raises the bars under the cursor
   (mouse only, so a finger scrolling past never sticks a peak); leaving returns them to rest.
   Under reduced motion the bars render directly at rest and ignore the pointer.
   --h and --i are set through the CSSOM (style.setProperty), which CSP style-src 'self' allows. */
const meter = $('.meter');
if (meter) {
  const N = 32;
  meter.innerHTML = '<i></i>'.repeat(N);
  const bars = $$('i', meter);
  const clampLevel = v => Math.min(1, Math.max(.06, v));
  const rest = bars.map((_, i) => clampLevel(.44 + .17 * Math.sin(i * .5 + .6) + .09 * Math.sin(i * 1.7 + 1.3) - .12 * (i / N)));
  const draw = px => bars.forEach((b, i) => {
    const peak = px >= 0 ? .55 * Math.exp(-(((i / N - px) * 7) ** 2)) : 0;
    b.style.setProperty('--h', clampLevel(rest[i] + peak).toFixed(3));
  });
  bars.forEach((b, i) => b.style.setProperty('--i', String(i)));
  draw(-1);

  if (!calm) {
    let px = -1;
    let queued = false;
    const queueDraw = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; draw(px); });
    };
    meter.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const r = meter.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width;
      queueDraw();
    });
    meter.addEventListener('pointerleave', () => { px = -1; queueDraw(); });
  }
}

/* Static .rv elements in the page markup. Page modules attach reveal to the cards they render. */
attachReveal($$('.rv'));

/* ── Offline support: service worker + "showing saved copy" indicator ──
   The indicator cannot miss its signal:
   1. navigator.onLine === false at load, or an 'offline' event later, shows it directly.
   2. A client-initiated handshake: the message listener is attached BEFORE this page asks the worker
      whether it was served from cache, and the worker only ever replies to that question, so a reply
      can never arrive before anyone is listening. */
(function offlineSupport() {
  if (!('serviceWorker' in navigator)) return;
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (location.protocol !== 'https:' && !isLocal) return;

  let announced = false;
  const announceSavedCopy = () => {
    if (announced) return;
    announced = true;
    toast('Offline — showing saved copy');
  };

  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.type === 'agcm-page-status' && e.data.fromCache) announceSavedCopy();
  });
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'agcm-page-status?', url: location.href });
  }
  if (navigator.onLine === false) announceSavedCopy();
  window.addEventListener('offline', () => toast('Offline — the portal keeps working from the saved copy'));
  window.addEventListener('online', () => { announced = false; toast('Back online'); });

  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(reg => {
      // Browsers re-check /sw.js on every navigation; also re-check when a long-open tab comes back.
      let lastCheck = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 5 * 60 * 1000) return;
        lastCheck = Date.now();
        reg.update().catch(() => {});
      });
    }).catch(() => { /* private mode / blocked: the site still works online */ });
  };
  // Modules run before 'load'; if the page already loaded (slow import chain), register now.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
})();
