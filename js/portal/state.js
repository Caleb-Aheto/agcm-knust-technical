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

   Several tabs: every save is a three-way merge (merge3 below). BASE is what the caller last read or wrote
   (`seen`, recorded by get() and update()), MINE is what it saves now, THEIRS is the stored copy, re-read
   just before the write. No clocks and no revision numbers:
   • only one side changed something → that change is kept (plans, their fields, cues, crew rows, ticks…);
   • both changed the same field → the last save wins and onConflict() tells the page;
   • one side deleted an item the other edited → the edited item stays, in its original position;
   • two cues LIVE NOW after a merge → the saving tab's cue stays live, the other becomes Done;
   • a restored backup replaces, it is never merged.
   A 'storage' listener tells the page when another tab saved, so it can re-render. localStorage has no
   lock: two tabs writing in the same instant can still lose the first write (docs/ARCHITECTURE.md §6).

   The open plan belongs to the TAB (openPlanId(), kept in sessionStorage so a reload keeps it). The stored
   activeEventId is only the plan opened last on this device: where a new tab starts, and what a backup holds.

   Failed saves (storage full or blocked): the changed sections are remembered in `unsaved`, each with the
   stored value it was based on, and merged onto the stored copy wherever it is read back (latest()). So a
   later save, a rig action, another tab's save or a backup export never falls back to the older stored
   version, and never drops what another tab wrote in between. Every later save retries them.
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
const VIEWS = {
  selectedServiceChannels: { field: 'selectedChannels', toIds: numbersToIds, fromIds: idsToNumbers },
  channelEqOverrides: { field: 'eqOverrides', toIds: keysToIds, fromIds: idsToKeys }
};

// ── Three-way merge ──
const own = (o, k) => (isPlainObject(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const LIST_ID = { eventsList: 'id', cues: 'id', crew: 'roleId', customStrategies: 'id', gearInventory: 'id' };
// A rig preset is only valid as a whole (channels, ports and DCAs refer to each other): never mixed field by field.
const isRigPreset = path => path.length === 3 && path[0] === 'rigs' && path[1] === 'presets';
// Device preferences and "which one is open" change all the time and lose nothing: no notice for those.
const isQuiet = path => path[0] === 'prefs' || path[path.length - 1] === 'activeRigId';

/* base / mine / theirs → the merged value (undefined = deleted). Pushes the path of every field both sides
   changed to `conflicts`; mine wins those. Never mutates its inputs. */
function merge3(base, mine, theirs, path, conflicts) {
  if (same(mine, theirs) || same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (theirs === undefined || theirs === null) return mine; // deleted there, edited here
  if (mine === undefined || mine === null) return theirs;   // deleted here, edited there
  const key = path[path.length - 1];
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [];
    if (key === 'selectedChannels') {
      return theirs.filter(x => mine.includes(x) || !b.includes(x)).concat(mine.filter(x => !theirs.includes(x) && !b.includes(x)));
    }
    const merged = LIST_ID[key] ? mergeList(b, mine, theirs, LIST_ID[key], path, conflicts) : null;
    if (merged) return key === 'cues' ? oneLiveCue(merged, mine, b) : merged;
  } else if (isPlainObject(mine) && isPlainObject(theirs) && !isRigPreset(path)) {
    const out = {};
    new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach(k => {
      const v = merge3(own(base, k), own(mine, k), own(theirs, k), [...path, k], conflicts);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (!isQuiet(path)) conflicts.push(path);
  return mine;
}
/* Lists of items with a stable id. null when an id repeats (such a list cannot be matched item by item). */
function mergeList(base, mine, theirs, idKey, path, conflicts) {
  const [b, m, t] = [base, mine, theirs].map(list => new Map(list.map(x => [x[idKey], x])));
  if (m.size !== mine.length || t.size !== theirs.length) return null;
  const kept = new Map();
  new Set([...t.keys(), ...m.keys()]).forEach(id => {
    const v = merge3(b.get(id), m.get(id), t.get(id), [...path, id], conflicts);
    if (v !== undefined && v !== null) kept.set(id, v);
  });
  return mergeOrder([...b.keys()], [...m.keys()], [...t.keys()], kept).map(id => kept.get(id));
}
/* Order of the merged list: the stored order (ours when we reordered it), with the other side's items put
   back where they belong: an item that already existed after its old neighbour, new items at the end of
   their list stay at the end. */
function mergeOrder(base, mine, theirs, kept) {
  const reordered = !same(mine.filter(id => base.includes(id)), base.filter(id => mine.includes(id)));
  const [lead, rest] = reordered ? [mine, theirs] : [theirs, mine];
  const order = lead.filter(id => kept.has(id));
  let tail = rest.length;
  while (tail > 0 && !base.includes(rest[tail - 1])) tail--;
  rest.forEach((id, i) => {
    if (!kept.has(id) || order.includes(id)) return;
    if (i >= tail) { order.push(id); return; }
    const from = base.includes(id) ? base : rest;
    let at = 0;
    for (let j = from.indexOf(id) - 1; j >= 0 && !at; j--) at = order.indexOf(from[j]) + 1;
    order.splice(at, 0, id);
  });
  return order;
}
/* Two tabs each sent a cue live: the saving tab's cue stays LIVE NOW, any other one is finished. */
function oneLiveCue(cues, mine, base) {
  const isLive = c => c.status === 'LIVE NOW';
  if (cues.filter(isLive).length < 2) return cues;
  const wasLive = id => base.some(c => c.id === id && isLive(c));
  const ours = mine.filter(isLive);
  const keep = ours.find(c => !wasLive(c.id)) || ours[0];
  return keep ? cues.map(c => (isLive(c) && c.id !== keep.id ? { ...c, status: 'Done' } : c)) : cues;
}

const TAB_PLAN_KEY = 'agcm_open_plan_v1'; // sessionStorage: the plan open in this tab

export class PortalState {
  /* storage: window.localStorage (or a test double);
     opts: { appVersion, defaultEvents, now, tabStorage: window.sessionStorage } */
  constructor(storage, opts = {}) {
    this.storage = storage;
    this.st = safeStorage(storage);
    this.appVersion = opts.appVersion || '';
    this.defaultEvents = opts.defaultEvents || [];
    this.now = opts.now || (() => new Date().toISOString());
    this.doc = {};
    this.persisted = true;
    // Sections changed in memory whose last write failed → { base: the stored value they were based on,
    // replace: true for a restored backup (it is written as it is, never merged) }.
    this.unsaved = new Map();
    // What the page last read or wrote, per section: the merge base. A v1 view keeps { rigId, rig, value }.
    this.seen = new Map();
    this.tab = safeStorage(opts.tabStorage);
    this.tabPlanId = this.tab.get(TAB_PLAN_KEY) || '';
    this.statusListeners = new Set();
    this.conflictListeners = new Set();
    this.loadReport = null;
  }

  /* Migrate / upgrade (once) and load. Returns the load report from js/portal/migrate.js. */
  load() {
    const report = loadOrMigrate(this.storage, { appVersion: this.appVersion, defaultEvents: this.defaultEvents, now: this.now });
    this.doc = report.doc;
    this.persisted = report.persisted;
    this.unsaved.clear();
    this.seen.clear();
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

  _viewValue(key) {
    const ids = own(own(this.doc.rigState, this.activeRigId()), VIEWS[key].field);
    return ids === undefined ? undefined : clone(VIEWS[key].fromIds(this.activeRig(), ids));
  }
  has(key) { return (isLegacyView(key) ? this._viewValue(key) : this.doc[key]) !== undefined; }
  /* A copy of one section, or `fallback`. What is returned becomes the merge base of the caller's next save,
     so pass the built-in default as the fallback: the default the crew saw is what their edit is based on. */
  get(key, fallback) {
    const saved = isLegacyView(key) ? this._viewValue(key) : clone(this.doc[key]);
    const value = saved === undefined ? fallback : saved;
    if (isLegacyView(key)) {
      const rig = this.activeRig();
      this.seen.set(key, { rigId: this.activeRigId(), rig, value: value ? VIEWS[key].toIds(rig, value) : undefined });
    } else this.seen.set(key, clone(value));
    return value;
  }
  getPref(name, fallback) {
    const p = this.doc.prefs;
    return p && p[name] !== undefined ? p[name] : fallback;
  }

  // ── The plan open in this tab ──
  /* Its id, always one of `plans`. A new tab starts on the plan opened last on this device; when the open
     plan is gone (another tab deleted it) the first plan opens. */
  openPlanId(plans = this.doc.eventsList || this.defaultEvents) {
    const exists = id => plans.some(e => e.id === id);
    if (!exists(this.tabPlanId)) {
      const last = this.doc.activeEventId;
      this._setTabPlan(!this.tabPlanId && exists(last) ? last : (plans[0] || {}).id);
    }
    return this.tabPlanId;
  }
  _setTabPlan(id) {
    this.tabPlanId = id || '';
    if (this.tabPlanId) this.tab.set(TAB_PLAN_KEY, this.tabPlanId); else this.tab.remove(TAB_PLAN_KEY);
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

  /* The stored document with this tab's unsaved sections merged onto it. Returns { doc, conflicts }. */
  _withUnsaved(stored) {
    const conflicts = [];
    if (!stored) return { doc: this.doc, conflicts };
    const doc = { ...stored };
    this.unsaved.forEach(({ base, replace }, k) => {
      const v = replace ? this.doc[k] : merge3(base, this.doc[k], stored[k], [k], conflicts);
      if (v === undefined) delete doc[k]; else doc[k] = v;
    });
    if (this.unsaved.size) this._tidy(doc, stored);
    return { doc, conflicts };
  }
  /* this.doc now contains everything in `stored`: from here on that is what the unsaved sections are based on. */
  _rebaseUnsaved(stored) {
    this.unsaved.forEach((p, k) => { if (stored && stored[k] !== undefined) p.base = stored[k]; });
  }
  /* What every change starts from: the latest stored copy plus anything here that could not be saved. */
  latest(stored = this.readStored()) { return this._withUnsaved(stored).doc; }

  /* Keep a merged document consistent (replaces sections, never mutates them): patch selections in channel
     order, no empty rigState, and no open plan or ticks for a plan that is gone. A plan that `theirs` had
     deleted but the merge kept gets back the ticks this tab still holds. */
  _tidy(doc, theirs = null) {
    if (doc.rigState && !same(doc.rigState, theirs && theirs.rigState)) {
      const entries = Object.entries(doc.rigState).map(([rigId, entry]) => {
        if (!entry.selectedChannels || !Presets.getRigPreset(doc.rigs, rigId)) return [rigId, entry];
        const order = this.rigFor(rigId, doc).channels.map(c => c.id);
        return [rigId, { ...entry, selectedChannels: order.filter(id => entry.selectedChannels.includes(id)) }];
      }).filter(([, entry]) => Object.keys(entry).length);
      if (entries.length) doc.rigState = Object.fromEntries(entries); else delete doc.rigState;
    }
    const plans = doc.eventsList || this.defaultEvents;
    if (!plans.length) return;
    const ids = plans.map(e => e.id);
    if (doc.activeEventId !== undefined && !ids.includes(doc.activeEventId)) delete doc.activeEventId;
    const held = this.seen.get('planChecks');
    if (theirs && theirs.eventsList) {
      ids.filter(id => !theirs.eventsList.some(e => e.id === id) && own(held, id) && !own(doc.planChecks, id))
        .forEach(id => { doc.planChecks = { ...doc.planChecks, [id]: held[id] }; });
    }
    if (doc.planChecks) doc.planChecks = Object.fromEntries(Object.entries(doc.planChecks).filter(([id]) => ids.includes(id)));
  }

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

  /* cb([{ path, plan }]) runs when this tab and another one changed the same field and this tab's value was
     kept. path: [section, …ids, field]; plan: the plan's name for a plan field. Returns an unsubscribe function. */
  onConflict(cb) {
    this.conflictListeners.add(cb);
    return () => this.conflictListeners.delete(cb);
  }
  _tellConflicts(paths) {
    if (!paths.length) return;
    const plans = this.doc.eventsList || [];
    const list = paths.map(path => ({ path, plan: path[0] === 'eventsList' ? (plans.find(e => e.id === path[1]) || {}).name || '' : '' }));
    this.conflictListeners.forEach(cb => cb(list));
  }

  /* Turn a patch from the portal into stored sections: v1 view names → rigState of the rig they were read
     for, eventsList normalized (cue ids, crew roleIds, rigId filled in). Returns, per section, mine and the
     base it is merged against, and what to remember as seen. `from`: the document the patch was built from. */
  _normalize(patch, current, from = null) {
    const rigs = patch.rigs !== undefined ? patch.rigs : current.rigs;
    const mine = {}, base = {}, seen = new Map();
    Object.keys(patch).filter(k => !isLegacyView(k)).forEach(k => {
      mine[k] = patch[k];
      base[k] = from ? from[k] : (this.seen.has(k) ? this.seen.get(k) : this.doc[k]);
      if (k === 'eventsList') {
        // The base is checked against the rigs before this change: deleting a rig moves its plans.
        if (mine[k] !== undefined) mine[k] = sanitizeSection(k, mine[k], { rigs }).value;
        if (base[k] !== undefined) base[k] = sanitizeSection(k, base[k], { rigs: current.rigs }).value;
      }
      seen.set(k, clone(mine[k]));
    });
    const views = LEGACY_VIEW_KEYS.filter(k => k in patch);
    if (views.length) {
      mine.rigState = clone('rigState' in mine ? mine.rigState : current.rigState) || {};
      base.rigState = clone('rigState' in base ? base.rigState : current.rigState) || {};
      const put = (o, rigId, field, v) => { o[rigId] = { ...o[rigId], [field]: v }; if (v === undefined) delete o[rigId][field]; };
      views.forEach(k => {
        const { field, toIds } = VIEWS[k];
        const last = this.seen.get(k);
        const known = !!last && Presets.getRigPreset(rigs, last.rigId) !== null;
        const rigId = known ? last.rigId : Presets.activeRigId(rigs);
        const rig = known ? last.rig : Presets.derivedRigFor(rigs, rigId);
        const value = patch[k] === undefined ? undefined : toIds(rig, patch[k]);
        put(mine.rigState, rigId, field, value);
        put(base.rigState, rigId, field, known ? last.value : own(own(this.doc.rigState, rigId), field));
        seen.set(k, { rigId, rig, value: clone(value) });
      });
    }
    return { mine, base, seen };
  }

  /* Change some sections. patch: { section: value | undefined (undefined removes it) }, merged into the
     latest stored copy (see the top of this file). activeEventId also becomes the plan open in this tab.
     Returns true when stored; when the write fails the change stays in memory, is listed in `unsaved` and is
     retried by the next save. */
  update(patch) {
    Object.keys(patch).forEach(k => { if (!STORABLE_KEYS.has(k) && !isLegacyView(k)) throw new Error('Unknown PortalState section: ' + k); });
    if (patch.activeEventId) this._setTabPlan(patch.activeEventId);
    return this._save(patch);
  }
  _save(patch, { from = null, replace = false } = {}) {
    const stored = this.readStored();
    const { doc: current, conflicts } = this._withUnsaved(stored);
    const { mine, base, seen } = this._normalize(patch, current, from);
    const next = { ...current };
    Object.keys(mine).forEach(k => {
      const v = replace || k === 'activeEventId' ? mine[k] : merge3(base[k], mine[k], current[k], [k], conflicts);
      if (v === undefined) delete next[k];
      else next[k] = clone(v);
    });
    // Keep sections we have in memory that never reached storage (e.g. storage was full earlier).
    if (!this.persisted) Object.keys(this.doc).forEach(k => { if (next[k] === undefined && !(k in mine)) next[k] = this.doc[k]; });
    this._tidy(next, current);
    // The page still holds what it saved, not the merged result, until it reads the section again.
    if (!from && !replace) seen.forEach((v, k) => this.seen.set(k, v));
    // Nothing changed? Skip the write. Re-renders (another tab saved, a restore) call the same setters,
    // and an unchanged write would still fire 'storage' in other tabs and ping-pong between them.
    const changed = [...STORABLE_KEYS].filter(k => !same(current[k], next[k]));
    if (!changed.length && !this.unsaved.size && (stored || this.persisted)) {
      if (stored) this.doc = stored;
      return this.persisted;
    }
    this.doc = next;
    // An unsaved edit was undone, so memory matches the stored copy again: nothing is left to write.
    const settled = this.unsaved.size > 0 && stored && [...STORABLE_KEYS].every(k => same(next[k], stored[k]));
    const ok = settled || writeDoc(this.st, next, this.appVersion, this.now);
    if (ok) this.unsaved.clear();
    else {
      this._rebaseUnsaved(stored);
      changed.forEach(k => {
        const pending = this.unsaved.get(k) || { base: stored && stored[k] !== undefined ? stored[k] : clone(base[k]), replace: false };
        if (replace && k in mine) pending.replace = true;
        this.unsaved.set(k, pending);
      });
    }
    this._tellConflicts(conflicts);
    return this._setPersisted(ok);
  }
  set(key, value) { return this.update({ [key]: value }); }
  setPref(name, value) {
    const from = this.latest();
    return this._save({ prefs: { ...from.prefs, [name]: value } }, { from });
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
    return this._save({ rigState: clean && Object.keys(clean).length ? clean : undefined }, { from: latest });
  }

  // ── Rigs (write). Each returns the js/rig/presets.js result plus `stored` (true when saved). ──
  /* act(rigs) → a presets.js result, applied to the latest rigs. */
  _changeRigs(act, extra = () => ({})) {
    const from = this.latest();
    const result = act(from.rigs || Presets.emptyRigs());
    if (!result.ok) return { ...result, stored: false };
    const stored = this._save({ rigs: result.rigs, ...extra(from) }, { from });
    // Channel numbers may mean something else now: the page reads its rig's channels again.
    LEGACY_VIEW_KEYS.forEach(k => this.seen.delete(k));
    return { ...result, stored };
  }
  setActiveRig(rigId) { return this._changeRigs(rigs => Presets.setActiveRig(rigs, rigId)); }
  saveRigPreset(preset, opts) { return this._changeRigs(rigs => Presets.saveRigPreset(rigs, preset, opts)); }
  duplicateRigPreset(sourceId, opts) { return this._changeRigs(rigs => Presets.duplicateRigPreset(rigs, sourceId, opts)); }
  renameRigPreset(rigId, name) { return this._changeRigs(rigs => Presets.renameRigPreset(rigs, rigId, name)); }
  importRigPreset(input) { return this._changeRigs(rigs => Presets.importRigPreset(rigs, input)); }
  exportRigPreset(rigId) { return Presets.rigPresetFileText(this.doc.rigs, rigId, { now: this.now }); }
  /* Delete a saved rig: its rigState goes too, and plans built for it move to the default rig. */
  deleteRigPreset(rigId) {
    return this._changeRigs(rigs => Presets.deleteRigPreset(rigs, rigId), latest => {
      const extra = {};
      if (latest.rigState && latest.rigState[rigId]) {
        const rs = { ...latest.rigState };
        delete rs[rigId];
        extra.rigState = Object.keys(rs).length ? rs : undefined;
      }
      if (latest.eventsList && latest.eventsList.some(e => e.rigId === rigId)) {
        extra.eventsList = latest.eventsList.map(e => (e.rigId === rigId ? { ...e, rigId: Presets.DEFAULT_RIG_ID } : e));
      }
      return extra;
    });
  }

  /* Apply a strictly validated backup (migrate.validateBackup().value): only the sections it contains,
     in ONE write, so a restore is never half-applied. They REPLACE the current ones (never merged, also when
     the write has to be retried) and this tab opens the backup's plan. A section present with the value undefined is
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
    this.seen.clear(); // the page reads everything again
    if ('activeEventId' in patch) this._setTabPlan(patch.activeEventId);
    return this._save(patch, { replace: true });
  }

  /* Backup = the same document shape. `live` supplies values in use that may not be stored yet
     (defaults such as the built-in plans), so a backup always captures what the crew sees, including
     edits that could not be saved because storage is full. It is merged like a save, so a refresh still
     waiting for a text field never leaves another tab's edit out. `live` may use the v1 view names; they are
     exported as rigState of the active rig. */
  exportDocument(live = {}) {
    const out = { schemaVersion: BACKUP_SCHEMA_VERSION, app: BACKUP_APP_ID, stateVersion: STATE_VERSION, appVersion: this.appVersion, exportedAt: this.now() };
    const shown = Object.fromEntries(Object.entries(live).filter(([, v]) => v !== undefined));
    const { mine, base } = this._normalize(shown, this.doc);
    const doc = { ...this.doc };
    Object.keys(mine).forEach(k => {
      doc[k] = doc[k] === undefined || k === 'activeEventId' ? mine[k] : merge3(base[k], mine[k], doc[k], [k], []);
    });
    this._tidy(doc);
    STORABLE_KEYS.forEach(k => { if (doc[k] !== undefined) out[k] = clone(doc[k]); });
    return out;
  }

  /* Call cb(newDoc) when another tab saves the document. Returns an unsubscribe function. */
  onExternalChange(cb, target = (typeof window !== 'undefined' ? window : null)) {
    if (!target) return () => {};
    const handler = e => {
      if (e.key !== STATE_KEY && e.key !== null) return; // null = storage cleared
      const stored = this.readStored() || {};
      const { doc, conflicts } = this._withUnsaved(stored);
      this.doc = doc;
      this._rebaseUnsaved(stored);
      this._tellConflicts(conflicts);
      cb(this.doc);
    };
    target.addEventListener('storage', handler);
    return () => target.removeEventListener('storage', handler);
  }
}
