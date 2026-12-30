/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/helpers.js
   Small helpers shared by js/portal/main.js and the per-tool modules in js/portal/modules/.
   Anything that needs the active rig takes it as an argument: no module-level state lives here.
   ========================================================= */
import { html, escapeHTML, openDialog, closeDialog } from '../core.js';
import { resolveTokens, TOKEN_FALLBACK } from '../rig/tokens.js';

export const fresh = v => JSON.parse(JSON.stringify(v)); // never mutate the shared seed data
export const pad2 = n => String(n).padStart(2, '0');

export const channelByNum = (rig, n) => rig.channels.find(c => c.ch === n) || null;
export const channelById = (rig, id) => rig.channels.find(c => c.id === id) || null;
// Mic text for patch sheets: flags a channel whose preferred stagebox port is dead.
export const channelMic = c => (c.rerouted ? `${c.mic} (reroute: preferred port is broken)` : c.mic);

/* "Fader 18 faulty; MIX 2 left unassigned" (or "no console faults"). */
export function consoleFaultText(rig) {
  const f = rig.faults, parts = [];
  if (f.brokenFaders.length) parts.push(`Fader ${f.brokenFaderText} faulty`);
  if (f.faultyBuses.length) parts.push(`${f.faultyBusText} left unassigned`);
  return parts.join('; ') || 'no console faults';
}

/* Venue <select>: the rig's venues, plus the plan's own venue when it is a custom or imported one
   (kept as an extra option so it is never silently replaced by the first venue in the list). */
export function fillVenueSelect(sel, current, rigVenues) {
  if (!sel) return;
  const venues = [...rigVenues];
  const custom = current && !venues.includes(current) ? current : null;
  sel.innerHTML = html`${venues.map(v => html`<option value="${v}">${v}</option>`)}${custom ? html`<option value="${custom}">${custom} (custom)</option>` : ''}`;
  sel.value = current && (custom || venues.includes(current)) ? current : (venues[0] || '');
}

export function formatFreqLabel(hz) {
  const f = Number(hz) || 0;
  return f >= 1000 ? (f / 1000).toFixed(f % 1000 === 0 ? 1 : 2) + ' kHz' : Math.round(f) + ' Hz';
}

export const byId = id => document.getElementById(id);

/* Redraw part of the page without dropping keyboard focus. Rebuilding markup removes the focused control and
   the browser then sends focus to <body>. After redraw() focus goes to, in order: the same control (its id, or
   its action + data-arg), the control that took its place in the list, then fallback(). Does nothing when focus
   was outside root, survived, or was moved by redraw() itself. Only a visible (keyboard) focus may scroll. */
const ACTION_ATTRS = ['data-action', 'data-change-action', 'data-input-action'];
export function keepFocus(root, redraw, fallback) {
  const from = document.activeElement;
  if (!root || !from || from === document.body || !root.contains(from)) { redraw(); return; }
  const preventScroll = !from.matches(':focus-visible');
  const attr = ACTION_ATTRS.find(a => from.hasAttribute(a));
  const peers = () => (attr ? [...root.querySelectorAll(`[${attr}="${CSS.escape(from.getAttribute(attr))}"]`)] : []);
  const at = peers().indexOf(from);
  redraw();
  const now = document.activeElement;
  if (now && now !== document.body) return;
  const list = peers();
  const same = from.id ? byId(from.id) : list.find(el => el.getAttribute('data-arg') === from.getAttribute('data-arg'));
  const to = same || list[Math.min(at, list.length - 1)] || (fallback && fallback());
  if (to) to.focus({ preventScroll });
}

/* Fill one data-cfg-tpl template: {name} → values[name] (an unknown name stays as written) and rig tokens
   such as {ch:lead-vocal} (js/rig/tokens.js) → the active rig's number, or "—" when a custom rig has no
   such channel. asHtml: every inserted value is escaped; only the template's own markup is trusted. */
export function fillTemplate(tpl, values, rig, asHtml = false) {
  return String(tpl ?? '').replace(/\{([^{}]+)\}/g, (m, key) => {
    const v = /^[A-Za-z]+$/.test(key) ? values[key] : resolveTokens(m, rig, null, '', TOKEN_FALLBACK);
    if (v === undefined || v === null || typeof v === 'object') return m;
    return asHtml ? escapeHTML(v) : String(v);
  });
}

/* ── Song tempo field. While someone types, only a finished value in range counts ("1" and "12" on the way
   to "120" do not); clampBpm() is for leaving the field, where an empty one goes back to the last tempo. ── */
export const BPM_MIN = 40, BPM_MAX = 220;
export function typedBpm(text) {
  const n = parseFloat(text);
  return n >= BPM_MIN && n <= BPM_MAX ? n : null;
}
export function clampBpm(text, fallback) {
  const n = parseFloat(text);
  return Number.isFinite(n) ? Math.max(BPM_MIN, Math.min(BPM_MAX, n)) : fallback;
}

/* ── One confirmation dialog (#modal-confirm, native <dialog>) for every removal that cannot be undone.
   onConfirm runs only after the confirm button; Cancel, the X, Esc and the privacy screen drop it. The page
   behind can be redrawn while the dialog is open (another tab saved), so onConfirm must look its target up
   again by id, never use an object captured earlier. ── */
let pendingConfirm = null;
export function confirmAction({ title, body, label, onConfirm }) {
  const dlg = byId('modal-confirm');
  if (!dlg) return;
  byId('modal-confirm-title').textContent = title;
  byId('modal-confirm-text').textContent = body;
  byId('modal-confirm-ok').textContent = label;
  if (!dlg.dataset.confirmWatch) {
    dlg.dataset.confirmWatch = '1';
    dlg.addEventListener('close', () => { if (!dlg.open) pendingConfirm = null; });
  }
  pendingConfirm = onConfirm;
  openDialog(dlg, byId('modal-confirm-cancel'));
}
export function acceptConfirm() {
  const run = pendingConfirm;
  pendingConfirm = null;
  closeDialog(byId('modal-confirm'));
  if (run) run();
}
export const cancelConfirm = () => closeDialog(byId('modal-confirm'));

/* ── Dialog form validation: the same inline pattern as the public request form (css/styles.css .field-err).
   requireFields() marks every empty required field with aria-invalid and a linked message, focuses the
   first one and returns false; editing a field clears its message. ── */
export function clearFieldError(input) {
  if (!input) return;
  input.removeAttribute('aria-invalid');
  const err = document.getElementById(input.id + '-err');
  if (err) err.remove();
  const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(x => x && x !== input.id + '-err');
  if (ids.length) input.setAttribute('aria-describedby', ids.join(' ')); else input.removeAttribute('aria-describedby');
}
export function showFieldError(input, message) {
  if (!input) return;
  clearFieldError(input);
  const p = document.createElement('p');
  p.className = 'field-err';
  p.id = input.id + '-err';
  p.textContent = message;
  input.insertAdjacentElement('afterend', p);
  input.setAttribute('aria-invalid', 'true');
  const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  input.setAttribute('aria-describedby', [...ids, p.id].join(' '));
  if (!input.dataset.errWatch) {
    input.dataset.errWatch = '1';
    input.addEventListener('input', () => clearFieldError(input));
  }
}
/* fields: [[id, 'Event name'], …] — returns true when every field has a value. */
export function requireFields(fields) {
  let first = null;
  for (const [id, label] of fields) {
    const el = byId(id);
    if (!el) continue;
    if (el.value.trim()) { clearFieldError(el); continue; }
    showFieldError(el, `${label} is required.`);
    if (!first) first = el;
  }
  if (first) first.focus();
  return !first;
}
export function resetFields(ids) {
  ids.forEach(id => { const el = byId(id); if (el) { clearFieldError(el); if (el.tagName !== 'SELECT') el.value = ''; } });
}
