/* =========================================================
   AGCM – KNUST Technical Department  |  js/site.js
   Entry module for every page: shared header/footer, theme control, lightbox, nav auto-hide,
   ripple, hero meter, scroll reveal, offline indicator and service-worker registration.
   Page-specific code lives in js/pages/*.js and js/portal/*.js, which import this module first.
   js/theme-init.js (classic, synchronous, in <head>) has already applied the theme before first paint.
   ========================================================= */
import { $, $$, store, icon, ROOT, toast, attachReveal, prefersReducedMotion } from './core.js';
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
export function setTheme(t) {
  const mode = THEMES.includes(t) ? t : 'light';
  store.set('agcm_theme', mode);
  return applyTheme(mode);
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

/* ── Accessible Modal / Lightbox with Focus, Keyboard & Touch Swipe Navigation ── */
const lm = $('#lm');
const lmImg = $('#lm-img');
const lmClose = $('#lm-close');
let lastFocusedEl = null;
let lbPlaylist = [];
let lbIndex = -1;
let lbCaptionEl = null;
let lbPrevBtn = null;
let lbNextBtn = null;

if (lm && lmClose) {
  lbCaptionEl = document.createElement('div');
  lbCaptionEl.className = 'modal-caption';
  lbCaptionEl.id = 'lm-caption';
  const navRow = document.createElement('div');
  navRow.className = 'modal-nav-row';
  lbPrevBtn = document.createElement('button');
  lbPrevBtn.type = 'button';
  lbPrevBtn.className = 'modal-step-btn';
  lbPrevBtn.id = 'lm-prev';
  lbPrevBtn.setAttribute('aria-label', 'Previous gallery image');
  lbPrevBtn.innerHTML = `${icon('chevron-left')}<span>Prev</span>`;
  lbNextBtn = document.createElement('button');
  lbNextBtn.type = 'button';
  lbNextBtn.className = 'modal-step-btn';
  lbNextBtn.id = 'lm-next';
  lbNextBtn.setAttribute('aria-label', 'Next gallery image');
  lbNextBtn.innerHTML = `<span>Next</span>${icon('chevron-right')}`;
  lmClose.parentNode.insertBefore(lbCaptionEl, lmClose);
  lmClose.parentNode.insertBefore(navRow, lmClose);
  navRow.appendChild(lbPrevBtn);
  navRow.appendChild(lmClose);
  navRow.appendChild(lbNextBtn);
  lbPrevBtn.onclick = e => { e.stopPropagation(); stepLightbox(-1); };
  lbNextBtn.onclick = e => { e.stopPropagation(); stepLightbox(1); };
}

function renderLightboxItem() {
  if (!lm || !lmImg) return;
  const hasList = lbPlaylist.length > 1 && lbIndex >= 0;
  if (lbPrevBtn) lbPrevBtn.hidden = !hasList;
  if (lbNextBtn) lbNextBtn.hidden = !hasList;
  if (hasList) {
    const item = lbPlaylist[lbIndex];
    lmImg.src = item.src;
    lmImg.alt = item.alt || item.title || 'Gallery preview';
    if (lbCaptionEl) lbCaptionEl.textContent = `${lbIndex + 1} / ${lbPlaylist.length} • ${item.title || item.alt || ''}`;
    if (!calm) {
      lmImg.classList.remove('tab-anim');
      void lmImg.offsetWidth;
      lmImg.classList.add('tab-anim');
    }
  } else if (lbCaptionEl) {
    lbCaptionEl.textContent = lmImg.alt || '';
  }
}

export function stepLightbox(delta) {
  if (lbPlaylist.length <= 1 || lbIndex < 0) return;
  lbIndex = (lbIndex + delta + lbPlaylist.length) % lbPlaylist.length;
  renderLightboxItem();
}

export function openModalImage(src, altText, playlist = null, index = -1) {
  if (!lm || !lmImg) return;
  lastFocusedEl = document.activeElement;
  if (Array.isArray(playlist) && playlist.length > 0 && index >= 0) {
    lbPlaylist = playlist;
    lbIndex = index;
  } else {
    lbPlaylist = [];
    lbIndex = -1;
    lmImg.src = src;
    lmImg.alt = altText || 'AGCM-KNUST Technical Department preview';
  }
  renderLightboxItem();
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
    else if (e.key === 'ArrowLeft') stepLightbox(-1);
    else if (e.key === 'ArrowRight') stepLightbox(1);
    else if (e.key === 'Tab' && lmClose && lbPlaylist.length <= 1) {
      e.preventDefault();
      lmClose.focus();
    }
  });
  let touchX0 = 0, touchY0 = 0, touchT0 = 0;
  lm.addEventListener('touchstart', e => {
    if (!e.touches || e.touches.length !== 1) return;
    touchX0 = e.touches[0].clientX;
    touchY0 = e.touches[0].clientY;
    touchT0 = Date.now();
  }, { passive: true });
  lm.addEventListener('touchend', e => {
    if (!e.changedTouches || e.changedTouches.length !== 1 || !touchT0) return;
    const dx = e.changedTouches[0].clientX - touchX0;
    const dy = e.changedTouches[0].clientY - touchY0;
    const dt = Date.now() - touchT0;
    touchT0 = 0;
    if (dt <= 650 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      stepLightbox(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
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

/* ── Ripple on buttons ── */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn,.ch-btn');
  if (!b || calm) return;
  const r = b.getBoundingClientRect();
  const s = document.createElement('span');
  s.className = 'rip';
  s.style.left = e.clientX - r.left + 'px';
  s.style.top  = e.clientY - r.top  + 'px';
  b.appendChild(s);
  setTimeout(() => s.remove(), 600);
});

/* ── Hero VU level meter (Pauses automatically via IntersectionObserver when offscreen) ── */
const meter = $('.meter');
if (meter) {
  const N = 32;
  meter.innerHTML = '<i></i>'.repeat(N);
  const bars = $$('i', meter);
  let px = -1, t = 0, running = false, rafId = 0;
  const at = e => { const r = meter.getBoundingClientRect(); px = (e.clientX - r.left) / r.width; };
  meter.addEventListener('pointermove', at);
  meter.addEventListener('pointerdown', at);
  meter.addEventListener('pointerleave', () => px = -1);

  const tickMeter = () => {
    if (!running) return;
    t += .04;
    bars.forEach((b, i) => {
      let v = .25 + .2 * Math.sin(t + i * .5) + .12 * Math.sin(t * 2.3 + i);
      if (px >= 0) v += .6 * Math.exp(-(((i / N - px) * 7) ** 2));
      b.style.setProperty('--h', Math.min(1, Math.max(.06, v)));
    });
    if (!calm) rafId = requestAnimationFrame(tickMeter);
  };

  if (window.IntersectionObserver && !calm) {
    const mio = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && !running) {
          running = true;
          rafId = requestAnimationFrame(tickMeter);
        } else if (!entry.isIntersecting && running) {
          running = false;
          cancelAnimationFrame(rafId);
        }
      });
    }, { threshold: 0.05 });
    mio.observe(meter);
  } else {
    running = true;
    tickMeter();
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
