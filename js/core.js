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

/* ── Scroll reveal (shared helper) ── */
export function attachReveal(els) {
  if (!els.length || !window.IntersectionObserver || prefersReducedMotion()) {
    els.forEach(c => c.classList.remove('rv'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
        setTimeout(() => e.target.classList.remove('rv', 'in'), 1100);
      }
    });
  }, { threshold: .1 });
  els.forEach((c, i) => { c.style.setProperty('--d', (i % 4) * .06 + 's'); io.observe(c); });
}
