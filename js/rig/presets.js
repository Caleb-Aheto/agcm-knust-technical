/* =========================================================
   AGCM - KNUST rig presets — built-in registry, saved-preset helpers, preset files
   No DOM and no storage access (tested under Node). PortalState (js/portal/state.js) stores the
   result in the saved document's `rigs` section:
     rigs { activeRigId: 'agcm-default', presets: { [id]: agcm-rig preset } }
   Rules
   • Built-in presets (BUILT_IN_RIGS) live in code and are NEVER copied into rigs.presets.
   • A preset with builtIn: true, or whose id is a built-in id, can never be saved over, imported
     over or deleted. Saved presets always have builtIn: false.
   • Every helper returns a NEW rigs object; the one passed in is never changed.

   Preset file (export / import):
     { "format": "agcm-rig", "formatVersion": 1, "exportedAt"?: ISO time, "preset": { ...agcm-rig... } }
   Import is strict: any schema error rejects the file and nothing is saved. An id or name that is
   already taken (by a built-in or a saved preset) is suffixed — id "my-rig" → "my-rig-2",
   name "My Rig" → "My Rig (2)" — so an import never overwrites anything.
   ========================================================= */
import { AGCM_DEFAULT_RIG } from '../../data/rigs/agcm-default.js';
import { validateRig } from './schema.js';
import { deriveRig } from './derive.js';

export const DEFAULT_RIG_ID = 'agcm-default';
export const RIG_FILE_FORMAT = 'agcm-rig';
export const RIG_FILE_FORMAT_VERSION = 1;
export const RIG_FILE_MAX_CHARS = 500000;
export const MAX_SAVED_RIGS = 20;
const RIG_ID_MAX = 64;
const RIG_NAME_MAX = 120;

export const BUILT_IN_RIGS = Object.freeze({ [AGCM_DEFAULT_RIG.id]: AGCM_DEFAULT_RIG });
export const BUILT_IN_RIG_IDS = Object.freeze(Object.keys(BUILT_IN_RIGS));

const clone = v => JSON.parse(JSON.stringify(v));
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);

export const isBuiltInRigId = id => typeof id === 'string' && has(BUILT_IN_RIGS, id);
export const emptyRigs = () => ({ activeRigId: DEFAULT_RIG_ID, presets: {} });

/* Raw preset by id: a built-in first, then a saved preset. null when unknown. */
export function getRigPreset(rigs, id) {
  if (isBuiltInRigId(id)) return BUILT_IN_RIGS[id];
  const presets = isObj(rigs) && isObj(rigs.presets) ? rigs.presets : {};
  return has(presets, id) ? presets[id] : null;
}
export const rigIdExists = (rigs, id) => getRigPreset(rigs, id) !== null;
export const activeRigId = rigs => (isObj(rigs) && rigIdExists(rigs, rigs.activeRigId) ? rigs.activeRigId : DEFAULT_RIG_ID);

/* Every rig the user can pick: built-ins first, then saved presets (by name). */
export function listRigPresets(rigs) {
  const saved = Object.values(isObj(rigs) && isObj(rigs.presets) ? rigs.presets : {})
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return [...BUILT_IN_RIG_IDS.map(id => BUILT_IN_RIGS[id]), ...saved]
    .map(p => ({ id: p.id, name: p.name, builtIn: isBuiltInRigId(p.id) }));
}

/* Derived rig (js/rig/derive.js) for an id, cached per preset object. Falls back to the default rig
   when the id is unknown or the saved preset no longer derives. */
const derivedCache = new WeakMap();
export function deriveRigCached(preset) {
  if (!isObj(preset)) return null;
  if (derivedCache.has(preset)) return derivedCache.get(preset);
  let rig = null;
  try { rig = deriveRig(preset); } catch (e) { rig = null; }
  derivedCache.set(preset, rig);
  return rig;
}
export function derivedRigFor(rigs, id) {
  return deriveRigCached(getRigPreset(rigs, id)) || deriveRigCached(BUILT_IN_RIGS[DEFAULT_RIG_ID]);
}

/* Extra checks on top of validateRig() for a preset that is to be SAVED (not built in). */
export function savedPresetProblems(preset) {
  const errors = validateRig(preset);
  if (!isObj(preset)) return errors;
  if (typeof preset.id === 'string' && preset.id.length > RIG_ID_MAX) errors.push(`id: must be at most ${RIG_ID_MAX} characters`);
  if (typeof preset.name === 'string' && preset.name.length > RIG_NAME_MAX) errors.push(`name: must be at most ${RIG_NAME_MAX} characters`);
  return errors;
}

/* ── Name / id collision helpers ── */
const takenIds = rigs => new Set([...BUILT_IN_RIG_IDS, ...Object.keys(isObj(rigs) && isObj(rigs.presets) ? rigs.presets : {})]);
const takenNames = rigs => new Set(listRigPresets(rigs).map(p => String(p.name).trim().toLowerCase()));

export function uniqueRigId(rigs, id) {
  const taken = takenIds(rigs);
  if (!taken.has(id)) return id;
  const base = id.replace(/-\d+$/, '') || id;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = base.slice(0, RIG_ID_MAX - suffix.length) + suffix;
    if (!taken.has(candidate)) return candidate;
  }
}
export function uniqueRigName(rigs, name) {
  const taken = takenNames(rigs);
  if (!taken.has(name.trim().toLowerCase())) return name;
  const base = name.replace(/ \(\d+\)$/, '') || name;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const candidate = base.slice(0, RIG_NAME_MAX - suffix.length) + suffix;
    if (!taken.has(candidate.trim().toLowerCase())) return candidate;
  }
}

const withPresets = (rigs, presets, active) => ({
  activeRigId: active ?? activeRigId(rigs),
  presets
});
const savedPresets = rigs => ({ ...(isObj(rigs) && isObj(rigs.presets) ? rigs.presets : {}) });
const refuse = (rigs, ...errors) => ({ ok: false, rigs, errors, warnings: [] });

/* Save (create or replace) a user preset. Refused for built-in ids, builtIn: true and invalid presets.
   Replacing an existing saved preset needs { overwrite: true }; without it a taken id is an error. */
export function saveRigPreset(rigs, preset, { overwrite = false } = {}) {
  if (!isObj(preset)) return refuse(rigs, 'preset: must be an object');
  if (preset.builtIn === true) return refuse(rigs, 'builtIn: a built-in rig cannot be saved over; duplicate it first');
  if (isBuiltInRigId(preset.id)) return refuse(rigs, `id: "${preset.id}" is a built-in rig and cannot be overwritten`);
  const errors = savedPresetProblems(preset);
  if (errors.length) return refuse(rigs, ...errors);
  const presets = savedPresets(rigs);
  if (has(presets, preset.id) && !overwrite) return refuse(rigs, `id: a saved rig "${preset.id}" already exists`);
  if (!has(presets, preset.id) && Object.keys(presets).length >= MAX_SAVED_RIGS) return refuse(rigs, `at most ${MAX_SAVED_RIGS} saved rigs; delete one first`);
  presets[preset.id] = clone(preset);
  return { ok: true, rigs: withPresets(rigs, presets), preset: presets[preset.id], errors: [], warnings: [] };
}

/* Copy any rig (a built-in included) into a new editable saved preset. */
export function duplicateRigPreset(rigs, sourceId, { id, name } = {}) {
  const src = getRigPreset(rigs, sourceId);
  if (!src) return refuse(rigs, `unknown rig "${sourceId}"`);
  const copy = clone(src);
  copy.builtIn = false;
  copy.id = uniqueRigId(rigs, id || `${src.id}-copy`);
  copy.name = uniqueRigName(rigs, name || src.name);
  return saveRigPreset(rigs, copy);
}

/* Delete a saved preset. Built-ins cannot be deleted; deleting the active rig falls back to the default. */
export function deleteRigPreset(rigs, id) {
  if (isBuiltInRigId(id)) return refuse(rigs, `"${id}" is a built-in rig and cannot be deleted`);
  const presets = savedPresets(rigs);
  if (!has(presets, id)) return refuse(rigs, `unknown saved rig "${id}"`);
  delete presets[id];
  const active = activeRigId(rigs) === id ? DEFAULT_RIG_ID : activeRigId(rigs);
  return { ok: true, rigs: withPresets(rigs, presets, active), errors: [], warnings: [] };
}

/* Rename a saved preset (its id — the key rigState and plans use — never changes). The name must be
   non-empty and not taken by another rig (case-insensitive). Built-ins cannot be renamed. */
export function renameRigPreset(rigs, id, name) {
  if (isBuiltInRigId(id)) return refuse(rigs, `"${id}" is a built-in rig and cannot be renamed; duplicate it first`);
  const presets = savedPresets(rigs);
  if (!has(presets, id)) return refuse(rigs, `unknown saved rig "${id}"`);
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean) return refuse(rigs, 'name: must be non-empty text');
  if (clean.length > RIG_NAME_MAX) return refuse(rigs, `name: must be at most ${RIG_NAME_MAX} characters`);
  const others = listRigPresets(rigs).filter(p => p.id !== id).map(p => String(p.name).trim().toLowerCase());
  if (others.includes(clean.toLowerCase())) return refuse(rigs, `name: another rig is already called "${clean}"`);
  presets[id] = { ...clone(presets[id]), name: clean };
  return { ok: true, rigs: withPresets(rigs, presets), preset: presets[id], errors: [], warnings: [] };
}

export function setActiveRig(rigs, id) {
  if (!rigIdExists(rigs, id)) return refuse(rigs, `unknown rig "${id}"`);
  return { ok: true, rigs: withPresets(rigs, savedPresets(rigs), id), errors: [], warnings: [] };
}

/* ── Preset files ── */

/* { format, formatVersion, exportedAt, preset } for any rig (built-in or saved). null when unknown. */
export function exportRigPreset(rigs, id, { now = () => new Date().toISOString() } = {}) {
  const preset = getRigPreset(rigs, id);
  if (!preset) return null;
  return { format: RIG_FILE_FORMAT, formatVersion: RIG_FILE_FORMAT_VERSION, exportedAt: now(), preset: clone(preset) };
}
export const rigPresetFileText = (rigs, id, opts) => {
  const file = exportRigPreset(rigs, id, opts);
  return file ? JSON.stringify(file, null, 2) : null;
};

/* Strict parse of a preset file (text or an already-parsed object). Returns { ok, preset, errors, warnings }. */
export function parseRigPresetFile(input) {
  const fail = (...errors) => ({ ok: false, preset: null, errors, warnings: [] });
  let data = input;
  if (typeof input === 'string') {
    if (!input.trim()) return fail('The rig file is empty.');
    if (input.length > RIG_FILE_MAX_CHARS) return fail(`The rig file is too large (${input.length.toLocaleString()} characters; max ${RIG_FILE_MAX_CHARS.toLocaleString()}).`);
    try { data = JSON.parse(input); } catch (e) { return fail('This is not valid JSON.'); }
  }
  if (!isObj(data)) return fail('A rig file must be a JSON object ({ ... }).');
  if (data.format !== RIG_FILE_FORMAT) return fail(`format must be "${RIG_FILE_FORMAT}".`);
  if (!Number.isInteger(data.formatVersion) || data.formatVersion < 1) return fail('formatVersion must be a whole number of 1 or more.');
  if (data.formatVersion > RIG_FILE_FORMAT_VERSION) return fail(`This rig file was made by a newer portal (format v${data.formatVersion}; this portal reads up to v${RIG_FILE_FORMAT_VERSION}). Update the portal first.`);
  const warnings = [];
  Object.keys(data).forEach(k => {
    if (!['format', 'formatVersion', 'exportedAt', 'preset'].includes(k)) warnings.push(`Ignored unknown field "${String(k).slice(0, 40)}".`);
  });
  if (data.exportedAt !== undefined && typeof data.exportedAt !== 'string') warnings.push('Ignored exportedAt (not text).');
  if (!isObj(data.preset)) return fail('preset must be an object.');
  const errors = savedPresetProblems(data.preset).map(e => `preset.${e}`);
  if (errors.length) return { ok: false, preset: null, errors, warnings };
  return { ok: true, preset: clone(data.preset), errors: [], warnings };
}

/* Import a preset file as a new saved preset. Never overwrites: a built-in or taken id/name is suffixed,
   and builtIn is always stored as false. Returns { ok, rigs, preset, renamed, errors, warnings }. */
export function importRigPreset(rigs, input) {
  const parsed = parseRigPresetFile(input);
  if (!parsed.ok) return { ok: false, rigs, preset: null, renamed: null, errors: parsed.errors, warnings: parsed.warnings };
  const warnings = [...parsed.warnings];
  const preset = parsed.preset;
  if (preset.builtIn) { warnings.push(`"${preset.name}" was a built-in rig; it is imported as an editable copy.`); preset.builtIn = false; }
  const id = uniqueRigId(rigs, preset.id);
  const name = uniqueRigName(rigs, preset.name);
  const renamed = id !== preset.id || name !== preset.name ? { fromId: preset.id, id, fromName: preset.name, name } : null;
  if (renamed) warnings.push(`Already taken, so imported as "${name}" (id ${id}).`);
  preset.id = id;
  preset.name = name;
  const saved = saveRigPreset(rigs, preset);
  if (!saved.ok) return { ok: false, rigs, preset: null, renamed: null, errors: saved.errors, warnings };
  return { ok: true, rigs: saved.rigs, preset: saved.preset, renamed, errors: [], warnings };
}
