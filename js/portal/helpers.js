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
