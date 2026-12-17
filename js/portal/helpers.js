/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/helpers.js
   Small pure helpers shared by js/portal/main.js and the per-tool modules in js/portal/modules/.
   Anything that needs the active rig takes it as an argument: no module-level state lives here.
   ========================================================= */
import { html } from '../core.js';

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
