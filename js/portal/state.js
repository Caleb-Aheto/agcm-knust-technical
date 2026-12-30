/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/state.js
   PortalState: ONE versioned document (schemaVersion 2) under localStorage "agcm_portal_state", in the
   same validated shape as a JSON backup (js/portal/schema.js). Replaces ~24 separate keys and the v1
   document (see js/portal/migrate.js).

   Kept OUT of PortalState on purpose:
   • agcm_theme            — js/theme-init.js reads it synchronously before first paint.
   • agcm_portal_auth_v1   — the privacy-screen session; must never be exported or restored.
   • agcm_sanitize_backup_v1 / agcm_legacy_backup_v1 — safety copies.

   Rigs: `rigs` holds the active rig id and the saved (non-built-in) rig presets; `rigState[rigId]` holds
   each rig's patch-builder selection and EQ edits by stable channel id, so switching rigs never mixes
   one rig's channels into another's. The rig helpers below (importRigPreset, setActiveRig, …) wrap
   js/rig/presets.js and save in one write.

   Compatibility view (until the portal UI is rig-aware): get/set/update/exportDocument still accept
   the v1 names `selectedServiceChannels` (console channel numbers) and `channelEqOverrides` (keyed by
   the rig's legacy channel keys). They read and write rigState of the ACTIVE rig; nothing is stored
   under those names.

   Several tabs: every save re-reads the stored document and replaces only the section(s) it changed,
   so two open tabs never overwrite each other's other sections. A 'storage' listener tells the page
   when another tab saved, so it can re-render.

   Failed saves (storage full or blocked): the changed sections are remembered in `unsaved` and laid over
   the stored copy wherever it is read back (latest()), so a later save, a rig action, another tab's save
   or a backup export never falls back to the older stored version. Every later save retries them.
   onSaveStatus() tells the page when saving starts or stops working.
   No DOM access (tested under Node).
   ========================================================= */
import { SECTION_KEYS, BACKUP_APP_ID, BACKUP_SCHEMA_VERSION, sanitizeDocument, sanitizeSection, isPlainObject } from './schema.js';
import { STATE_KEY, STATE_VERSION, loadOrMigrate, safeStorage, writeDoc, documentSchemaVersion, upgradeV1ToV2 } from './migrate.js';
import * as Presets from '../rig/presets.js';

const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const STORABLE_KEYS = new Set([...SECTION_KEYS, 'activeEventId']);
export const LEGACY_VIEW_KEYS = Object.freeze(['selectedServiceChannels', 'channelEqOverrides']);
const isLegacyView = k => LEGACY_VIEW_KEYS.includes(k);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* rigState entry ⇄ v1 shapes, through the rig's channel list. Unknown references are dropped. */
const idsToNumbers = (rig, ids) => ids.map(id => rig.channels.find(c => c.id === id)).filter(Boolean).map(c => c.ch).sort((a, b) => a - b);
const numbersToIds = (rig, nums) => nums.map(n => rig.channels.find(c => c.ch === n)).filter(Boolean).sort((a, b) => a.ch - b.ch).map(c => c.id);
const remapKeys = (obj, from) => Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [from(k), v]).filter(([k]) => k));
const idsToKeys = (rig, eq) => remapKeys(eq, id => rig.channels.find(c => c.id === id)?.key);
const keysToIds = (rig, eq) => remapKeys(eq, key => rig.channels.find(c => c.key === key)?.id);

export class PortalState {
  /* storage: window.localStorage (or a test double); opts: { appVersion, defaultEvents, now } */
  constructor(storage, opts = {}) {
    this.storage = storage;
    this.st = safeStorage(storage);
    this.appVersion = opts.appVersion || '';
    this.defaultEvents = opts.defaultEvents || [];
    this.now = opts.now || (() => new Date().toISOString());
    this.doc = {};
    this.persisted = true;
    this.unsaved = new Set(); // sections changed in memory whose last write failed
    this.statusListeners = new Set();
    this.loadReport = null;
  }

  /* Migrate / upgrade (once) and load. Returns the load report from js/portal/migrate.js. */
  load() {
    const report = loadOrMigrate(this.storage, { appVersion: this.appVersion, defaultEvents: this.defaultEvents, now: this.now });
    this.doc = report.doc;
    this.persisted = report.persisted;
    this.unsaved.clear();
    this.loadReport = report;
    return report;
  }

  // ── Rigs (read) ──
  rigs(doc = this.doc) { return clone(doc.rigs) || Presets.emptyRigs(); }
  activeRigId(doc = this.doc) { return Presets.activeRigId(doc.rigs); }
  activeRig(doc = this.doc) { return Presets.derivedRigFor(doc.rigs, this.activeRigId(doc)); }
  rigFor(rigId, doc = this.doc) { return Presets.derivedRigFor(doc.rigs, rigId); }
  listRigs() { return Presets.listRigPresets(this.doc.rigs); }
  getRigState(rigId = this.activeRigId()) { return clone((this.doc.rigState || {})[rigId]) || {}; }

  has(key) {
    if (isLegacyView(key)) return this.get(key) !== undefined;
    return this.doc[key] !== undefined;
  }
  get(key, fallback) {
    if (isLegacyView(key)) {
      const entry = (this.doc.rigState || {})[this.activeRigId()] || {};
      const rig = this.activeRig();
      if (key === 'selectedServiceChannels') return entry.selectedChannels ? idsToNumbers(rig, entry.selectedChannels) : fallback;
      return entry.eqOverrides ? clone(idsToKeys(rig, entry.eqOverrides)) : fallback;
    }
    return this.doc[key] === undefined ? fallback : clone(this.doc[key]);
  }
  getPref(name, fallback) {
    const p = this.doc.prefs;
    return p && p[name] !== undefined ? p[name] : fallback;
  }

  /* Latest stored document (another tab may have saved since we loaded). Lenient-cleaned; a v1 document
     (an old tab saved again) is upgraded in memory. */
  readStored() {
    const raw = this.st.get(STATE_KEY);
    if (!raw) return null;
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return null; }
    if (!isPlainObject(parsed) || !Number.isInteger(parsed.stateVersion)) return null;
    if ((documentSchemaVersion(parsed) ?? 1) < BACKUP_SCHEMA_VERSION) parsed = upgradeV1ToV2(parsed);
    return sanitizeDocument(parsed, { defaultEvents: this.defaultEvents }).doc;
  }

  /* A stored document with this tab's unsaved sections laid over it. */
  _withUnsaved(stored) {
    const out = { ...stored };
    this.unsaved.forEach(k => { if (this.doc[k] === undefined) delete out[k]; else out[k] = this.doc[k]; });
    return out;
  }
  /* What every change starts from: the latest stored copy plus anything here that could not be saved. */
  latest(stored = this.readStored()) { return stored ? this._withUnsaved(stored) : this.doc; }

  /* cb(saved: boolean) runs when saving starts failing or works again. Returns an unsubscribe function. */
  onSaveStatus(cb) {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }
  _setPersisted(ok) {
    const changed = this.persisted !== ok;
    this.persisted = ok;
    if (changed) this.statusListeners.forEach(cb => cb(ok));
    return ok;
  }

  /* Turn a patch from the portal into stored sections: v1 view names → rigState of the active rig,
     eventsList normalized (cue ids, crew roleIds, rigId filled in). */
  normalizePatch(patch, base) {
    const p = { ...patch };
    const rigs = p.rigs !== undefined ? p.rigs : base.rigs;
    if (LEGACY_VIEW_KEYS.some(k => k in p)) {
      const rigId = Presets.activeRigId(rigs);
      const rig = Presets.derivedRigFor(rigs, rigId);
      const rigState = clone(p.rigState !== undefined ? p.rigState : base.rigState) || {};
      const entry = { ...(rigState[rigId] || {}) };
      if ('selectedServiceChannels' in p) {
        if (p.selectedServiceChannels === undefined) delete entry.selectedChannels;
        else entry.selectedChannels = numbersToIds(rig, p.selectedServiceChannels);
      }
      if ('channelEqOverrides' in p) {
        if (p.channelEqOverrides === undefined) delete entry.eqOverrides;
        else entry.eqOverrides = keysToIds(rig, p.channelEqOverrides);
      }
      if (Object.keys(entry).length) rigState[rigId] = entry;
      else delete rigState[rigId];
      p.rigState = Object.keys(rigState).length ? rigState : undefined;
      LEGACY_VIEW_KEYS.forEach(k => delete p[k]);
    }
    if (p.eventsList !== undefined) p.eventsList = sanitizeSection('eventsList', p.eventsList, { rigs }).value;
    return p;
  }

  /* Change some sections. patch: { section: value | undefined (undefined removes it) }.
     Only these sections are replaced in the latest stored copy. Returns true when stored; when the write
     fails the change stays in memory, is listed in `unsaved` and is retried by the next save. */
  update(patch) {
    Object.keys(patch).forEach(k => { if (!STORABLE_KEYS.has(k) && !isLegacyView(k)) throw new Error('Unknown PortalState section: ' + k); });
    const stored = this.readStored();
    const base = this.latest(stored);
    const norm = this.normalizePatch(patch, base);
    // Nothing changed? Skip the write. Re-renders (another tab saved, a restore) call the same setters,
    // and an unchanged write would still fire 'storage' in other tabs and ping-pong between them.
    const changed = Object.keys(norm).filter(k => !same(base[k], norm[k]));
    if (!changed.length && !this.unsaved.size && (stored || this.persisted)) {
      if (stored) this.doc = stored;
      return this.persisted;
    }
    const next = { ...base };
    Object.entries(norm).forEach(([k, v]) => {
      if (v === undefined) delete next[k];
      else next[k] = clone(v);
    });
    // Keep sections we have in memory that never reached storage (e.g. storage was full earlier).
    if (!this.persisted) Object.keys(this.doc).forEach(k => { if (next[k] === undefined && !(k in norm)) next[k] = this.doc[k]; });
    this.doc = next;
    // An unsaved edit was undone, so memory matches the stored copy again: nothing is left to write.
    const settled = this.unsaved.size > 0 && stored && [...STORABLE_KEYS].every(k => same(next[k], stored[k]));
    const ok = settled || writeDoc(this.st, next, this.appVersion, this.now);
    if (ok) this.unsaved.clear();
    else changed.forEach(k => this.unsaved.add(k));
    return this._setPersisted(ok);
  }
  set(key, value) { return this.update({ [key]: value }); }
  setPref(name, value) {
    const prefs = { ...(this.latest().prefs || {}) };
    prefs[name] = value;
    return this.update({ prefs });
  }

  /* One rig's patch selection / EQ edits (by channel id). patch: { selectedChannels?, eqOverrides? };
     undefined removes a field. Other rigs' state is never touched. */
  setRigState(rigId, patch) {
    const latest = this.latest();
    const rigState = clone(latest.rigState) || {};
    const entry = { ...(rigState[rigId] || {}) };
    Object.entries(patch).forEach(([k, v]) => { if (v === undefined) delete entry[k]; else entry[k] = v; });
    if (Object.keys(entry).length) rigState[rigId] = entry;
    else delete rigState[rigId];
    const clean = sanitizeSection('rigState', rigState, { rigs: latest.rigs }).value;
    return this.update({ rigState: clean && Object.keys(clean).length ? clean : undefined });
  }

  // ── Rigs (write). Each returns the js/rig/presets.js result plus `stored` (true when saved). ──
  _commitRigs(result, extra = {}) {
    if (!result.ok) return { ...result, stored: false };
    return { ...result, stored: this.update({ rigs: result.rigs, ...extra }) };
  }
  _latestRigs() { return this.latest().rigs || Presets.emptyRigs(); }
  setActiveRig(rigId) { return this._commitRigs(Presets.setActiveRig(this._latestRigs(), rigId)); }
  saveRigPreset(preset, opts) { return this._commitRigs(Presets.saveRigPreset(this._latestRigs(), preset, opts)); }
  duplicateRigPreset(sourceId, opts) { return this._commitRigs(Presets.duplicateRigPreset(this._latestRigs(), sourceId, opts)); }
  renameRigPreset(rigId, name) { return this._commitRigs(Presets.renameRigPreset(this._latestRigs(), rigId, name)); }
  importRigPreset(input) { return this._commitRigs(Presets.importRigPreset(this._latestRigs(), input)); }
  exportRigPreset(rigId) { return Presets.rigPresetFileText(this.doc.rigs, rigId, { now: this.now }); }
  /* Delete a saved rig: its rigState goes too, and plans built for it move to the default rig. */
  deleteRigPreset(rigId) {
    const latest = this.latest();
    const result = Presets.deleteRigPreset(latest.rigs || Presets.emptyRigs(), rigId);
    if (!result.ok) return { ...result, stored: false };
    const extra = {};
    if (latest.rigState && latest.rigState[rigId]) {
      const rs = { ...latest.rigState };
      delete rs[rigId];
      extra.rigState = Object.keys(rs).length ? rs : undefined;
    }
    if (latest.eventsList && latest.eventsList.some(e => e.rigId === rigId)) {
      extra.eventsList = latest.eventsList.map(e => (e.rigId === rigId ? { ...e, rigId: Presets.DEFAULT_RIG_ID } : e));
    }
    return this._commitRigs(result, extra);
  }

  /* Apply a strictly validated backup (migrate.validateBackup().value): only the sections it contains,
     in ONE write, so a restore is never half-applied. A section present with the value undefined is
     removed (the portal then uses its built-in default). A backup without a `rigs` section (every v0/v1
     backup) keeps the current rigs, and its rigState is merged rig by rig into the current rigState. */
  applyBackup(value) {
    const patch = {};
    SECTION_KEYS.forEach(k => { if (Object.prototype.hasOwnProperty.call(value, k)) patch[k] = value[k]; });
    if (patch.rigState && !Object.prototype.hasOwnProperty.call(value, 'rigs')) {
      const current = this.latest().rigState || {};
      patch.rigState = { ...current, ...patch.rigState };
    }
    if (value.activeEventId !== undefined) patch.activeEventId = value.activeEventId;
    else if (value.eventsList) patch.activeEventId = undefined;
    return this.update(patch);
  }

  /* Backup = the same document shape. `live` supplies values in use that may not be stored yet
     (defaults such as the built-in plans), so a backup always captures what the crew sees, including
     edits that could not be saved because storage is full. `live` may
     use the v1 view names; they are exported as rigState of the active rig. */
  exportDocument(live = {}) {
    const out = { schemaVersion: BACKUP_SCHEMA_VERSION, app: BACKUP_APP_ID, stateVersion: STATE_VERSION, appVersion: this.appVersion, exportedAt: this.now() };
    const liveNorm = this.normalizePatch(live, this.doc);
    STORABLE_KEYS.forEach(k => {
      const v = liveNorm[k] !== undefined ? liveNorm[k] : this.doc[k];
      if (v !== undefined) out[k] = clone(v);
    });
    return out;
  }

  /* Call cb(newDoc) when another tab saves the document. Returns an unsubscribe function. */
  onExternalChange(cb, target = (typeof window !== 'undefined' ? window : null)) {
    if (!target) return () => {};
    const handler = e => {
      if (e.key !== STATE_KEY && e.key !== null) return; // null = storage cleared
      this.doc = this._withUnsaved(this.readStored() || {});
      cb(this.doc);
    };
    target.addEventListener('storage', handler);
    return () => target.removeEventListener('storage', handler);
  }
}
