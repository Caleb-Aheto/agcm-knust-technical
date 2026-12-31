/* =========================================================
   AGCM – KNUST Technical Department  |  js/core.js
   Shared, side-effect-free helpers for every page module:
   DOM shortcuts, safe storage, escape-by-default HTML, icons, downloads, toast.
   ========================================================= */
export const $  = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const prefersReducedMotion = () => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
};

/* Storage that never throws (private mode, blocked storage, quota). */
export const store = {
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  remove: k => { try { localStorage.removeItem(k); return true; } catch (e) { return false; } }
};

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ── Escape-by-default HTML templating ──
   html`<p>${value}</p>` escapes every interpolated value. Nested html`` fragments
   and arrays of fragments pass through unescaped; null/undefined/false render as ''.
   Use rawHTML() ONLY for markup authored in this repo, never for user/import data. */
export class SafeHTML {
  constructor(str) { this.str = str; }
  toString() { return this.str; }
}
export function rawHTML(str) { return new SafeHTML(String(str ?? '')); }
function renderHTMLValue(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof SafeHTML) return v.str;
  if (Array.isArray(v)) return v.map(renderHTMLValue).join('');
  return escapeHTML(v);
}
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += renderHTMLValue(values[i]) + strings[i + 1];
  return new SafeHTML(out);
}

/* ── Icons: one shared sprite, /assets/icons/ui-v1.svg (Lucide, ISC). Always decorative, so hidden from
   screen readers: the visible text or aria-label next to it names the control.
   Never use icon() in the downloadable standalone patch sheet: the sprite is a separate file. ── */
export const ICON_SPRITE = '/assets/icons/ui-v1.svg';
export function icon(name, cls) {
  if (!/^[a-z0-9-]+$/.test(String(name))) return rawHTML('');
  return rawHTML(`<svg class="ico${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="${ICON_SPRITE}#i-${name}"/></svg>`);
}

/* ── Downloads: one helper so every blob: URL is released. Revoking synchronously right after click()
   can cancel the download in Safari and Firefox, so the URL is revoked a little later. ── */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.hidden = true;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ── Dynamic widths under CSP style-src 'self': markup carries data-pct="42.5" (never an inline style attribute),
   and this copies it into the --pct custom property through the CSS object model, which CSP allows.
   CSS turns --pct into a width or position (see .meter-fill / .meter-peak in css/portal.css). ── */
export function applyStyleVars(root) {
  if (!root) return;
  root.querySelectorAll('[data-pct]').forEach(el => {
    const n = Number(el.dataset.pct);
    if (Number.isFinite(n)) el.style.setProperty('--pct', n + '%');
  });
}

// Vercel at "/" is the only host, so every page (including 404s at deep URLs) resolves from the site root.
export const ROOT = '/';
// Data files may give photo paths relative to the site root ("assets/people/x.webp"); make them absolute.
export const assetURL = p => (!p || /^(?:[a-z]+:|\/)/i.test(p)) ? p : ROOT + p;

/* ── Toast notification (shared across site & Audio Portal) ── */
let toastTimer = 0;
export function toast(m) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2400);
}

/* ── Clipboard: resolves true only when the text really reached the clipboard. A missing API (no HTTPS),
   a denied permission or a rejected promise all resolve false, so callers never announce a copy that
   did not happen. ── */
export async function copyText(text) {
  try {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') return false;
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch (e) {
    return false;
  }
}

/* ── Native modal dialogs (<dialog>, opened with showModal()): the browser traps focus inside, makes the
   page behind inert and closes on Esc (a 'cancel' event; the privacy screen cancels it). These helpers add
   what the platform leaves to us: focus moves to the first field (or [autofocus]) on open and returns to
   the control that opened the dialog on close. ── */
const dialogReturn = new WeakMap();
export function openDialog(dlg, focusEl) {
  if (!dlg || typeof dlg.showModal !== 'function') return;
  if (!dlg.open) {
    const from = document.activeElement;
    if (from && from !== document.body) dialogReturn.set(dlg, from);
    dlg.showModal();
  }
  const target = focusEl || dlg.querySelector('[autofocus], input:not([type=hidden]):not([disabled]), textarea, select');
  if (target && typeof target.focus === 'function') target.focus();
}
export function closeDialog(dlg) {
  if (!dlg || !dlg.open) return;
  dlg.close();
}
/* Run once per dialog: restore focus whenever it closes (Esc, a close button or code). */
export function trackDialog(dlg) {
  if (!dlg || dlg.dataset.tracked) return;
  dlg.dataset.tracked = '1';
  dlg.addEventListener('close', () => {
    let back = dialogReturn.get(dlg);
    dialogReturn.delete(dlg);
    // An opener inside a menu that has since closed (the portal's "More" menu) cannot take focus: use its summary.
    const shut = back && back.closest && back.closest('details:not([open])');
    if (shut) back = shut.querySelector('summary');
    if (back && back.isConnected && typeof back.focus === 'function') back.focus();
  });
}

/* ── Scroll reveal: each item fades in once, the first time it enters the window ──
   Safe by default: the markup is visible, and .rv (hidden) is only ever added here, so no JavaScript, a failed
   module, reduced motion or a missing IntersectionObserver all leave everything showing.
   The page is measured after 'load', when the first scroll position is settled. Only items entirely below the
   window are hidden, so nothing on screen flashes. On a deep link (/#leadership) "the window" reaches down to
   where that jump lands, so the target and everything above it stay visible too.
   The observer uses threshold 0 (one pixel is enough, however tall the item) and counts everything above the
   window as already seen, so jumping past an item (End key, in-page link) reveals it as well. */
export function attachReveal(els) {
  if (!els.length || !window.IntersectionObserver || prefersReducedMotion()) return;
  const start = () => {
    let target = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* malformed hash */ }
    const fold = innerHeight + Math.max(0, target ? target.getBoundingClientRect().top : 0);
    const below = els.filter(el => el.getBoundingClientRect().top >= fold);
    const io = new IntersectionObserver(entries => {
      entries.filter(e => e.isIntersecting).forEach(({ target: el }) => {
        io.unobserve(el);
        el.classList.add('in');
        setTimeout(() => el.classList.remove('rv', 'in'), 1100);
      });
    }, { threshold: 0, rootMargin: '1000000px 0px 0px 0px' });
    below.forEach(el => {
      // Cards side by side follow one another by 60ms.
      const step = [...el.parentElement.children].filter(s => below.includes(s)).indexOf(el);
      el.style.setProperty('--d', Math.min(step, 3) * .06 + 's');
      el.classList.add('rv');
      io.observe(el);
    });
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
