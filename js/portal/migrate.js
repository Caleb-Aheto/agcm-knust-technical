/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/migrate.js
   One-time, idempotent move from the ~24 pre-v1.9 localStorage keys into the single
   PortalState document ("agcm_portal_state"). No DOM access (tested under Node).

   Order of writes — nothing is removed until the new document is safely stored:
     1. Append the raw old keys to "agcm_legacy_backup_v1" (a recoverable copy).
     2. Write the new document.
     3. Read it back and check it matches.
     4. Only then remove the old keys.
   If storage is full or blocked at any step, no old key is removed: the portal runs from the migrated
   copy in memory and the next page load tries again.

   Old keys that reappear after migration (an old-version tab was still open and saved again) are NOT
   merged — which copy is newer cannot be known. They are appended to the legacy backup with a
   timestamp, then removed, so they are never lost.
   ========================================================= */
import { sanitizeDocument, isPlainObject } from './schema.js';
import { ROLES } from '../../data/content/roles.js';

export const STATE_KEY = 'agcm_portal_state';
export const STATE_VERSION = 1;
export const LEGACY_BACKUP_KEY = 'agcm_legacy_backup_v1';
const LEGACY_BACKUP_MAX_ENTRIES = 20;

// JSON sections: old key → PortalState section.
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

/* Build a (not yet sanitized) document from whichever old keys exist. */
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

function appendLegacyBackup(st, entry) {
  let bak = parseJSON(st.get(LEGACY_BACKUP_KEY));
  if (!isPlainObject(bak) || !Array.isArray(bak.entries)) {
    // Keep an unreadable older backup rather than overwrite it.
    const prev = st.get(LEGACY_BACKUP_KEY);
    bak = { app: 'agcm-knust-audio-portal', kind: 'legacy-localStorage-keys', entries: [] };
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
   { doc, persisted, migrated, issues, staleKeys, removedKeys }
   doc       — the clean document to use (also what is stored when persisted is true)
   persisted — false when storage could not be written (the portal runs from memory). */
export function loadOrMigrate(storage, { appVersion = '', defaultEvents = [], now = () => new Date().toISOString() } = {}) {
  const st = safeStorage(storage);
  const legacyKeys = st.keys().filter(isLegacyKey);
  const raws = {};
  legacyKeys.forEach(k => { raws[k] = st.get(k); });
  const result = { doc: {}, persisted: true, migrated: false, issues: [], staleKeys: [], removedKeys: [] };

  const rawState = st.get(STATE_KEY);
  let existing = rawState ? parseJSON(rawState) : undefined;
  const validExisting = isPlainObject(existing) && Number.isInteger(existing.stateVersion);

  if (validExisting) {
    const { doc, issues, changed } = sanitizeDocument(existing, { defaultEvents });
    result.doc = doc;
    result.issues = issues;
    if (changed) {
      // Keep the original once, like the pre-v1.9 per-key clean-up did.
      const bak = parseJSON(st.get('agcm_sanitize_backup_v1'));
      const box = isPlainObject(bak) ? bak : {};
      if (!box[STATE_KEY]) { box[STATE_KEY] = rawState; st.set('agcm_sanitize_backup_v1', JSON.stringify(box)); }
      writeDoc(st, doc, appVersion, now);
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

  const { doc, issues } = sanitizeDocument(documentFromLegacy(raws), { defaultEvents });
  result.doc = doc;
  result.issues = result.issues.concat(issues);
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
  return { app: 'agcm-knust-audio-portal', schemaVersion: 1, stateVersion: STATE_VERSION, appVersion, savedAt: now(), ...doc };
}

/* Write + read back + compare. Returns true only when the stored copy matches. */
export function writeDoc(st, doc, appVersion, now) {
  const text = JSON.stringify(stampDoc(doc, appVersion, now));
  if (!st.set(STATE_KEY, text)) return false;
  return st.get(STATE_KEY) === text;
}

// Used by tests and docs: the role ids notes can belong to.
export const KNOWN_ROLE_IDS = ROLES.map(r => r.id);
