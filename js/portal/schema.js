/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/schema.js
   PORTAL STATE SCHEMA & VALIDATION — one schema for three jobs:
   • the saved PortalState document (localStorage "agcm_portal_state"),
   • JSON backup export, and
   • JSON backup restore.
   One set of validators serves two modes:
    • Strict (restore): any error rejects the whole backup; nothing is applied.
    • Lenient (startup, migration): invalid fields/items are dropped, valid data is kept.
   Validators push to ctx.errors (bad data) or ctx.warnings (safely ignored data) and return the
   cleaned value, or undefined when the value cannot be kept.
   No DOM and no storage access here, so scripts/test-state.mjs can run it under Node.
   ========================================================= */
import { CHANNELS, BEFORE_AFTER_DATA } from '../../data/content/eq-guides.js';
import { CHECKLIST_PHASES, RECORDING_CHECKLIST } from '../../data/content/checklists.js';
import { DEFAULT_STRATEGIES, AUDITION_RACK_PRESETS } from '../../data/content/strategies.js';
import { ROLES } from '../../data/content/roles.js';
import { isPatchableChannel } from '../../data/hardware.js';
import { PORTAL_MODULE_IDS } from '../../data/modules.js';

// Backup schema: additive changes keep version 1, so older portals can still restore newer backups
// (they ignore unknown sections with a warning). Bump only for a breaking change.
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_ID = 'agcm-knust-audio-portal';
export const BACKUP_MAX_CHARS = 1000000;
export const LIMITS = Object.freeze({
  eventId: 64, eventName: 120, eventField: 120, eventNotes: 2000, maxEvents: 50,
  crewRole: 80, crewPerson: 80, maxCrew: 30,
  cueTime: 40, cueSeg: 120, cueLead: 120, cueText: 300, maxCues: 100,
  stratTitle: 120, stratBody: 2000, maxStrats: 100,
  gearId: 40, gearName: 120, gearRole: 200, gearNote: 500, maxGear: 200,
  noteText: 20000, noteTime: 40
});
export const CUE_STATUSES = ['Upcoming', 'LIVE NOW', 'Done'];
export const GEAR_STATUSES = ['Healthy', 'Needs Attention', 'Faulty / Bypassed'];
export const STRATEGY_CATS = [...new Set(['VOCALS', 'LOWEND', 'ROUTING', ...DEFAULT_STRATEGIES.map(s => s.cat)])];
export const CHECKLIST_FILTERS = ['ALL', 'TODO', 'CRITICAL'];
export const MATRIX_FILTERS = ['ALL', 'LOW', 'MID', 'HIGH'];
const SAFE_ID_RE = /^[A-Za-z0-9_.-]+$/;
const CHECKLIST_IDS = new Set(CHECKLIST_PHASES.flatMap(p => (p.items || []).map(it => it.id)));
const REC_CHECKLIST_IDS = new Set(RECORDING_CHECKLIST.map(it => it.id));
export const ROLE_IDS = new Set(ROLES.map(r => r.id));

export const newValidationCtx = (lenient = false) => ({ errors: [], warnings: [], lenient });
export const clipText = (v, max) => String(v ?? '').slice(0, max);
export const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

function vStr(v, path, ctx, max, { required = false, def = '' } = {}) {
  if (v === undefined || v === null) {
    if (required) { ctx.errors.push(`${path} is missing`); return undefined; }
    return def;
  }
  if (typeof v !== 'string') { ctx.errors.push(`${path} must be text`); return required ? undefined : def; }
  if (required && !v.trim()) { ctx.errors.push(`${path} must not be empty`); return undefined; }
  if (v.length > max) { ctx.errors.push(`${path} is longer than ${max} characters`); return required ? undefined : def; }
  return v;
}
function vId(v, path, ctx, max) {
  const s = vStr(v, path, ctx, max, { required: true });
  if (s === undefined) return undefined;
  if (!SAFE_ID_RE.test(s)) { ctx.errors.push(`${path} may only use letters, numbers, "-", "_" and "."`); return undefined; }
  return s;
}
function vEnum(v, path, ctx, allowed, def) {
  if (v === undefined || v === null) return def;
  if (!allowed.includes(v)) { ctx.errors.push(`${path} must be one of: ${allowed.join(', ')}`); return def; }
  return v;
}
function vNum(v, path, ctx, min, max) {
  if (typeof v !== 'number' || !Number.isFinite(v)) { ctx.errors.push(`${path} must be a number`); return undefined; }
  if (v < min - 1e-9 || v > max + 1e-9) { ctx.errors.push(`${path} must be between ${min} and ${max}`); return undefined; }
  return v;
}
function vArray(v, path, ctx, max, itemFn) {
  if (!Array.isArray(v)) { ctx.errors.push(`${path} must be a list`); return undefined; }
  if (v.length > max) ctx.errors.push(`${path} has ${v.length} entries (max ${max}); extra entries ignored`);
  const out = [];
  v.slice(0, max).forEach((item, i) => {
    const clean = itemFn(item, `${path}[${i}]`, ctx);
    if (clean !== undefined) out.push(clean);
  });
  return out;
}

function vCrew(c, path, ctx) {
  if (!isPlainObject(c)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const role = vStr(c.role, `${path}.role`, ctx, LIMITS.crewRole, { required: true });
  if (role === undefined) return undefined;
  return { role, person: vStr(c.person, `${path}.person`, ctx, LIMITS.crewPerson) };
}
function vCue(c, path, ctx) {
  if (!isPlainObject(c)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  let seg = vStr(c.seg, `${path}.seg`, ctx, LIMITS.cueSeg, { required: true });
  if (seg === undefined && ctx.lenient) seg = typeof c.seg === 'string' && c.seg.trim() ? clipText(c.seg, LIMITS.cueSeg) : 'Untitled cue';
  if (seg === undefined) return undefined;
  return {
    time: vStr(c.time, `${path}.time`, ctx, LIMITS.cueTime),
    seg,
    lead: vStr(c.lead, `${path}.lead`, ctx, LIMITS.cueLead),
    audio: vStr(c.audio, `${path}.audio`, ctx, LIMITS.cueText),
    media: vStr(c.media, `${path}.media`, ctx, LIMITS.cueText),
    status: vEnum(c.status, `${path}.status`, ctx, CUE_STATUSES, 'Upcoming')
  };
}
function vEvent(e, path, ctx) {
  if (!isPlainObject(e)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const id = vId(e.id, `${path}.id`, ctx, LIMITS.eventId);
  let name = vStr(e.name, `${path}.name`, ctx, LIMITS.eventName, { required: true });
  // Lenient (startup): keep a plan whose title is blank/too long instead of dropping its cues and crew.
  if (name === undefined && ctx.lenient && id !== undefined) name = typeof e.name === 'string' && e.name.trim() ? clipText(e.name, LIMITS.eventName) : 'Untitled plan';
  if (id === undefined || name === undefined) return undefined;
  const crew = e.crew === undefined ? [] : vArray(e.crew, `${path}.crew`, ctx, LIMITS.maxCrew, vCrew);
  const cues = e.cues === undefined ? [] : vArray(e.cues, `${path}.cues`, ctx, LIMITS.maxCues, vCue);
  return {
    id, name,
    type: vStr(e.type, `${path}.type`, ctx, LIMITS.eventField),
    venue: vStr(e.venue, `${path}.venue`, ctx, LIMITS.eventField),
    time: vStr(e.time, `${path}.time`, ctx, LIMITS.eventField),
    notes: vStr(e.notes, `${path}.notes`, ctx, LIMITS.eventNotes),
    crew: crew || [],
    cues: cues || []
  };
}
function vEventsList(v, path, ctx) {
  const list = vArray(v, path, ctx, LIMITS.maxEvents, vEvent);
  if (list === undefined) return undefined;
  const seen = new Set();
  const unique = list.filter(e => {
    if (seen.has(e.id)) { ctx.errors.push(`${path} has a duplicate plan id "${e.id}"`); return false; }
    seen.add(e.id);
    return true;
  });
  if (!unique.length) { ctx.errors.push(`${path} must contain at least one valid service plan`); return undefined; }
  return unique;
}
function vBoolMap(v, path, ctx, validIds) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([k, val]) => {
    if (!validIds.has(k)) { ctx.warnings.push(`${path}: ignored unknown checklist item "${k}"`); return; }
    if (typeof val !== 'boolean') { ctx.errors.push(`${path}.${k} must be true or false`); return; }
    out[k] = val;
  });
  return out;
}
function vStrategy(s, path, ctx) {
  if (!isPlainObject(s)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const id = vId(s.id, `${path}.id`, ctx, LIMITS.eventId);
  const title = vStr(s.title, `${path}.title`, ctx, LIMITS.stratTitle, { required: true });
  const body = vStr(s.body, `${path}.body`, ctx, LIMITS.stratBody, { required: true });
  const cat = STRATEGY_CATS.includes(s.cat) ? s.cat : undefined;
  if (cat === undefined) ctx.errors.push(`${path}.cat must be one of: ${STRATEGY_CATS.join(', ')}`);
  if ([id, title, body, cat].includes(undefined)) return undefined;
  return { id, cat, title, body };
}
function vGear(g, path, ctx) {
  if (!isPlainObject(g)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const id = vStr(g.id, `${path}.id`, ctx, LIMITS.gearId, { required: true });
  const name = vStr(g.name, `${path}.name`, ctx, LIMITS.gearName, { required: true });
  if (id === undefined || name === undefined) return undefined;
  return {
    id, name,
    role: vStr(g.role, `${path}.role`, ctx, LIMITS.gearRole),
    note: vStr(g.note, `${path}.note`, ctx, LIMITS.gearNote),
    status: vEnum(g.status, `${path}.status`, ctx, GEAR_STATUSES, 'Healthy')
  };
}
function vChannelSelection(v, path, ctx) {
  if (!Array.isArray(v)) { ctx.errors.push(`${path} must be a list`); return undefined; }
  const out = [];
  v.slice(0, 64).forEach((ch, i) => {
    if (!Number.isInteger(ch) || ch < 1 || ch > 32) { ctx.errors.push(`${path}[${i}] must be a channel number from 1 to 32`); return; }
    if (!isPatchableChannel(ch)) { ctx.warnings.push(`${path}: dropped Ch ${ch} (open slot — its AudioLink port is broken)`); return; }
    if (!out.includes(ch)) out.push(ch);
  });
  return out.sort((a, b) => a - b);
}
function vNumList(v, path, ctx, min, max) {
  if (!Array.isArray(v) || v.length !== 4) { ctx.errors.push(`${path} must be a list of 4 numbers`); return undefined; }
  const out = v.map((n, i) => vNum(n, `${path}[${i}]`, ctx, min, max));
  return out.includes(undefined) ? undefined : out;
}
function vEqOverrides(v, path, ctx) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([chId, ov]) => {
    const p = `${path}.${chId}`;
    if (!CHANNELS[chId]) { ctx.warnings.push(`${path}: ignored unknown channel "${chId}"`); return; }
    if (!isPlainObject(ov)) { ctx.errors.push(`${p} must be an object`); return; }
    const hpf = vNum(ov.hpf, `${p}.hpf`, ctx, 20, 400);
    const gains = vNumList(ov.gains, `${p}.gains`, ctx, -15, 15);
    const freqs = vNumList(ov.freqs, `${p}.freqs`, ctx, 20, 20000);
    const qs = vNumList(ov.qs, `${p}.qs`, ctx, 0.3, 10);
    if ([hpf, gains, freqs, qs].includes(undefined)) return;
    out[chId] = { hpf, gains, freqs, qs };
  });
  return out;
}
function vNumberFields(v, path, ctx, ranges) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(ranges).forEach(([k, [min, max]]) => {
    if (v[k] === undefined || v[k] === null) return; // NaN inputs serialize as null
    const n = vNum(v[k], `${path}.${k}`, ctx, min, max);
    if (n !== undefined) out[k] = n;
  });
  return out;
}
const vMasteringState = (v, path, ctx) => vNumberFields(v, path, ctx, { drive: [-6, 12], comp: [1, 6], width: [80, 150], ceil: [-3, -0.1] });
const vCalcState = (v, path, ctx) => vNumberFields(v, path, ctx, { dist: [0, 10000], temp: [-50, 70], xover: [1, 40000], bpm: [40, 220] });
// Recording storage calculator (new optional section). Sample rate and bit depth are the <select> options.
function vRecCalcState(v, path, ctx) {
  const out = vNumberFields(v, path, ctx, { tracks: [1, 32], mins: [1, 600], sr: [44100, 48000], bits: [16, 24] });
  if (out === undefined) return undefined;
  if (out.tracks !== undefined && !Number.isInteger(out.tracks)) { ctx.errors.push(`${path}.tracks must be a whole number`); delete out.tracks; }
  if (out.sr !== undefined && ![44100, 48000].includes(out.sr)) { ctx.errors.push(`${path}.sr must be 44100 or 48000`); delete out.sr; }
  if (out.bits !== undefined && ![16, 24].includes(out.bits)) { ctx.errors.push(`${path}.bits must be 16 or 24`); delete out.bits; }
  return out;
}
function vHandoverNotes(v, path, ctx) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([roleId, obj]) => {
    const p = `${path}.${roleId}`;
    if (!ROLE_IDS.has(roleId)) { ctx.warnings.push(`${path}: ignored unknown role "${roleId}"`); return; }
    if (!isPlainObject(obj)) { ctx.errors.push(`${p} must be an object`); return; }
    const text = vStr(obj.text, `${p}.text`, ctx, LIMITS.noteText, { required: true });
    if (text === undefined) return;
    out[roleId] = { text, savedAt: vStr(obj.savedAt, `${p}.savedAt`, ctx, LIMITS.noteTime) };
  });
  return out;
}
/* Device UI preferences (new optional section). A bad preference never rejects a backup: invalid
   values are only warnings and are dropped, in both modes. */
const PREF_RULES = {
  view: v => PORTAL_MODULE_IDS.includes(v),
  activeChannel: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(CHANNELS, v),
  eqGhost: v => typeof v === 'boolean',
  checklistFilter: v => CHECKLIST_FILTERS.includes(v),
  matrixFilter: v => MATRIX_FILTERS.includes(v),
  beforeAfterKey: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(BEFORE_AFTER_DATA, v),
  auditionPreset: v => typeof v === 'string' && Object.prototype.hasOwnProperty.call(AUDITION_RACK_PRESETS, v)
};
export const PREF_KEYS = Object.keys(PREF_RULES);
function vPrefs(v, path, ctx) {
  if (!isPlainObject(v)) { ctx.warnings.push(`${path} must be an object; ignored`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([k, val]) => {
    if (!PREF_RULES[k]) { ctx.warnings.push(`${path}: ignored unknown preference "${String(k).slice(0, 40)}"`); return; }
    if (!PREF_RULES[k](val)) { ctx.warnings.push(`${path}.${k}: ignored invalid value`); return; }
    out[k] = val;
  });
  return out;
}

// Sections → validators: the import/export contract (and the contract for a future backend).
export const BACKUP_SECTIONS = Object.freeze({
  eventsList: vEventsList,
  checkedItems: (v, p, c) => vBoolMap(v, p, c, CHECKLIST_IDS),
  recCheckedItems: (v, p, c) => vBoolMap(v, p, c, REC_CHECKLIST_IDS),
  customStrategies: (v, p, c) => vArray(v, p, c, LIMITS.maxStrats, vStrategy),
  gearInventory: (v, p, c) => vArray(v, p, c, LIMITS.maxGear, vGear),
  selectedServiceChannels: vChannelSelection,
  channelEqOverrides: vEqOverrides,
  masteringState: vMasteringState,
  calcState: vCalcState,
  handoverNotes: vHandoverNotes,
  recCalcState: vRecCalcState,
  prefs: vPrefs
});
export const SECTION_KEYS = Object.freeze(Object.keys(BACKUP_SECTIONS));
// Top-level keys that are not sections. activeEventId is checked against the plans.
export const META_KEYS = Object.freeze(['activeEventId', 'schemaVersion', 'app', 'exportedAt', 'stateVersion', 'appVersion', 'savedAt']);

/* Strict validation of a pasted backup. Returns { ok, value, errors, warnings, legacy }.
   currentEvents: the plans in use now, for checking activeEventId when the backup has no plans. */
export function validateBackup(text, currentEvents = []) {
  const ctx = newValidationCtx();
  const fail = msg => ({ ok: false, value: null, errors: [msg], warnings: [], legacy: false });
  if (typeof text !== 'string' || !text.trim()) return fail('Paste a backup first.');
  if (text.length > BACKUP_MAX_CHARS) return fail(`Backup is too large (${text.length.toLocaleString()} characters; max ${BACKUP_MAX_CHARS.toLocaleString()}).`);
  let data;
  try { data = JSON.parse(text); } catch (e) { return fail('This is not valid JSON. Paste the whole backup exactly as exported.'); }
  if (!isPlainObject(data)) return fail('The backup must be a JSON object ({ ... }).');

  let legacy = false;
  if (data.schemaVersion === undefined) {
    legacy = true;
    ctx.warnings.push('Legacy backup (no schemaVersion) — imported as version 0. Re-export to upgrade it.');
  } else if (!Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    ctx.errors.push('schemaVersion must be a whole number of 1 or more.');
  } else if (data.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return fail(`This backup was made by a newer portal (schema v${data.schemaVersion}; this portal reads up to v${BACKUP_SCHEMA_VERSION}). Update the portal first.`);
  }
  if (data.app !== undefined && data.app !== BACKUP_APP_ID) ctx.warnings.push(`Backup "app" is "${String(data.app).slice(0, 40)}", not ${BACKUP_APP_ID}.`);

  const known = new Set([...SECTION_KEYS, ...META_KEYS]);
  Object.keys(data).forEach(k => { if (!known.has(k)) ctx.warnings.push(`Ignored unknown section "${k.slice(0, 40)}".`); });

  const value = {};
  SECTION_KEYS.forEach(key => {
    if (data[key] === undefined || data[key] === null) return; // null = "nothing saved" in older exports
    const clean = BACKUP_SECTIONS[key](data[key], key, ctx);
    if (clean !== undefined) value[key] = clean;
  });
  if (!SECTION_KEYS.some(k => k !== 'prefs' && data[k] !== undefined && data[k] !== null)) ctx.errors.push('No portal data found in this backup.');

  if (data.activeEventId !== undefined) {
    const events = value.eventsList || currentEvents;
    if (typeof data.activeEventId === 'string' && events.some(e => e.id === data.activeEventId)) value.activeEventId = data.activeEventId;
    else ctx.warnings.push('activeEventId did not match a plan — the first plan will be selected.');
  }
  return { ok: ctx.errors.length === 0, value, errors: ctx.errors, warnings: ctx.warnings, legacy };
}

/* Lenient clean-up of a whole stored document (or of a document assembled from legacy keys).
   Keeps every valid section/field, drops the rest. Only sections that are present are returned, so a
   device that never edited (say) the gear log keeps receiving updated defaults.
   Returns { doc, issues, changed }. */
export function sanitizeDocument(raw, { defaultEvents = [] } = {}) {
  const ctx = newValidationCtx(true);
  const doc = {};
  if (!isPlainObject(raw)) return { doc, issues: ['document is not an object'], changed: true };
  SECTION_KEYS.forEach(key => {
    if (raw[key] === undefined || raw[key] === null) return;
    const clean = BACKUP_SECTIONS[key](raw[key], key, ctx);
    if (clean !== undefined) doc[key] = clean;
  });
  if (raw.activeEventId !== undefined && raw.activeEventId !== null) {
    const events = doc.eventsList || defaultEvents;
    if (typeof raw.activeEventId === 'string' && events.some(e => e.id === raw.activeEventId)) doc.activeEventId = raw.activeEventId;
    else ctx.warnings.push('activeEventId did not match a plan; dropped');
  }
  const issues = ctx.errors.concat(ctx.warnings);
  const sameAsRaw = SECTION_KEYS.concat('activeEventId').every(k => JSON.stringify(doc[k] ?? null) === JSON.stringify(raw[k] ?? null));
  return { doc, issues, changed: issues.length > 0 || !sameAsRaw };
}
