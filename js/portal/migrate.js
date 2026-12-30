/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/migrate.js
   Every upgrade path into the current PortalState document (schemaVersion 2). No DOM access (tested
   under Node).

   1. Pre-v1.9 keys → document: the ~24 separate localStorage keys are read into a v1-shaped document,
      upgraded to v2 and stored as "agcm_portal_state".
   2. v1 document → v2: an existing "agcm_portal_state" written by v1.9–v1.12 is upgraded in place.
   3. v0 / v1 JSON backups → v2: validateBackup() upgrades them before strict validation.

   v1 → v2 (upgradeV1ToV2):
   • rigs = { activeRigId: "agcm-default", presets: {} }.
   • selectedServiceChannels (console channel numbers) and channelEqOverrides (legacy channel keys such
     as "lv", "ch11", "ch28") become rigState["agcm-default"].selectedChannels / .eqOverrides, keyed by
     the rig's stable channel ids ("lead-vocal", "snare-top", "snare-bottom"). The maps are read from
     data/rigs/agcm-default.js, never hard-coded here.
   • Every plan gets rigId "agcm-default"; cue ids and crew roleIds are then filled in by the v2
     validator (js/portal/schema.js), deterministically, so the same v1 data always gets the same ids.
   • The flat soundcheck ticks (checkedItems) move to the open plan (planChecks), also in the v2 validator,
     so v2 documents and backups saved before v1.17 take the same path.
   • Partial or corrupt v1 data never aborts the upgrade: a section that cannot be read is dropped and
     reported, every other section is kept.

   Order of writes — nothing is removed or replaced until a recoverable copy is safely stored:
     1. Append the raw old keys / the raw v1 document to "agcm_legacy_backup_v1".
     2. Write the new document.
     3. Read it back and check it matches.
     4. Only then remove the old keys. (A v1 document whose v2 write fails is put back as it was.)
   If storage is full or blocked at any step, nothing is removed: the portal runs from the upgraded copy
   in memory and the next page load tries again.

   Old keys that reappear after migration (an old-version tab was still open and saved again) are NOT
   merged — which copy is newer cannot be known. They are appended to the legacy backup with a
   timestamp, then removed, so they are never lost.
   ========================================================= */
import {
  sanitizeDocument, validateBackupDocument, isPlainObject, BACKUP_SCHEMA_VERSION, BACKUP_APP_ID, BACKUP_MAX_CHARS, V1_ONLY_SECTION_KEYS
} from './schema.js';
import { AGCM_DEFAULT_RIG } from '../../data/rigs/agcm-default.js';
import { DEFAULT_RIG_ID } from '../rig/presets.js';
import { ROLES } from '../../data/content/roles.js';

export const STATE_KEY = 'agcm_portal_state';
export const STATE_VERSION = 2;
export const STATE_SCHEMA_VERSION = BACKUP_SCHEMA_VERSION;
export const LEGACY_BACKUP_KEY = 'agcm_legacy_backup_v1';
export const SANITIZE_BACKUP_KEY = 'agcm_sanitize_backup_v1';
const LEGACY_BACKUP_MAX_ENTRIES = 20;

// JSON sections: old key → v1 PortalState section.
export const LEGACY_JSON_KEYS = Object.freeze({
  agcm_events_v4: 'eventsList',
  sdu_checked_v35: 'checkedItems',
  agcm_rec_checked_v1: 'recCheckedItems',
  sdu_custom_strats_v35: 'customStrategies',
  sdu_gear_v35: 'gearInventory',
  agcm_sel_ch_v6: 'selectedServiceChannels',
  agcm_eq_overrides_v1: 'channelEqOverrides',
  agcm_mastering_v1: 'masteringState',
  agcm_calc_v1: 'calcState',
  agcm_rec_calc_v1: 'recCalcState'
});
// Plain-string preferences: old key → prefs field (with value conversion).
export const LEGACY_PREF_KEYS = Object.freeze({
  agcm_portal_view_v1: ['view', v => v],
  sdu_active_ch: ['activeChannel', v => v],
  agcm_eq_ghost_v1: ['eqGhost', v => v !== 'false'],
  agcm_chk_filter_v1: ['checklistFilter', v => (v === 'SDU' ? 'CRITICAL' : v)],
  agcm_matrix_filter_v1: ['matrixFilter', v => v],
  agcm_ba_key_v1: ['beforeAfterKey', v => v],
  agcm_audition_preset_v1: ['auditionPreset', v => v]
});
// Moved as-is / dropped (still backed up raw before removal).
export const LEGACY_OTHER_KEYS = Object.freeze(['agcm_active_ev_v4', 'agcm_active_role_v1']);
// Handover notes, any role id. Time keys are tested first: "agcm_note_time_x" also starts with "agcm_note_".
const NOTE_KEY_RES = [
  [/^agcm_note_time_(.+)$/, 'time', 2],
  [/^note-time-(.+)$/, 'time', 1],
  [/^agcm_note_(.+)$/, 'text', 2],
  [/^note-(.+)$/, 'text', 1]
];
function noteKeyInfo(key) {
  for (const [re, field, rank] of NOTE_KEY_RES) {
    const m = key.match(re);
    if (m) return { roleId: m[1], field, rank };
  }
  return null;
}
export function isLegacyKey(key) {
  return Object.prototype.hasOwnProperty.call(LEGACY_JSON_KEYS, key)
    || Object.prototype.hasOwnProperty.call(LEGACY_PREF_KEYS, key)
    || LEGACY_OTHER_KEYS.includes(key)
    || noteKeyInfo(key) !== null;
}

/* v1 channel references → stable channel ids of the built-in rig (v1 data only ever meant that rig). */
export const LEGACY_CHANNEL_KEY_TO_ID = Object.freeze(Object.fromEntries(AGCM_DEFAULT_RIG.channels.map(c => [c.key, c.id])));
export const LEGACY_CHANNEL_NUMBER_TO_ID = Object.freeze(Object.fromEntries(AGCM_DEFAULT_RIG.channels.map(c => [c.ch, c.id])));
const DEFAULT_RIG_CHANNEL_IDS = new Set(AGCM_DEFAULT_RIG.channels.map(c => c.id));

/* Storage access that never throws. `storage` is window.localStorage or a test double. */
export function safeStorage(storage) {
  const ok = fn => { try { return fn(); } catch (e) { return undefined; } };
  return {
    get: k => { const v = ok(() => storage && storage.getItem(k)); return v === undefined ? null : v; },
    set: (k, v) => ok(() => { storage.setItem(k, v); return true; }) === true,
    remove: k => ok(() => { storage.removeItem(k); return true; }) === true,
    keys: () => ok(() => {
      const out = [];
      for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k !== null) out.push(k); }
      return out;
    }) || []
  };
}

const parseJSON = raw => { try { return JSON.parse(raw); } catch (e) { return undefined; } };

/* Build a (not yet sanitized) v1-shaped document from whichever old keys exist. */
export function documentFromLegacy(raws) {
  const doc = {};
  Object.entries(LEGACY_JSON_KEYS).forEach(([key, section]) => {
    if (raws[key] === undefined || raws[key] === null || raws[key] === '') return;
    const v = parseJSON(raws[key]);
    if (v !== undefined && v !== null) doc[section] = v;
  });
  const prefs = {};
  Object.entries(LEGACY_PREF_KEYS).forEach(([key, [field, conv]]) => {
    if (typeof raws[key] === 'string' && raws[key] !== '') prefs[field] = conv(raws[key]);
  });
  if (Object.keys(prefs).length) doc.prefs = prefs;
  if (typeof raws.agcm_active_ev_v4 === 'string' && raws.agcm_active_ev_v4) doc.activeEventId = raws.agcm_active_ev_v4;

  // Handover notes: the agcm_ prefix wins over the older note- prefix.
  const notes = {};
  Object.entries(raws).forEach(([key, value]) => {
    const info = noteKeyInfo(key);
    if (!info || typeof value !== 'string') return;
    const n = notes[info.roleId] || (notes[info.roleId] = {});
    const rankKey = info.field + 'Rank';
    if (!n[rankKey] || info.rank > n[rankKey]) { n[info.field] = value; n[rankKey] = info.rank; }
  });
  const handoverNotes = {};
  Object.entries(notes).forEach(([roleId, n]) => {
    if (typeof n.text === 'string' && n.text !== '') handoverNotes[roleId] = { text: n.text, savedAt: n.time || '' };
  });
  if (Object.keys(handoverNotes).length) doc.handoverNotes = handoverNotes;
  return doc;
}

/* Schema version of a stored document or backup: 0 = legacy backup (no version), 1 = v1.9–v1.12. */
export function documentSchemaVersion(raw) {
  if (!isPlainObject(raw)) return null;
  if (raw.schemaVersion === undefined) return Number.isInteger(raw.stateVersion) ? 1 : 0;
  return Number.isInteger(raw.schemaVersion) && raw.schemaVersion >= 1 ? raw.schemaVersion : null;
}

/* Pure v1 (or v0) → v2 transform. Never throws; problems go to notes.errors (data that was dropped
   because it was invalid) and notes.warnings (data safely ignored). The result still has to be
   validated (sanitizeDocument / validateBackupDocument), which also fills cue ids and crew roleIds. */
export function upgradeV1ToV2(raw, notes = { errors: [], warnings: [] }) {
  if (!isPlainObject(raw)) { notes.errors.push('document is not an object'); return { schemaVersion: STATE_SCHEMA_VERSION }; }
  const out = {};
  Object.entries(raw).forEach(([k, v]) => {
    if (V1_ONLY_SECTION_KEYS.includes(k) || k === 'schemaVersion' || k === 'stateVersion') return;
    out[k] = v;
  });
  out.schemaVersion = STATE_SCHEMA_VERSION;
  if (!isPlainObject(out.rigs)) out.rigs = { activeRigId: DEFAULT_RIG_ID, presets: {} };

  const state = {};
  const channelCount = AGCM_DEFAULT_RIG.console.channelCount;
  const sel = raw.selectedServiceChannels;
  if (sel !== undefined && sel !== null) {
    if (!Array.isArray(sel)) notes.errors.push('selectedServiceChannels must be a list');
    else {
      const ids = [];
      sel.slice(0, channelCount * 2).forEach((ch, i) => {
        const id = Number.isInteger(ch) ? LEGACY_CHANNEL_NUMBER_TO_ID[ch] : undefined;
        if (!id) { notes.errors.push(`selectedServiceChannels[${i}] must be a channel number from 1 to ${channelCount}`); return; }
        if (!ids.includes(id)) ids.push(id);
      });
      state.selectedChannels = ids; // unpatchable channels are dropped (with a warning) by the v2 validator
    }
  }
  const eq = raw.channelEqOverrides;
  if (eq !== undefined && eq !== null) {
    if (!isPlainObject(eq)) notes.errors.push('channelEqOverrides must be an object');
    else {
      const byId = {};
      Object.entries(eq).forEach(([key, ov]) => {
        const id = LEGACY_CHANNEL_KEY_TO_ID[key] || (DEFAULT_RIG_CHANNEL_IDS.has(key) ? key : null);
        if (!id) { notes.warnings.push(`channelEqOverrides: ignored unknown channel "${String(key).slice(0, 40)}"`); return; }
        byId[id] = ov;
      });
      state.eqOverrides = byId;
    }
  }
  if (Object.keys(state).length) {
    const rigState = isPlainObject(out.rigState) ? { ...out.rigState } : {};
    rigState[DEFAULT_RIG_ID] = { ...(isPlainObject(rigState[DEFAULT_RIG_ID]) ? rigState[DEFAULT_RIG_ID] : {}), ...state };
    out.rigState = rigState;
  }

  // v1 plans were all built for the built-in rig.
  if (Array.isArray(raw.eventsList)) {
    out.eventsList = raw.eventsList.map(e => (isPlainObject(e) && (e.rigId === undefined || e.rigId === null) ? { ...e, rigId: DEFAULT_RIG_ID } : e));
  }
  return out;
}

function appendLegacyBackup(st, entry) {
  let bak = parseJSON(st.get(LEGACY_BACKUP_KEY));
  if (!isPlainObject(bak) || !Array.isArray(bak.entries)) {
    // Keep an unreadable older backup rather than overwrite it.
    const prev = st.get(LEGACY_BACKUP_KEY);
    bak = { app: BACKUP_APP_ID, kind: 'legacy-localStorage-keys', entries: [] };
    if (prev) bak.entries.push({ at: entry.at, reason: 'unreadable-previous-backup', keys: { [LEGACY_BACKUP_KEY]: prev } });
  }
  const last = bak.entries[bak.entries.length - 1];
  if (last && JSON.stringify(last.keys) === JSON.stringify(entry.keys)) return true; // same content already saved
  bak.entries.push(entry);
  // Bound growth (an old tab saving repeatedly), but never drop the first migration entry.
  while (bak.entries.length > LEGACY_BACKUP_MAX_ENTRIES) bak.entries.splice(1, 1);
  return st.set(LEGACY_BACKUP_KEY, JSON.stringify(bak));
}

/* Run on every portal load. Returns
   { doc, persisted, migrated, upgraded, issues, staleKeys, removedKeys }
   doc       — the clean v2 document to use (also what is stored when persisted is true)
   persisted — false when storage could not be written (the portal runs from memory)
   migrated  — the pre-v1.9 keys were moved;  upgraded — a stored v1 document was upgraded to v2. */
export function loadOrMigrate(storage, { appVersion = '', defaultEvents = [], now = () => new Date().toISOString() } = {}) {
  const st = safeStorage(storage);
  const legacyKeys = st.keys().filter(isLegacyKey);
  const raws = {};
  legacyKeys.forEach(k => { raws[k] = st.get(k); });
  const result = { doc: {}, persisted: true, migrated: false, upgraded: false, issues: [], staleKeys: [], removedKeys: [] };

  const rawState = st.get(STATE_KEY);
  const existing = rawState ? parseJSON(rawState) : undefined;
  const validExisting = isPlainObject(existing) && Number.isInteger(existing.stateVersion);

  if (validExisting) {
    const version = documentSchemaVersion(existing) ?? 1;
    if (version < STATE_SCHEMA_VERSION) {
      // v1 → v2 in place. 1. Back up the raw v1 document  2. Write v2  3. Verify (else put v1 back).
      const notes = { errors: [], warnings: [] };
      const { doc, issues } = sanitizeDocument(upgradeV1ToV2(existing, notes), { defaultEvents });
      result.doc = doc;
      result.issues = notes.errors.concat(notes.warnings, issues);
      result.upgraded = true;
      if (!appendLegacyBackup(st, { at: now(), reason: `schema-v${version}-to-v${STATE_SCHEMA_VERSION}`, appVersion, keys: { [STATE_KEY]: rawState } })) {
        result.persisted = false;
      } else if (!writeDoc(st, doc, appVersion, now)) {
        if (st.get(STATE_KEY) !== rawState) st.set(STATE_KEY, rawState); // never leave a half-written document
        result.persisted = false;
      }
    } else {
      if (version > STATE_SCHEMA_VERSION) {
        // Written by a newer portal: keep a raw copy before this older portal cleans it up.
        appendLegacyBackup(st, { at: now(), reason: `newer-schema-v${version}`, appVersion, keys: { [STATE_KEY]: rawState } });
        result.issues.push(`saved portal state is schema v${version} (this portal reads v${STATE_SCHEMA_VERSION}); a copy was kept in ${LEGACY_BACKUP_KEY}`);
      }
      const { doc, issues, changed } = sanitizeDocument(existing, { defaultEvents });
      result.doc = doc;
      result.issues = result.issues.concat(issues);
      if (changed || version !== STATE_SCHEMA_VERSION) {
        // Keep the original once, like the pre-v1.9 per-key clean-up did.
        const bak = parseJSON(st.get(SANITIZE_BACKUP_KEY));
        const box = isPlainObject(bak) ? bak : {};
        if (!box[STATE_KEY]) { box[STATE_KEY] = rawState; st.set(SANITIZE_BACKUP_KEY, JSON.stringify(box)); }
        result.persisted = writeDoc(st, doc, appVersion, now);
      }
    }
    if (legacyKeys.length) {
      // Old keys came back after migration: back them up (never merge), then remove.
      result.staleKeys = legacyKeys;
      if (appendLegacyBackup(st, { at: now(), reason: 'old-keys-after-migration', appVersion, keys: raws })) {
        legacyKeys.forEach(k => { if (st.remove(k)) result.removedKeys.push(k); });
      }
    }
    return result;
  }

  if (rawState && !validExisting) {
    // Unreadable document: keep a copy, then rebuild from old keys (if any) or start clean.
    appendLegacyBackup(st, { at: now(), reason: 'unreadable-portal-state', appVersion, keys: { [STATE_KEY]: rawState } });
    result.issues.push('saved portal state was unreadable; a copy was kept in ' + LEGACY_BACKUP_KEY);
  }

  if (!legacyKeys.length) {
    // Fresh device (or nothing to move): the document is created on the first save.
    if (rawState) st.remove(STATE_KEY);
    return result;
  }

  const notes = { errors: [], warnings: [] };
  const { doc, issues } = sanitizeDocument(upgradeV1ToV2(documentFromLegacy(raws), notes), { defaultEvents });
  result.doc = doc;
  result.issues = result.issues.concat(notes.errors, notes.warnings, issues);
  result.migrated = true;

  // 1. Backup  2. Write  3. Verify  4. Remove.
  if (!appendLegacyBackup(st, { at: now(), reason: 'migration', appVersion, keys: raws })) {
    result.persisted = false;
    return result;
  }
  const written = writeDoc(st, doc, appVersion, now);
  if (!written) {
    // Never leave a half-written document behind: the next load must see "no document" and retry,
    // not "document + old keys" (which would be treated as stale keys).
    st.remove(STATE_KEY);
    result.persisted = false;
    return result;
  }
  legacyKeys.forEach(k => { if (st.remove(k)) result.removedKeys.push(k); });
  return result;
}

export function stampDoc(doc, appVersion, now) {
  return { app: BACKUP_APP_ID, schemaVersion: STATE_SCHEMA_VERSION, stateVersion: STATE_VERSION, appVersion, savedAt: now(), ...doc };
}

/* Write + read back + compare. Returns true only when the stored copy matches. */
export function writeDoc(st, doc, appVersion, now) {
  const text = JSON.stringify(stampDoc(doc, appVersion, now));
  if (!st.set(STATE_KEY, text)) return false;
  return st.get(STATE_KEY) === text;
}

/* Strict validation of a pasted backup (any schema version this portal understands).
   Returns { ok, value, errors, warnings, legacy, upgradedFrom }: value is a clean v2 section set,
   legacy is true for a v0 backup (no schemaVersion), upgradedFrom is 0/1 when it was upgraded.
   currentEvents / opts.currentActiveId / opts.currentRigs: what is in use now, for references the backup
   does not carry. */
export function validateBackup(text, currentEvents = [], { currentRigs, currentActiveId } = {}) {
  const fail = msg => ({ ok: false, value: null, errors: [msg], warnings: [], legacy: false, upgradedFrom: null });
  if (typeof text !== 'string' || !text.trim()) return fail('Paste a backup first.');
  if (text.length > BACKUP_MAX_CHARS) return fail(`Backup is too large (${text.length.toLocaleString()} characters; max ${BACKUP_MAX_CHARS.toLocaleString()}).`);
  let data;
  try { data = JSON.parse(text); } catch (e) { return fail('This is not valid JSON. Paste the whole backup exactly as exported.'); }
  if (!isPlainObject(data)) return fail('The backup must be a JSON object ({ ... }).');

  const notes = { errors: [], warnings: [] };
  let legacy = false;
  let upgradedFrom = null;
  let doc = data;
  if (data.schemaVersion === undefined) {
    legacy = true;
    notes.warnings.push('Legacy backup (no schemaVersion) — imported as version 0. Re-export to upgrade it.');
  } else if (!Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    notes.errors.push('schemaVersion must be a whole number of 1 or more.');
  } else if (data.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return fail(`This backup was made by a newer portal (schema v${data.schemaVersion}; this portal reads up to v${BACKUP_SCHEMA_VERSION}). Update the portal first.`);
  }
  if (legacy || data.schemaVersion === 1) {
    upgradedFrom = legacy ? 0 : 1;
    doc = upgradeV1ToV2(data, notes);
    // An old backup has no rigs of its own: keep the rigs in use now instead of resetting them.
    if (!isPlainObject(data.rigs)) delete doc.rigs;
  } else if (V1_ONLY_SECTION_KEYS.some(k => data[k] !== undefined)) {
    V1_ONLY_SECTION_KEYS.forEach(k => { if (data[k] !== undefined) notes.warnings.push(`Ignored v1 section "${k}" in a v${data.schemaVersion} backup (use rigState).`); });
  }
  const r = validateBackupDocument(doc, { currentEvents, currentActiveId, currentRigs, notes });
  return { ...r, legacy, upgradedFrom };
}

// Used by tests and docs: the role ids notes can belong to.
export const KNOWN_ROLE_IDS = ROLES.map(r => r.id);
