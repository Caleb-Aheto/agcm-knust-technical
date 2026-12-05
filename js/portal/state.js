/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/state.js
   PortalState: ONE versioned document under localStorage "agcm_portal_state", in the same validated
   shape as a JSON backup (js/portal/schema.js). Replaces ~24 separate keys (see js/portal/migrate.js).

   Kept OUT of PortalState on purpose:
   • agcm_theme            — js/theme-init.js reads it synchronously before first paint.
   • agcm_portal_auth_v1   — the privacy-screen session; must never be exported or restored.
   • agcm_sanitize_backup_v1 / agcm_legacy_backup_v1 — safety copies.

   Several tabs: every save re-reads the stored document and replaces only the section(s) it changed,
   so two open tabs never overwrite each other's other sections. A 'storage' listener tells the page
   when another tab saved, so it can re-render.
   No DOM access (tested under Node).
   ========================================================= */
import { SECTION_KEYS, BACKUP_APP_ID, BACKUP_SCHEMA_VERSION, sanitizeDocument, isPlainObject } from './schema.js';
import { STATE_KEY, STATE_VERSION, loadOrMigrate, safeStorage, writeDoc } from './migrate.js';

const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const STORABLE_KEYS = new Set([...SECTION_KEYS, 'activeEventId']);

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
    this.loadReport = null;
  }

  /* Migrate (once) and load. Returns the load report from js/portal/migrate.js. */
  load() {
    const report = loadOrMigrate(this.storage, { appVersion: this.appVersion, defaultEvents: this.defaultEvents, now: this.now });
    this.doc = report.doc;
    this.persisted = report.persisted;
    this.loadReport = report;
    return report;
  }

  has(key) { return this.doc[key] !== undefined; }
  get(key, fallback) { return this.doc[key] === undefined ? fallback : clone(this.doc[key]); }
  getPref(name, fallback) {
    const p = this.doc.prefs;
    return p && p[name] !== undefined ? p[name] : fallback;
  }

  /* Latest stored document (another tab may have saved since we loaded). Lenient-cleaned. */
  readStored() {
    const raw = this.st.get(STATE_KEY);
    if (!raw) return null;
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return null; }
    if (!isPlainObject(parsed) || !Number.isInteger(parsed.stateVersion)) return null;
    return sanitizeDocument(parsed, { defaultEvents: this.defaultEvents }).doc;
  }

  /* Change some sections. patch: { section: value | undefined (undefined removes it) }.
     Only these sections are replaced in the latest stored copy. Returns true when stored. */
  update(patch) {
    Object.keys(patch).forEach(k => { if (!STORABLE_KEYS.has(k)) throw new Error('Unknown PortalState section: ' + k); });
    const stored = this.readStored();
    const base = stored || this.doc;
    // Nothing changed? Skip the write. Re-renders (another tab saved, a restore) call the same setters,
    // and an unchanged write would still fire 'storage' in other tabs and ping-pong between them.
    const unchanged = Object.entries(patch).every(([k, v]) => JSON.stringify(base[k] ?? null) === JSON.stringify(v ?? null));
    if (unchanged && (stored || this.persisted)) {
      if (stored) this.doc = stored;
      return this.persisted;
    }
    const next = { ...base };
    Object.entries(patch).forEach(([k, v]) => {
      if (v === undefined) delete next[k];
      else next[k] = clone(v);
    });
    // Keep sections we have in memory that never reached storage (e.g. storage was full earlier).
    if (!this.persisted) Object.keys(this.doc).forEach(k => { if (next[k] === undefined && !(k in patch)) next[k] = this.doc[k]; });
    this.doc = next;
    this.persisted = writeDoc(this.st, next, this.appVersion, this.now);
    return this.persisted;
  }
  set(key, value) { return this.update({ [key]: value }); }
  setPref(name, value) {
    const prefs = { ...(this.readStored()?.prefs || this.doc.prefs || {}) };
    prefs[name] = value;
    return this.update({ prefs });
  }

  /* Apply a strictly validated backup (schema.validateBackup().value): only the sections it contains,
     in ONE write, so a restore is never half-applied. A section present with the value undefined is
     removed (the portal then uses its built-in default). */
  applyBackup(value) {
    const patch = {};
    SECTION_KEYS.forEach(k => { if (Object.prototype.hasOwnProperty.call(value, k)) patch[k] = value[k]; });
    if (value.activeEventId !== undefined) patch.activeEventId = value.activeEventId;
    else if (value.eventsList) patch.activeEventId = undefined;
    return this.update(patch);
  }

  /* Backup = the same document shape. `live` supplies values in use that may not be stored yet
     (defaults such as the built-in plans), so a backup always captures what the crew sees. */
  exportDocument(live = {}) {
    const out = { schemaVersion: BACKUP_SCHEMA_VERSION, app: BACKUP_APP_ID, stateVersion: STATE_VERSION, appVersion: this.appVersion, exportedAt: this.now() };
    STORABLE_KEYS.forEach(k => {
      const v = live[k] !== undefined ? live[k] : this.doc[k];
      if (v !== undefined) out[k] = clone(v);
    });
    return out;
  }

  /* Call cb(newDoc) when another tab saves the document. Returns an unsubscribe function. */
  onExternalChange(cb, target = (typeof window !== 'undefined' ? window : null)) {
    if (!target) return () => {};
    const handler = e => {
      if (e.key !== STATE_KEY && e.key !== null) return; // null = storage cleared
      this.doc = this.readStored() || {};
      cb(this.doc);
    };
    target.addEventListener('storage', handler);
    return () => target.removeEventListener('storage', handler);
  }
}
