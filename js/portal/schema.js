/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/schema.js
   PORTAL STATE SCHEMA & VALIDATION (schemaVersion 2) — one schema for three jobs:
   • the saved PortalState document (localStorage "agcm_portal_state"),
   • JSON backup export, and
   • JSON backup restore.
   One set of validators serves two modes:
    • Strict (restore): any error rejects the whole backup; nothing is applied.
    • Lenient (startup, migration): invalid fields/items are dropped, valid data is kept.
   Validators push to ctx.errors (bad data) or ctx.warnings (safely ignored data) and return the
   cleaned value, or undefined when the value cannot be kept.

   v2 document (v1 → v2 is js/portal/migrate.js):
     rigs      { activeRigId, presets: { [id]: agcm-rig preset } }   built-ins are never stored here
     rigState  { [rigId]: { selectedChannels?: channel id[], eqOverrides?: { [channel id]: { hpf, gains, freqs, qs } } } }  (gains/freqs/qs: one per rig.console.eqBands)
     eventsList [{ id, name, rigId, type, venue, time, notes,
                   crew: [{ roleId, role, person }], cues: [{ id, time, seg, lead, audio, media, status }] }]
     planChecks { [plan id]: { [checklist item id]: boolean } }   soundcheck ticks, one set per plan
     … plus the unchanged v1 sections (recording checklist, strategies, gear, mastering, calculators, notes, prefs).
   Import-only: checkedItems, the one flat set of soundcheck ticks saved before v1.17. It is never stored again:
   the ticks move to the open plan at the end of validateSections().
   Channel references are stable channel ids (js/rig) validated against THAT rig's channel list, never a
   fixed 1–32 range. Missing cue ids, crew roleIds and plan rigIds are filled in deterministically (they
   are derivable, not bad data); malformed or duplicate ones are errors (strict) or replaced (lenient).
   No DOM and no storage access here, so scripts/test-state.mjs can run it under Node.
   ========================================================= */
import { BEFORE_AFTER_DATA, CHANNELS } from '../../data/content/eq-guides.js';
import { CHECKLIST_PHASES, RECORDING_CHECKLIST } from '../../data/content/checklists.js';
import { DEFAULT_STRATEGIES, AUDITION_RACK_PRESETS } from '../../data/content/strategies.js';
import { ROLES } from '../../data/content/roles.js';
import { PORTAL_MODULE_IDS, resolvePortalRoute } from '../../data/modules.js';
import {
  DEFAULT_RIG_ID, MAX_SAVED_RIGS, emptyRigs, isBuiltInRigId, getRigPreset, deriveRigCached, derivedRigFor, savedPresetProblems
} from '../rig/presets.js';

// Backup / document schema. v2 (rig-aware) is a breaking change from v1: v1 and legacy v0 backups are
// upgraded on restore (js/portal/migrate.js); a portal that reads only v1 refuses v2 backups.
export const BACKUP_SCHEMA_VERSION = 2;
export const BACKUP_APP_ID = 'agcm-knust-audio-portal';
export const BACKUP_MAX_CHARS = 1000000;
export const LIMITS = Object.freeze({
  eventId: 64, eventName: 120, eventField: 120, eventNotes: 2000, maxEvents: 50,
  crewRole: 80, crewPerson: 80, maxCrew: 30, roleId: 40,
  cueId: 40, cueTime: 40, cueSeg: 120, cueLead: 120, cueText: 300, maxCues: 100,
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
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const CHECKLIST_IDS = new Set(CHECKLIST_PHASES.flatMap(p => (p.items || []).map(it => it.id)));
const REC_CHECKLIST_IDS = new Set(RECORDING_CHECKLIST.map(it => it.id));
export const ROLE_IDS = new Set(ROLES.map(r => r.id));

/* "Stage / Mic Runner" → "stage-mic-runner" (a crew roleId when none is given). */
export const slugify = (text, max = LIMITS.roleId) => String(text ?? '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '');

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

/* Rig context: the rigs section validated earlier in the same pass (or the caller's current rigs). */
const rigsOf = ctx => ctx.rigs || emptyRigs();
const activeRigOf = ctx => derivedRigFor(rigsOf(ctx), rigsOf(ctx).activeRigId);
const rigExists = (ctx, id) => getRigPreset(rigsOf(ctx), id) !== null;

/* First free id: base, base-2, base-3 … (within `taken`, which is updated). */
function claimId(base, taken, max) {
  let id = base.slice(0, max);
  for (let n = 2; taken.has(id); n++) id = `${base.slice(0, max - String(n).length - 1)}-${n}`;
  taken.add(id);
  return id;
}

/* Keep valid, unique ids; fill missing ones; malformed/duplicate ids are errors (strict) or replaced
   (lenient). makeBase(item, i) gives the base for a generated id. Mutates items[*][field]. */
function assignIds(items, path, ctx, { field, re, max, what, makeBase }) {
  const taken = new Set();
  const pending = [];
  items.forEach((item, i) => {
    const raw = item.src[field];
    if (raw === undefined || raw === null || raw === '') { pending.push(i); return; }
    const p = `${path}[${item.index}].${field}`;
    if (typeof raw !== 'string' || raw.length > max || !re.test(raw)) {
      ctx.errors.push(`${p} is not a valid ${what}`);
      if (ctx.lenient) pending.push(i); else item.bad = true;
      return;
    }
    if (taken.has(raw)) {
      ctx.errors.push(`${p} duplicates ${what} "${raw}"`);
      if (ctx.lenient) pending.push(i); else item.bad = true;
      return;
    }
    taken.add(raw);
    item.out[field] = raw;
  });
  pending.forEach(i => { items[i].out[field] = claimId(makeBase(items[i], i), taken, max); });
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
/* List of items that each get a stable id: validates every item, then assigns ids. */
function vIdentifiedList(v, path, ctx, max, itemFn, idOpts, shape) {
  if (!Array.isArray(v)) { ctx.errors.push(`${path} must be a list`); return undefined; }
  if (v.length > max) ctx.errors.push(`${path} has ${v.length} entries (max ${max}); extra entries ignored`);
  const items = [];
  v.slice(0, max).forEach((src, index) => {
    const out = itemFn(src, `${path}[${index}]`, ctx);
    if (out !== undefined) items.push({ src, index, out });
  });
  assignIds(items, path, ctx, idOpts);
  return items.filter(it => !it.bad).map(it => shape(it.out));
}
function vEvent(e, path, ctx) {
  if (!isPlainObject(e)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const id = vId(e.id, `${path}.id`, ctx, LIMITS.eventId);
  let name = vStr(e.name, `${path}.name`, ctx, LIMITS.eventName, { required: true });
  // Lenient (startup): keep a plan whose title is blank/too long instead of dropping its cues and crew.
  if (name === undefined && ctx.lenient && id !== undefined) name = typeof e.name === 'string' && e.name.trim() ? clipText(e.name, LIMITS.eventName) : 'Untitled plan';
  if (id === undefined || name === undefined) return undefined;

  // rigId: the rig this plan was built for. Missing → the active rig; unknown → error / default rig.
  let rigId = rigsOf(ctx).activeRigId;
  if (e.rigId !== undefined && e.rigId !== null) {
    if (typeof e.rigId === 'string' && rigExists(ctx, e.rigId)) rigId = e.rigId;
    else {
      ctx.errors.push(`${path}.rigId "${String(e.rigId).slice(0, 64)}" is not a known rig`);
      if (!ctx.lenient) return undefined;
      rigId = DEFAULT_RIG_ID;
    }
  }
  const rigRoles = derivedRigFor(rigsOf(ctx), rigId).crewRoles;
  const crew = e.crew === undefined ? [] : vIdentifiedList(e.crew, `${path}.crew`, ctx, LIMITS.maxCrew, vCrew, {
    field: 'roleId', re: SLUG_RE, max: LIMITS.roleId, what: 'role id',
    // A missing roleId comes from the rig's crew role with the same label, else from the label itself.
    makeBase: it => (rigRoles.find(r => r.role === it.out.role) || {}).id || slugify(it.out.role) || 'role'
  }, c => ({ roleId: c.roleId, role: c.role, person: c.person }));
  const cues = e.cues === undefined ? [] : vIdentifiedList(e.cues, `${path}.cues`, ctx, LIMITS.maxCues, vCue, {
    field: 'id', re: SAFE_ID_RE, max: LIMITS.cueId, what: 'cue id',
    makeBase: it => `cue-${it.index + 1}`
  }, c => ({ id: c.id, time: c.time, seg: c.seg, lead: c.lead, audio: c.audio, media: c.media, status: c.status }));
  if (crew === undefined || cues === undefined) { if (!ctx.lenient) return undefined; }
  return {
    id, name, rigId,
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
/* planChecks { [plan id]: ticks }. Ticks of plans that are gone are pruned in settlePlanChecks(). */
function vPlanChecks(v, path, ctx) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([planId, ticks]) => {
    const clean = vBoolMap(ticks, `${path}.${String(planId).slice(0, LIMITS.eventId)}`, ctx, CHECKLIST_IDS);
    if (clean !== undefined) out[planId] = clean;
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
/* rigs { activeRigId, presets }. Saved presets must be valid agcm-rig presets with builtIn: false, stored
   under their own id; built-in presets are never stored (a stored copy is ignored). */
function vRigs(v, path, ctx) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const presets = {};
  if (v.presets !== undefined && v.presets !== null) {
    if (!isPlainObject(v.presets)) ctx.errors.push(`${path}.presets must be an object`);
    else {
      const entries = Object.entries(v.presets);
      if (entries.length > MAX_SAVED_RIGS) ctx.errors.push(`${path}.presets has ${entries.length} rigs (max ${MAX_SAVED_RIGS}); extra rigs ignored`);
      entries.slice(0, MAX_SAVED_RIGS).forEach(([key, preset]) => {
        const p = `${path}.presets.${String(key).slice(0, 64)}`;
        if (isBuiltInRigId(key)) { ctx.warnings.push(`${p}: built-in rigs are not stored; ignored the saved copy`); return; }
        if (!isPlainObject(preset)) { ctx.errors.push(`${p} must be an object`); return; }
        if (preset.builtIn !== false) { ctx.errors.push(`${p}.builtIn must be false (built-in rigs cannot be stored or overwritten)`); return; }
        if (preset.id !== key) { ctx.errors.push(`${p}.id must equal its key "${String(key).slice(0, 64)}"`); return; }
        const problems = savedPresetProblems(preset);
        if (problems.length) { problems.slice(0, 10).forEach(e => ctx.errors.push(`${p}: ${e}`)); if (problems.length > 10) ctx.errors.push(`${p}: …and ${problems.length - 10} more`); return; }
        presets[key] = JSON.parse(JSON.stringify(preset));
      });
    }
  }
  const out = { activeRigId: DEFAULT_RIG_ID, presets };
  if (v.activeRigId !== undefined && v.activeRigId !== null) {
    if (typeof v.activeRigId === 'string' && getRigPreset(out, v.activeRigId)) out.activeRigId = v.activeRigId;
    else ctx[ctx.lenient ? 'warnings' : 'errors'].push(`${path}.activeRigId "${String(v.activeRigId).slice(0, 64)}" is not a known rig${ctx.lenient ? `; using ${DEFAULT_RIG_ID}` : ''}`);
  }
  return out;
}
function vNumList(v, path, ctx, min, max, count = 4) {
  if (!Array.isArray(v) || v.length !== count) { ctx.errors.push(`${path} must be a list of ${count} numbers`); return undefined; }
  const out = v.map((n, i) => vNum(n, `${path}[${i}]`, ctx, min, max));
  return out.includes(undefined) ? undefined : out;
}
/* Patch-builder selection for one rig: channel ids of THAT rig, sorted by channel number. */
function vSelectedChannels(v, path, ctx, rig) {
  if (!Array.isArray(v)) { ctx.errors.push(`${path} must be a list`); return undefined; }
  const max = rig.channels.length;
  if (v.length > max) ctx.errors.push(`${path} has ${v.length} entries (the rig has ${max} channels); extra entries ignored`);
  const out = [];
  v.slice(0, max).forEach((id, i) => {
    const c = typeof id === 'string' ? rig.channels.find(x => x.id === id) : null;
    if (!c) { ctx.errors.push(`${path}[${i}] must be a channel id of rig "${rig.id}" (got ${JSON.stringify(id)?.slice(0, 40)})`); return; }
    if (!c.patchable) { ctx.warnings.push(`${path}: dropped Ch ${c.ch} "${c.id}" (open slot with no healthy stagebox port)`); return; }
    if (!out.includes(c)) out.push(c);
  });
  return out.sort((a, b) => a.ch - b.ch).map(c => c.id);
}
/* Channel-strip EQ edits for one rig, keyed by that rig's channel ids. */
function vEqOverrides(v, path, ctx, rig) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([chId, ov]) => {
    const p = `${path}.${chId}`;
    if (!rig.channels.some(c => c.id === chId)) { ctx.warnings.push(`${path}: ignored unknown channel "${String(chId).slice(0, 40)}"`); return; }
    if (!isPlainObject(ov)) { ctx.errors.push(`${p} must be an object`); return; }
    // One value per EQ band of THAT rig's console (rig.console.eqBands; 4 on the built-in rig).
    const bands = rig.console.eqBands || 4;
    const hpf = vNum(ov.hpf, `${p}.hpf`, ctx, 20, 400);
    const gains = vNumList(ov.gains, `${p}.gains`, ctx, -15, 15, bands);
    const freqs = vNumList(ov.freqs, `${p}.freqs`, ctx, 20, 20000, bands);
    const qs = vNumList(ov.qs, `${p}.qs`, ctx, 0.3, 10, bands);
    if ([hpf, gains, freqs, qs].includes(undefined)) return;
    out[chId] = { hpf, gains, freqs, qs };
  });
  return out;
}
/* rigState { [rigId]: { selectedChannels?, eqOverrides? } } — each rig validated against its own channels,
   so two rigs never share (or clobber) a selection. State for an unknown rig is dropped with a warning. */
function vRigState(v, path, ctx) {
  if (!isPlainObject(v)) { ctx.errors.push(`${path} must be an object`); return undefined; }
  const out = {};
  Object.entries(v).forEach(([rigId, st]) => {
    const p = `${path}.${String(rigId).slice(0, 64)}`;
    const preset = getRigPreset(rigsOf(ctx), rigId);
    if (!preset) { ctx.warnings.push(`${path}: ignored state for unknown rig "${String(rigId).slice(0, 64)}"`); return; }
    const rig = deriveRigCached(preset);
    if (!rig) { ctx.warnings.push(`${p}: rig does not derive; state ignored`); return; }
    if (!isPlainObject(st)) { ctx.errors.push(`${p} must be an object`); return; }
    const clean = {};
    Object.keys(st).forEach(k => { if (!['selectedChannels', 'eqOverrides'].includes(k)) ctx.warnings.push(`${p}: ignored unknown field "${String(k).slice(0, 40)}"`); });
    if (st.selectedChannels !== undefined && st.selectedChannels !== null) {
      const sel = vSelectedChannels(st.selectedChannels, `${p}.selectedChannels`, ctx, rig);
      if (sel !== undefined) clean.selectedChannels = sel;
    }
    if (st.eqOverrides !== undefined && st.eqOverrides !== null) {
      const eq = vEqOverrides(st.eqOverrides, `${p}.eqOverrides`, ctx, rig);
      if (eq !== undefined) clean.eqOverrides = eq;
    }
    if (Object.keys(clean).length) out[rigId] = clean;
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
// Recording storage calculator. Sample rate and bit depth are the <select> options; the track count is
// bounded by the ACTIVE rig's console channel count (not a fixed 32).
function vRecCalcState(v, path, ctx) {
  const maxTracks = activeRigOf(ctx).console.channelCount;
  const out = vNumberFields(v, path, ctx, { tracks: [1, maxTracks], mins: [1, 600], sr: [44100, 48000], bits: [16, 24] });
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
    // A module id of an earlier layout (e.g. "mastering", "matrix") is kept as the module that holds it now.
    if (k === 'view' && typeof val === 'string' && !PREF_RULES.view(val)) val = (resolvePortalRoute(val) || {}).view ?? val;
    if (!PREF_RULES[k](val)) { ctx.warnings.push(`${path}.${k}: ignored invalid value`); return; }
    out[k] = val;
  });
  return out;
}

// Sections → validators: the import/export contract (and the contract for a future backend).
// Order matters: `rigs` is validated first, so rigState, plan rigIds and rig-bounded fields can check
// against the rigs this same document defines.
export const BACKUP_SECTIONS = Object.freeze({
  rigs: vRigs,
  rigState: vRigState,
  eventsList: vEventsList,
  planChecks: vPlanChecks,
  recCheckedItems: (v, p, c) => vBoolMap(v, p, c, REC_CHECKLIST_IDS),
  customStrategies: (v, p, c) => vArray(v, p, c, LIMITS.maxStrats, vStrategy),
  gearInventory: (v, p, c) => vArray(v, p, c, LIMITS.maxGear, vGear),
  masteringState: vMasteringState,
  calcState: vCalcState,
  handoverNotes: vHandoverNotes,
  recCalcState: vRecCalcState,
  prefs: vPrefs
});
export const SECTION_KEYS = Object.freeze(Object.keys(BACKUP_SECTIONS));
// v1 sections replaced by rigState (js/portal/migrate.js upgrades them).
export const V1_ONLY_SECTION_KEYS = Object.freeze(['selectedServiceChannels', 'channelEqOverrides']);
// Read from older documents and backups, never stored or exported: the flat soundcheck ticks (→ planChecks).
export const IMPORT_ONLY_KEYS = Object.freeze(['checkedItems']);
// Top-level keys that are not sections. activeEventId is checked against the plans.
export const META_KEYS = Object.freeze(['activeEventId', 'schemaVersion', 'app', 'exportedAt', 'stateVersion', 'appVersion', 'savedAt']);

const present = (data, key) => data[key] !== undefined && data[key] !== null;

/* Soundcheck ticks belong to a plan. The flat checkedItems of an older document or backup move to its open
   plan (activeEventId, else the first plan); planChecks wins when both are there. Then ticks of plans that do
   not exist are dropped. Every way in passes here: startup, v0/v1 upgrades, pre-v1.9 keys, backups. */
function settlePlanChecks(data, value, ctx, plans, openPlanId) {
  if (present(data, 'checkedItems')) {
    if (value.planChecks !== undefined) ctx.warnings.push('checkedItems: ignored, planChecks holds the soundcheck ticks');
    else {
      const ticks = vBoolMap(data.checkedItems, 'checkedItems', ctx, CHECKLIST_IDS);
      const target = plans.find(e => e.id === openPlanId) || plans[0];
      if (ticks !== undefined && target) value.planChecks = { [target.id]: ticks };
      else if (ticks !== undefined && Object.keys(ticks).length) ctx.warnings.push('checkedItems: ignored, there is no plan to keep the soundcheck ticks for');
    }
  }
  if (value.planChecks === undefined || !plans.length) return;
  Object.keys(value.planChecks).filter(id => !plans.some(e => e.id === id)).forEach(id => {
    ctx.warnings.push(`planChecks: dropped the soundcheck ticks of unknown plan "${id.slice(0, LIMITS.eventId)}"`);
    delete value.planChecks[id];
  });
}

/* Validate every present section of a v2 document into ctx. Returns the clean sections. */
function validateSections(data, ctx, { currentRigs, fallbackEvents = [], fallbackActiveId } = {}) {
  const value = {};
  ctx.rigs = currentRigs || emptyRigs();
  SECTION_KEYS.forEach(key => {
    if (!present(data, key)) return; // null = "nothing saved" in older exports
    const clean = BACKUP_SECTIONS[key](data[key], key, ctx);
    // An empty rigState (nothing readable) is not stored: the portal then uses each rig's defaults.
    if (clean !== undefined && !(key === 'rigState' && !Object.keys(clean).length)) value[key] = clean;
    if (key === 'rigs' && clean !== undefined) ctx.rigs = clean;
  });
  if (data.activeEventId !== undefined && data.activeEventId !== null) {
    const events = value.eventsList || fallbackEvents;
    if (typeof data.activeEventId === 'string' && events.some(e => e.id === data.activeEventId)) value.activeEventId = data.activeEventId;
    else ctx.warnings.push(ctx.lenient ? 'activeEventId did not match a plan; dropped' : 'activeEventId did not match a plan — the first plan will be selected.');
  }
  // Without plans of its own, a backup's ticks belong to the plan open now.
  settlePlanChecks(data, value, ctx, value.eventsList || fallbackEvents, value.activeEventId ?? (value.eventsList ? undefined : fallbackActiveId));
  return value;
}

/* Strict validation of a parsed v2 backup object (js/portal/migrate.js validateBackup() parses the
   text and upgrades v0/v1 first). Returns { ok, value, errors, warnings }.
   opts.currentEvents / opts.currentActiveId / opts.currentRigs: what is in use now, for references when the
   backup lacks them.
   opts.notes: { errors, warnings } produced while upgrading an older backup. */
export function validateBackupDocument(data, { currentEvents = [], currentActiveId, currentRigs, notes } = {}) {
  const ctx = newValidationCtx();
  if (notes) { ctx.errors.push(...notes.errors); ctx.warnings.push(...notes.warnings); }
  if (!isPlainObject(data)) return { ok: false, value: null, errors: ['The backup must be a JSON object ({ ... }).'], warnings: [] };
  if (data.app !== undefined && data.app !== BACKUP_APP_ID) ctx.warnings.push(`Backup "app" is "${String(data.app).slice(0, 40)}", not ${BACKUP_APP_ID}.`);
  const known = new Set([...SECTION_KEYS, ...IMPORT_ONLY_KEYS, ...META_KEYS]);
  Object.keys(data).forEach(k => { if (!known.has(k)) ctx.warnings.push(`Ignored unknown section "${k.slice(0, 40)}".`); });
  const value = validateSections(data, ctx, { currentRigs, fallbackEvents: currentEvents, fallbackActiveId: currentActiveId });
  if (![...SECTION_KEYS, ...IMPORT_ONLY_KEYS].some(k => k !== 'prefs' && present(data, k))) ctx.errors.push('No portal data found in this backup.');
  return { ok: ctx.errors.length === 0, value, errors: ctx.errors, warnings: ctx.warnings };
}

/* Lenient clean-up of a whole stored v2 document. Keeps every valid section/field, drops the rest. Only
   sections that are present are returned, so a device that never edited (say) the gear log keeps
   receiving updated defaults. Returns { doc, issues, changed }. */
export function sanitizeDocument(raw, { defaultEvents = [] } = {}) {
  const ctx = newValidationCtx(true);
  if (!isPlainObject(raw)) return { doc: {}, issues: ['document is not an object'], changed: true };
  const doc = validateSections(raw, ctx, { fallbackEvents: defaultEvents });
  const issues = ctx.errors.concat(ctx.warnings);
  const sameAsRaw = !IMPORT_ONLY_KEYS.some(k => k in raw) && SECTION_KEYS.concat('activeEventId').every(k => JSON.stringify(doc[k] ?? null) === JSON.stringify(raw[k] ?? null));
  return { doc, issues, changed: issues.length > 0 || !sameAsRaw };
}

/* Lenient clean-up of ONE section against the given rigs (PortalState uses it to normalize what the portal
   hands it — e.g. fill cue ids and rigIds — before writing). Returns { value, issues }. */
export function sanitizeSection(key, value, { rigs } = {}) {
  if (!BACKUP_SECTIONS[key]) throw new Error('Unknown section: ' + key);
  const ctx = newValidationCtx(true);
  ctx.rigs = rigs || emptyRigs();
  const clean = value === undefined || value === null ? undefined : BACKUP_SECTIONS[key](value, key, ctx);
  return { value: clean, issues: ctx.errors.concat(ctx.warnings) };
}
