/* =========================================================
   AGCM - KNUST rig editor operations — pure edits on an agcm-rig preset
   The portal's Rig Editor (js/portal/rig-editor.js) calls these; they are tested under Node.
   No DOM and no storage access.

   Rules
   • Every operation takes a preset and returns a NEW preset (the one passed in is never changed).
     It does not validate: the caller runs savedPresetProblems() (js/rig/presets.js) and saves only a
     valid result, so a half-typed value (an empty name) is reported instead of stored.
   • Operations keep the preset's cross-references consistent so ordinary edits never produce an
     invalid rig: channels stay numbered 1..N with console.channelCount = N; removing a channel drops
     it from DCAs, service templates (patchPresets), its EQ preset and console.rescueChannel; removing
     a bus unhooks its output, sends, fault entry and console.subBus; changing a stagebox's size or
     output labels moves or drops what used the old ports.
   • Ids (channel / bus / output / DCA / crew-role ids, template keys) are generated once and never
     change: saved patch selections, EQ edits and plan crew assignments are keyed by them.
   • Optional fields are removed rather than stored empty (no tape → no `tape` key).
   ========================================================= */
import { MAX_EQ_BANDS, DEFAULT_EQ_BANDS, SHORT_LABEL_MAX, TAPE_COLORS } from './schema.js';

export const TEXT_MAX = 120;
export const MAX_CHANNELS = 256;
export const MAX_PORTS = 256;

export class RigEditError extends Error {
  constructor(message) { super(message); this.name = 'RigEditError'; }
}

const clone = v => JSON.parse(JSON.stringify(v));
const text = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);
const toInt = (v, min, max) => {
  const n = typeof v === 'number' ? v : parseInt(String(v).trim(), 10);
  if (!Number.isInteger(n) || n < min || n > max) throw new RigEditError(`must be a whole number ${min}–${max}`);
  return n;
};
const findOr = (list, pred, what) => {
  const x = list.find(pred);
  if (!x) throw new RigEditError(`unknown ${what}`);
  return x;
};

/* "Lead Vocal 2" → "lead-vocal-2" (a schema slug); fallback when nothing usable is left. */
export function slugify(value, fallback = 'item') {
  const s = String(value ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || fallback;
}
/* base, base-2, base-3 … — the first one not in `taken`. */
export function uniqueId(base, taken) {
  const set = taken instanceof Set ? taken : new Set(taken);
  if (!set.has(base)) return base;
  for (let n = 2; ; n++) if (!set.has(`${base}-${n}`)) return `${base}-${n}`;
}
/* Identifier-safe variant (channel keys, template keys): base, base_2, base_3 … */
export function uniqueKey(base, taken) {
  const set = taken instanceof Set ? taken : new Set(taken);
  if (!set.has(base)) return base;
  for (let n = 2; ; n++) if (!set.has(`${base}_${n}`)) return `${base}_${n}`;
}
/* Comma / space separated whole numbers ("18, 20 21") → sorted unique list. Throws on anything else. */
export function parseNumberList(value, min, max) {
  const parts = String(value ?? '').split(/[\s,;]+/).filter(Boolean);
  const nums = parts.map(p => {
    const range = p.match(/^(\d+)[–-](\d+)$/);
    if (range) {
      const a = toInt(range[1], min, max), b = toInt(range[2], min, max);
      if (b < a) throw new RigEditError(`range "${p}" is backwards`);
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    }
    return [toInt(p, min, max)];
  }).flat();
  return [...new Set(nums)].sort((a, b) => a - b);
}

// ── internal consistency helpers ──
function renumber(p) {
  p.channels.forEach((c, i) => { c.ch = i + 1; });
  p.console.channelCount = p.channels.length;
  p.faults.brokenFaders = p.faults.brokenFaders.filter(n => n <= p.channels.length);
}
function dropChannelRefs(p, ids) {
  const gone = new Set(ids);
  const keys = new Set(p.channels.filter(c => gone.has(c.id)).map(c => c.key));
  p.dcas.forEach(d => { d.channels = d.channels.filter(id => !gone.has(id)); });
  Object.values(p.patchPresets).forEach(pp => { if (Array.isArray(pp.channels)) pp.channels = pp.channels.filter(id => !gone.has(id)); });
  keys.forEach(k => { delete p.eqPresets[k]; });
  if (gone.has(p.console.rescueChannel)) delete p.console.rescueChannel;
}
const eqBandsOf = p => p.console.eqBands ?? DEFAULT_EQ_BANDS;
const usedPorts = (p, exceptId) => new Set(p.channels.filter(c => c.id !== exceptId && c.port != null).map(c => c.port));

// ───────────────────────── Console ─────────────────────────

export const CONSOLE_TEXT_FIELDS = Object.freeze(['name', 'short', 'model', 'full', 'busPrefix', 'sceneSlot']);
export function setConsoleField(preset, field, value) {
  if (!CONSOLE_TEXT_FIELDS.includes(field)) throw new RigEditError(`unknown console field "${field}"`);
  const p = clone(preset);
  p.console[field] = text(value);
  return p;
}

/* EQ bands per channel strip (1–8). Fewer bands trims every EQ preset to fit. */
export function setEqBands(preset, value) {
  const n = toInt(value, 1, MAX_EQ_BANDS);
  const p = clone(preset);
  p.console.eqBands = n;
  Object.values(p.eqPresets).forEach(e => { if (Array.isArray(e.eq) && e.eq.length > n) e.eq = e.eq.slice(0, n); });
  return p;
}

/* Console input count = the number of channels: grows with new inputs or drops trailing channels. */
export function setChannelCount(preset, value) {
  const n = toInt(value, 1, MAX_CHANNELS);
  let p = clone(preset);
  if (n < p.channels.length) {
    dropChannelRefs(p, p.channels.slice(n).map(c => c.id));
    p.channels = p.channels.slice(0, n);
    renumber(p);
  }
  while (p.channels.length < n) p = addChannel(p).preset;
  return p;
}

export function setBrokenFaders(preset, value) {
  const p = clone(preset);
  p.faults.brokenFaders = Array.isArray(value) ? [...new Set(value)].sort((a, b) => a - b) : parseNumberList(value, 1, p.channels.length);
  return p;
}

// ───────────────────────── Stagebox ─────────────────────────

export const STAGEBOX_TEXT_FIELDS = Object.freeze(['brand', 'spec']);
export function setStageboxField(preset, field, value) {
  if (!STAGEBOX_TEXT_FIELDS.includes(field)) throw new RigEditError(`unknown stagebox field "${field}"`);
  const p = clone(preset);
  p.stagebox[field] = text(value);
  return p;
}

/* Stagebox input count. Channels on ports past the new count lose their port; dead ports past it go. */
export function setInputCount(preset, value) {
  const n = toInt(value, 1, MAX_PORTS);
  const p = clone(preset);
  p.stagebox.inputCount = n;
  p.channels.forEach(c => {
    if (c.port != null && c.port > n) c.port = null;
    if (c.homePort != null && (c.homePort > n || c.homePort === c.port)) delete c.homePort;
  });
  p.faults.deadInputs = p.faults.deadInputs.filter(x => x <= n);
  return p;
}

/* Stagebox output labels, in order ("A, B, C"). Label i replaces old label i: the output and dead flag on
   it follow; outputs on labels that no longer exist are removed. */
export function setOutputPorts(preset, value) {
  const labels = (Array.isArray(value) ? value : String(value ?? '').split(/[,;]+/)).map(text).filter(Boolean);
  if (!labels.length) throw new RigEditError('name at least one output');
  if (labels.length > 64) throw new RigEditError('at most 64 outputs');
  const p = clone(preset);
  const old = p.stagebox.outputPorts;
  const map = new Map(old.map((l, i) => [l, labels[i]]));
  p.outputs = p.outputs.filter(o => map.get(o.port) !== undefined).map(o => ({ ...o, port: map.get(o.port) }));
  if (Array.isArray(p.faults.deadOutputs)) {
    p.faults.deadOutputs = p.faults.deadOutputs.map(l => map.get(l)).filter(Boolean);
    if (!p.faults.deadOutputs.length) delete p.faults.deadOutputs;
  }
  p.stagebox.outputPorts = labels;
  return p;
}

export function toggleDeadInput(preset, port) {
  const p = clone(preset);
  const n = toInt(port, 1, p.stagebox.inputCount);
  const set = new Set(p.faults.deadInputs);
  if (set.has(n)) set.delete(n); else set.add(n);
  p.faults.deadInputs = [...set].sort((a, b) => a - b);
  return p;
}

export function toggleDeadOutput(preset, label) {
  const p = clone(preset);
  if (!p.stagebox.outputPorts.includes(label)) throw new RigEditError(`unknown output "${label}"`);
  const set = new Set(p.faults.deadOutputs || []);
  if (set.has(label)) set.delete(label); else set.add(label);
  const list = p.stagebox.outputPorts.filter(l => set.has(l));
  if (list.length) p.faults.deadOutputs = list; else delete p.faults.deadOutputs;
  return p;
}

// ───────────────────────── Channels ─────────────────────────

export const CHANNEL_TEXT_FIELDS = Object.freeze(['name', 'mic', 'hpf', 'pol', 'gateKey', 'bus']);
export const CHANNEL_OPTIONAL_TEXT_FIELDS = Object.freeze(['shortLabel', 'group']);
export const CHANNEL_FLAG_FIELDS = Object.freeze(['phantom', 'defaultOn', 'openSlot']);

/* Add a channel (after `afterId`, or at the end) on the first free working stagebox port (none → a
   console local input). Returns { preset, id }. */
export function addChannel(preset, { afterId = null, name = null } = {}) {
  const p = clone(preset);
  if (p.channels.length >= MAX_CHANNELS) throw new RigEditError(`at most ${MAX_CHANNELS} channels`);
  const ids = new Set(p.channels.map(c => c.id));
  const keys = new Set(p.channels.map(c => c.key));
  const n = p.channels.length + 1;
  const id = uniqueId(`input-${n}`, ids);
  const key = uniqueKey(`in${n}`, keys);
  const dead = new Set(p.faults.deadInputs);
  const used = usedPorts(p);
  const port = Array.from({ length: p.stagebox.inputCount }, (_, i) => i + 1).find(x => !used.has(x) && !dead.has(x)) ?? null;
  const c = { ch: n, id, key, name: text(name) || `Input ${n}`, mic: 'Mic / DI', port, hpf: '80 Hz', pol: '0°', gateKey: 'OFF', bus: 'Main L/R', defaultOn: true };
  const at = afterId ? p.channels.findIndex(x => x.id === afterId) + 1 : p.channels.length;
  p.channels.splice(at > 0 ? at : p.channels.length, 0, c);
  renumber(p);
  return { preset: p, id };
}

export function removeChannel(preset, id) {
  const p = clone(preset);
  findOr(p.channels, c => c.id === id, `channel "${id}"`);
  if (p.channels.length <= 1) throw new RigEditError('a rig needs at least one channel');
  dropChannelRefs(p, [id]);
  p.channels = p.channels.filter(c => c.id !== id);
  renumber(p);
  return p;
}

/* Move a channel up (-1) or down (+1); channel numbers follow the new order. */
export function moveChannel(preset, id, delta) {
  const p = clone(preset);
  const i = p.channels.findIndex(c => c.id === id);
  if (i === -1) throw new RigEditError(`unknown channel "${id}"`);
  const j = Math.max(0, Math.min(p.channels.length - 1, i + delta));
  if (j === i) return p;
  const [c] = p.channels.splice(i, 1);
  p.channels.splice(j, 0, c);
  renumber(p);
  return p;
}

/* Change one channel field. port: a stagebox input number, or null / '' / 'local' for no stagebox port;
   taking a port another channel uses swaps the two channels' ports. */
export function updateChannel(preset, id, field, value) {
  const p = clone(preset);
  const c = findOr(p.channels, x => x.id === id, `channel "${id}"`);
  if (CHANNEL_TEXT_FIELDS.includes(field)) {
    c[field] = text(value);
  } else if (CHANNEL_OPTIONAL_TEXT_FIELDS.includes(field)) {
    const v = text(value).slice(0, field === 'shortLabel' ? SHORT_LABEL_MAX : 40);
    if (v) c[field] = v; else delete c[field];
  } else if (field === 'port') {
    const port = value === null || value === '' || value === 'local' ? null : toInt(value, 1, p.stagebox.inputCount);
    if (port !== null) {
      const other = p.channels.find(x => x.id !== id && x.port === port);
      if (other) {
        other.port = c.port;
        if (other.homePort != null && other.homePort === other.port) delete other.homePort;
      }
    }
    c.port = port;
    if (c.homePort != null && c.homePort === c.port) delete c.homePort;
  } else if (field === 'tape') {
    const v = text(value).toLowerCase();
    if (!v) delete c.tape;
    else if (TAPE_COLORS.includes(v)) c.tape = v;
    else throw new RigEditError(`tape must be one of ${TAPE_COLORS.join(', ')}`);
  } else if (CHANNEL_FLAG_FIELDS.includes(field)) {
    const on = value === true || value === 'true' || value === 'on';
    if (field === 'phantom') { if (on) c.phantom = true; else delete c.phantom; }
    if (field === 'defaultOn') { c.defaultOn = on; if (on) delete c.openSlot; }
    if (field === 'openSlot') { if (on) { c.openSlot = true; c.defaultOn = false; } else delete c.openSlot; }
  } else {
    throw new RigEditError(`unknown channel field "${field}"`);
  }
  return p;
}

export function toggleChannelSend(preset, id, busId) {
  const p = clone(preset);
  const c = findOr(p.channels, x => x.id === id, `channel "${id}"`);
  findOr(p.buses, b => b.id === busId, `bus "${busId}"`);
  const set = new Set(c.sends || []);
  if (set.has(busId)) set.delete(busId); else set.add(busId);
  const sends = p.buses.map(b => b.id).filter(b => set.has(b));
  if (sends.length) c.sends = sends; else delete c.sends;
  return p;
}

/* Add the channel to a DCA, or take it out (DCA channels stay in rig order). */
export function toggleDcaChannel(preset, dcaId, channelId) {
  const p = clone(preset);
  const d = findOr(p.dcas, x => x.id === dcaId, `DCA "${dcaId}"`);
  findOr(p.channels, c => c.id === channelId, `channel "${channelId}"`);
  const set = new Set(d.channels);
  if (set.has(channelId)) set.delete(channelId); else set.add(channelId);
  d.channels = p.channels.map(c => c.id).filter(x => set.has(x));
  return p;
}

// ───────────────────────── Buses & outputs ─────────────────────────

export function addBus(preset) {
  const p = clone(preset);
  const mix = Math.max(0, ...p.buses.map(b => b.mix)) + 1;
  if (mix > 256) throw new RigEditError('at most 256 buses');
  const id = uniqueId(`bus-${mix}`, p.buses.map(b => b.id));
  p.buses.push({ id, mix, name: `BUS ${mix}`, note: '' });
  return { preset: p, id };
}

export function removeBus(preset, id) {
  const p = clone(preset);
  findOr(p.buses, b => b.id === id, `bus "${id}"`);
  p.buses = p.buses.filter(b => b.id !== id);
  p.outputs.forEach(o => { if (o.bus === id) { o.bus = null; o.consoleOut = 'Unassigned'; } });
  p.faults.faultyBuses = p.faults.faultyBuses.filter(b => b !== id);
  if (p.console.subBus === id) delete p.console.subBus;
  p.channels.forEach(c => { if (c.sends) { c.sends = c.sends.filter(b => b !== id); if (!c.sends.length) delete c.sends; } });
  return p;
}

export function updateBus(preset, id, field, value) {
  const p = clone(preset);
  const b = findOr(p.buses, x => x.id === id, `bus "${id}"`);
  if (field === 'name') b.name = text(value);
  else if (field === 'note') b.note = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  else if (field === 'mix') b.mix = toInt(value, 1, 256);
  else throw new RigEditError(`unknown bus field "${field}"`);
  return p;
}

export function setBusFaulty(preset, id, faulty) {
  const p = clone(preset);
  findOr(p.buses, x => x.id === id, `bus "${id}"`);
  const set = new Set(p.faults.faultyBuses);
  if (faulty) set.add(id); else set.delete(id);
  p.faults.faultyBuses = p.buses.map(b => b.id).filter(b => set.has(b));
  return p;
}

/* Route a bus to a stagebox output label (or null for none). The output already on that label is
   taken over; with no output there, one is created. The bus's previous output becomes unassigned. */
export function setBusOutput(preset, busId, port) {
  const p = clone(preset);
  const b = findOr(p.buses, x => x.id === busId, `bus "${busId}"`);
  const target = port === '' || port == null ? null : port;
  if (target !== null && !p.stagebox.outputPorts.includes(target)) throw new RigEditError(`unknown output "${target}"`);
  p.outputs.forEach(o => { if (o.bus === busId && o.port !== target) { o.bus = null; o.consoleOut = 'Unassigned'; } });
  if (target !== null) {
    const o = p.outputs.find(x => x.port === target);
    if (o) { o.bus = busId; delete o.consoleOut; }
    else {
      const id = uniqueId(busId, p.outputs.map(x => x.id));
      p.outputs.push({ id, port: target, name: b.name, bus: busId, role: `Fed by ${p.console.busPrefix} ${b.mix}` });
      p.outputs.sort((x, y) => p.stagebox.outputPorts.indexOf(x.port) - p.stagebox.outputPorts.indexOf(y.port));
    }
  }
  return p;
}

/* A new output on a free stagebox output label, not fed by a bus. Returns { preset, id }. */
export function addOutput(preset, port) {
  const p = clone(preset);
  if (!p.stagebox.outputPorts.includes(port)) throw new RigEditError(`unknown output "${port}"`);
  if (p.outputs.some(o => o.port === port)) throw new RigEditError(`output ${port} is already in use`);
  const id = uniqueId(`out-${slugify(port, 'x')}`, p.outputs.map(o => o.id));
  p.outputs.push({ id, port, name: `Output ${port}`, bus: null, consoleOut: 'Aux / Event Dependent', role: 'Unassigned' });
  p.outputs.sort((x, y) => p.stagebox.outputPorts.indexOf(x.port) - p.stagebox.outputPorts.indexOf(y.port));
  return { preset: p, id };
}

export function removeOutput(preset, id) {
  const p = clone(preset);
  findOr(p.outputs, o => o.id === id, `output "${id}"`);
  p.outputs = p.outputs.filter(o => o.id !== id);
  return p;
}

export function updateOutput(preset, id, field, value) {
  const p = clone(preset);
  const o = findOr(p.outputs, x => x.id === id, `output "${id}"`);
  if (field === 'name' || field === 'role') o[field] = text(value);
  else if (field === 'consoleOut') { if (o.bus !== null) throw new RigEditError('a bus-fed output takes its source from the bus'); o.consoleOut = text(value); }
  else throw new RigEditError(`unknown output field "${field}"`);
  return p;
}

// ───────────────────────── DCAs ─────────────────────────

export function addDca(preset) {
  const p = clone(preset);
  const id = uniqueId(`dca-${p.dcas.length + 1}`, p.dcas.map(d => d.id));
  p.dcas.push({ id, name: `DCA ${p.dcas.length + 1}`, channels: [] });
  return { preset: p, id };
}
export function removeDca(preset, id) {
  const p = clone(preset);
  findOr(p.dcas, d => d.id === id, `DCA "${id}"`);
  p.dcas = p.dcas.filter(d => d.id !== id);
  return p;
}
export function renameDca(preset, id, name) {
  const p = clone(preset);
  findOr(p.dcas, d => d.id === id, `DCA "${id}"`).name = text(name);
  return p;
}

// ───────────────────────── Crew roles ─────────────────────────

export function addCrewRole(preset, role = 'New Role') {
  const p = clone(preset);
  if (p.crewRoles.length >= 30) throw new RigEditError('at most 30 crew roles');
  const id = uniqueId(slugify(role, 'role'), p.crewRoles.map(r => r.id));
  p.crewRoles.push({ id, role: text(role) || 'New Role', person: 'Assign Crew' });
  return { preset: p, id };
}
export function removeCrewRole(preset, id) {
  const p = clone(preset);
  findOr(p.crewRoles, r => r.id === id, `crew role "${id}"`);
  p.crewRoles = p.crewRoles.filter(r => r.id !== id);
  return p;
}
export function updateCrewRole(preset, id, field, value) {
  const p = clone(preset);
  const r = findOr(p.crewRoles, x => x.id === id, `crew role "${id}"`);
  if (field === 'role') r.role = text(value);
  else if (field === 'person') r.person = text(value);
  else throw new RigEditError(`unknown crew role field "${field}"`);
  return p;
}

// ───────────────────────── Service templates (patchPresets) ─────────────────────────

export const TEMPLATE_MODES = Object.freeze({ defaults: 'Every default-on channel', 'defaults+spare': 'Default-on channels + spare ports', custom: 'Pick channels' });

export function addPatchPreset(preset, label = 'New Service Template') {
  const p = clone(preset);
  const keys = Object.keys(p.patchPresets);
  if (keys.length >= 24) throw new RigEditError('at most 24 service templates');
  const key = uniqueKey('template', keys);
  p.patchPresets[key] = { label: text(label) || 'New Service Template', channels: p.channels.filter(c => c.defaultOn).map(c => c.id) };
  return { preset: p, key };
}
export function removePatchPreset(preset, key) {
  const p = clone(preset);
  if (!Object.prototype.hasOwnProperty.call(p.patchPresets, key)) throw new RigEditError(`unknown service template "${key}"`);
  delete p.patchPresets[key];
  return p;
}
export function updatePatchPresetLabel(preset, key, label) {
  const p = clone(preset);
  if (!Object.prototype.hasOwnProperty.call(p.patchPresets, key)) throw new RigEditError(`unknown service template "${key}"`);
  p.patchPresets[key].label = text(label);
  return p;
}
/* mode: 'defaults' | 'defaults+spare' | 'custom' (custom starts from the channels the template had). */
export function setPatchPresetMode(preset, key, mode) {
  const p = clone(preset);
  const pp = p.patchPresets[key];
  if (!pp) throw new RigEditError(`unknown service template "${key}"`);
  if (mode === 'defaults' || mode === 'defaults+spare') pp.channels = mode;
  else if (mode === 'custom') {
    if (!Array.isArray(pp.channels)) {
      const spare = pp.channels === 'defaults+spare';
      pp.channels = p.channels.filter(c => c.defaultOn || (spare && c.openSlot && c.port != null && !p.faults.deadInputs.includes(c.port))).map(c => c.id);
    }
  } else throw new RigEditError(`unknown template mode "${mode}"`);
  return p;
}
export function togglePatchPresetChannel(preset, key, channelId) {
  let p = setPatchPresetMode(preset, key, 'custom');
  findOr(p.channels, c => c.id === channelId, `channel "${channelId}"`);
  const set = new Set(p.patchPresets[key].channels);
  if (set.has(channelId)) set.delete(channelId); else set.add(channelId);
  p.patchPresets[key].channels = p.channels.map(c => c.id).filter(x => set.has(x));
  return p;
}

export { eqBandsOf };
