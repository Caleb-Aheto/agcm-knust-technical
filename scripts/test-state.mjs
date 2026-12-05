#!/usr/bin/env node
/* =========================================================
   AGCM - KNUST PortalState tests (developer-only; not deployed). No dependencies: node:test + node:assert.
   Usage:  node scripts/test-state.mjs
   Covers the one-time migration from the pre-v1.9 localStorage keys (zero data loss, idempotency,
   full/blocked storage, stale keys from an old tab, unreadable documents), multi-tab saves, and
   restoring old JSON backups (legacy v0 and v1) plus the new export round-trip.
   ========================================================= */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PortalState } from '../js/portal/state.js';
import { loadOrMigrate, STATE_KEY, LEGACY_BACKUP_KEY, LEGACY_JSON_KEYS, LEGACY_PREF_KEYS } from '../js/portal/migrate.js';
import { validateBackup, BACKUP_APP_ID } from '../js/portal/schema.js';
import { DEFAULT_EVENTS } from '../data/content/defaults.js';
import { CHECKLIST_PHASES } from '../data/content/checklists.js';

/* localStorage double: optional quota (characters), failure injection and write log. */
class FakeStorage {
  constructor(entries = {}, { quota = Infinity, failSet = null, mangle = null, blocked = false } = {}) {
    this.map = new Map(Object.entries(entries));
    Object.assign(this, { quota, failSet, mangle, blocked, writes: [] });
  }
  _guard() { if (this.blocked) throw new Error('SecurityError: storage blocked'); }
  get length() { this._guard(); return this.map.size; }
  key(i) { this._guard(); return [...this.map.keys()][i] ?? null; }
  getItem(k) { this._guard(); return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    this._guard();
    v = String(v);
    if (this.failSet && this.failSet(k, v)) throw new Error('QuotaExceededError');
    const used = [...this.map].reduce((n, [kk, vv]) => n + (kk === k ? 0 : kk.length + vv.length), 0);
    if (used + k.length + v.length > this.quota) throw new Error('QuotaExceededError');
    this.writes.push(k);
    this.map.set(k, this.mangle ? this.mangle(k, v) : v);
  }
  removeItem(k) { this._guard(); this.map.delete(k); }
  json(k) { return JSON.parse(this.getItem(k)); }
}

const now = () => '2026-12-05T10:00:00.000Z';
const opts = { appVersion: 'test', defaultEvents: DEFAULT_EVENTS, now };
const FIRST_CHECK_ID = CHECKLIST_PHASES[0].items[0].id;

const customEvents = [
  { id: 'ev_custom', name: 'Youth Night', type: 'Special Event', venue: 'Great Hall', time: '7pm', notes: 'Bring spare XLRs',
    crew: [{ role: 'FOH', person: 'Ama' }], cues: [{ time: '7:00', seg: 'Opening', lead: 'MC', audio: 'Ch 16', media: '-', status: 'LIVE NOW' }] },
  DEFAULT_EVENTS[1]
];
/* Every pre-v1.9 key a real browser may hold. */
function legacyKeys() {
  return {
    agcm_events_v4: JSON.stringify(customEvents),
    agcm_active_ev_v4: 'ev_custom',
    sdu_checked_v35: JSON.stringify({ [FIRST_CHECK_ID]: true, p2_1: false }),
    agcm_rec_checked_v1: JSON.stringify({ rec_1: true }),
    sdu_custom_strats_v35: JSON.stringify([{ id: 'cust_1', cat: 'VOCALS', title: 'My trick', body: 'Cut 300 Hz' }]),
    sdu_gear_v35: JSON.stringify([{ id: 'MIC-1', name: 'Spare SM58', role: 'Spare', note: '', status: 'Needs Attention' }]),
    agcm_sel_ch_v6: JSON.stringify([1, 3, 16, 17]),
    agcm_eq_overrides_v1: JSON.stringify({ lv: { hpf: 90, gains: [1, -2, 3, 0], freqs: [200, 800, 3000, 9000], qs: [1, 2, 1.5, 0.7] } }),
    agcm_mastering_v1: JSON.stringify({ drive: 3, comp: 2, width: 110, ceil: -1 }),
    agcm_calc_v1: JSON.stringify({ dist: 18.5, temp: 30, xover: 90, bpm: 72 }),
    agcm_rec_calc_v1: JSON.stringify({ tracks: 24, mins: 120, sr: 48000, bits: 24 }),
    agcm_portal_view_v1: 'patch',
    sdu_active_ch: 'lv',
    agcm_eq_ghost_v1: 'false',
    agcm_chk_filter_v1: 'SDU',
    agcm_matrix_filter_v1: 'MID',
    agcm_ba_key_v1: 'kick',
    agcm_audition_preset_v1: 'sermon',
    agcm_active_role_v1: '2',
    agcm_note_techhead: 'Check the amp rack fans',
    agcm_note_time_techhead: '09:15',
    'note-gensec': 'Old-prefix minutes',
    'note-time-gensec': '08:00',
    'note-console': 'older copy (agcm_ wins)',
    agcm_note_console: 'newer copy',
    // Not legacy: must never be touched by the migration.
    agcm_theme: 'booth',
    agcm_portal_auth_v1: JSON.stringify({ hash: 'x', exp: 1 }),
    unrelated_key: 'keep me'
  };
}
const legacyOnly = store => [...store.map.keys()].filter(k => k in LEGACY_JSON_KEYS || k in LEGACY_PREF_KEYS || /^(agcm_note_|note-)/.test(k) || k === 'agcm_active_ev_v4' || k === 'agcm_active_role_v1');

test('fresh device: nothing migrated, nothing written', () => {
  const st = new FakeStorage();
  const r = loadOrMigrate(st, opts);
  assert.deepEqual(r.doc, {});
  assert.equal(r.migrated, false);
  assert.equal(r.persisted, true);
  assert.deepEqual(st.writes, []);
});

test('full legacy set migrates with zero data loss and backs up every raw key first', () => {
  const raw = legacyKeys();
  const st = new FakeStorage(raw);
  const r = loadOrMigrate(st, opts);
  assert.equal(r.migrated, true);
  assert.equal(r.persisted, true);
  const doc = st.json(STATE_KEY);
  assert.equal(doc.stateVersion, 1);
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.app, BACKUP_APP_ID);
  assert.deepEqual(doc.eventsList, customEvents);
  assert.equal(doc.activeEventId, 'ev_custom');
  assert.deepEqual(doc.checkedItems, JSON.parse(raw.sdu_checked_v35));
  assert.deepEqual(doc.recCheckedItems, { rec_1: true });
  assert.deepEqual(doc.customStrategies, JSON.parse(raw.sdu_custom_strats_v35));
  assert.deepEqual(doc.gearInventory, JSON.parse(raw.sdu_gear_v35));
  assert.deepEqual(doc.selectedServiceChannels, [1, 3, 16, 17]);
  assert.deepEqual(doc.channelEqOverrides, JSON.parse(raw.agcm_eq_overrides_v1));
  assert.deepEqual(doc.masteringState, JSON.parse(raw.agcm_mastering_v1));
  assert.deepEqual(doc.calcState, JSON.parse(raw.agcm_calc_v1));
  assert.deepEqual(doc.recCalcState, JSON.parse(raw.agcm_rec_calc_v1));
  assert.deepEqual(doc.prefs, { view: 'patch', activeChannel: 'lv', eqGhost: false, checklistFilter: 'CRITICAL', matrixFilter: 'MID', beforeAfterKey: 'kick', auditionPreset: 'sermon' });
  assert.deepEqual(doc.handoverNotes, {
    techhead: { text: 'Check the amp rack fans', savedAt: '09:15' },
    gensec: { text: 'Old-prefix minutes', savedAt: '08:00' },
    console: { text: 'newer copy', savedAt: '' }
  });
  // Old keys are gone, raw copies are in the backup, unrelated keys untouched.
  assert.deepEqual(legacyOnly(st), []);
  const bak = st.json(LEGACY_BACKUP_KEY);
  assert.equal(bak.entries.length, 1);
  assert.equal(bak.entries[0].reason, 'migration');
  for (const k of Object.keys(raw)) {
    if (['agcm_theme', 'agcm_portal_auth_v1', 'unrelated_key'].includes(k)) {
      assert.equal(st.getItem(k), raw[k], k + ' untouched');
      assert.equal(bak.entries[0].keys[k], undefined, k + ' not in the backup');
    } else {
      assert.equal(bak.entries[0].keys[k], raw[k], k + ' backed up raw');
    }
  }
  // Backup was written before the document.
  assert.ok(st.writes.indexOf(LEGACY_BACKUP_KEY) < st.writes.indexOf(STATE_KEY));
});

test('migration is idempotent: a second load writes nothing', () => {
  const st = new FakeStorage(legacyKeys());
  const first = loadOrMigrate(st, opts);
  const docText = st.getItem(STATE_KEY);
  const bakText = st.getItem(LEGACY_BACKUP_KEY);
  st.writes = [];
  const second = loadOrMigrate(st, opts);
  assert.equal(second.migrated, false);
  assert.deepEqual(second.doc, first.doc);
  assert.deepEqual(st.writes, []);
  assert.equal(st.getItem(STATE_KEY), docText);
  assert.equal(st.getItem(LEGACY_BACKUP_KEY), bakText);
});

test('corrupt or invalid legacy values: valid sections kept, raw kept in the backup', () => {
  const raw = legacyKeys();
  raw.sdu_gear_v35 = '{not json';
  raw.agcm_sel_ch_v6 = JSON.stringify([1, 18, 'x', 17]); // 18 = open slot behind a dead port
  raw.agcm_events_v4 = JSON.stringify([{ id: 'ok_1', name: '', cues: [{ seg: 'Cue', status: 'Weird' }] }, { id: 'bad id!', name: 'x' }]);
  const st = new FakeStorage(raw);
  const r = loadOrMigrate(st, opts);
  const doc = st.json(STATE_KEY);
  assert.equal(doc.gearInventory, undefined, 'unreadable gear falls back to defaults');
  assert.deepEqual(doc.selectedServiceChannels, [1, 17]);
  assert.equal(doc.eventsList.length, 1);
  assert.equal(doc.eventsList[0].name, 'Untitled plan');
  assert.equal(doc.eventsList[0].cues[0].status, 'Upcoming');
  assert.equal(doc.activeEventId, undefined, 'active plan no longer exists');
  assert.deepEqual(doc.checkedItems, JSON.parse(raw.sdu_checked_v35), 'other sections untouched');
  assert.ok(r.issues.length > 0);
  const keys = st.json(LEGACY_BACKUP_KEY).entries[0].keys;
  assert.equal(keys.sdu_gear_v35, '{not json');
  assert.equal(keys.agcm_sel_ch_v6, raw.agcm_sel_ch_v6);
  assert.equal(keys.agcm_events_v4, raw.agcm_events_v4);
});

test('storage full before the backup can be written: nothing removed, runs from memory, retries next load', () => {
  const raw = legacyKeys();
  const st = new FakeStorage(raw, { failSet: k => k === LEGACY_BACKUP_KEY });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.persisted, false);
  assert.deepEqual(r.doc.eventsList, customEvents, 'migrated copy available in memory');
  assert.equal(st.getItem(STATE_KEY), null);
  for (const k of Object.keys(raw)) assert.equal(st.getItem(k), raw[k], k + ' still there');
  st.failSet = null;
  const again = loadOrMigrate(st, opts);
  assert.equal(again.migrated, true);
  assert.equal(again.persisted, true);
  assert.deepEqual(legacyOnly(st), []);
});

test('document write fails after the backup: old keys kept, no half-written document, retry succeeds without duplicate backup', () => {
  const raw = legacyKeys();
  const st = new FakeStorage(raw, { failSet: k => k === STATE_KEY });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.persisted, false);
  assert.equal(st.getItem(STATE_KEY), null);
  for (const k of Object.keys(raw)) assert.equal(st.getItem(k), raw[k]);
  st.failSet = null;
  loadOrMigrate(st, opts);
  assert.deepEqual(legacyOnly(st), []);
  assert.equal(st.json(LEGACY_BACKUP_KEY).entries.length, 1, 'same raw content is not backed up twice');
});

test('read-back mismatch is treated as a failed write', () => {
  const raw = legacyKeys();
  const st = new FakeStorage(raw, { mangle: (k, v) => (k === STATE_KEY ? v.slice(0, -5) : v) });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.persisted, false);
  assert.equal(st.getItem(STATE_KEY), null, 'mangled document removed');
  assert.equal(st.getItem('agcm_events_v4'), raw.agcm_events_v4);
});

test('quota too small for backup + document: old keys are never removed', () => {
  const raw = legacyKeys();
  const size = Object.entries(raw).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const st = new FakeStorage(raw, { quota: size + 500 });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.persisted, false);
  for (const k of Object.keys(raw)) assert.equal(st.getItem(k), raw[k]);
});

test('old keys reappearing after migration (old-version tab) are backed up, never merged', () => {
  const st = new FakeStorage(legacyKeys());
  loadOrMigrate(st, opts);
  const docBefore = st.json(STATE_KEY);
  const staleEvents = JSON.stringify([{ id: 'ev_old_tab', name: 'Edited in old tab', crew: [], cues: [] }]);
  st.setItem('agcm_events_v4', staleEvents);
  st.setItem('sdu_checked_v35', '{}');
  const r = loadOrMigrate(st, opts);
  assert.deepEqual(r.staleKeys.sort(), ['agcm_events_v4', 'sdu_checked_v35']);
  assert.deepEqual(st.json(STATE_KEY).eventsList, docBefore.eventsList, 'document unchanged');
  assert.deepEqual(legacyOnly(st), []);
  const bak = st.json(LEGACY_BACKUP_KEY);
  assert.equal(bak.entries.length, 2);
  assert.equal(bak.entries[1].reason, 'old-keys-after-migration');
  assert.equal(bak.entries[1].keys.agcm_events_v4, staleEvents);
});

test('unreadable document: copy kept, rebuilt from old keys', () => {
  const raw = { ...legacyKeys(), [STATE_KEY]: '{"stateVersion": 1, broken' };
  const st = new FakeStorage(raw);
  const r = loadOrMigrate(st, opts);
  assert.equal(r.migrated, true);
  assert.deepEqual(st.json(STATE_KEY).eventsList, customEvents);
  const bak = st.json(LEGACY_BACKUP_KEY);
  assert.equal(bak.entries[0].reason, 'unreadable-portal-state');
  assert.equal(bak.entries[0].keys[STATE_KEY], raw[STATE_KEY]);
});

test('invalid fields in a stored document are dropped; the original is kept once', () => {
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ stateVersion: 1, checkedItems: { [FIRST_CHECK_ID]: true, p2_1: 'yes' }, prefs: { view: 'nope', matrixFilter: 'LOW' } }) });
  const r = loadOrMigrate(st, opts);
  assert.deepEqual(r.doc.checkedItems, { [FIRST_CHECK_ID]: true });
  assert.deepEqual(r.doc.prefs, { matrixFilter: 'LOW' });
  assert.ok(JSON.parse(st.getItem('agcm_sanitize_backup_v1'))[STATE_KEY].includes('"yes"'));
});

test('blocked storage: the portal still loads (memory only)', () => {
  const st = new FakeStorage(legacyKeys(), { blocked: true });
  const ps = new PortalState(st, opts);
  const r = ps.load();
  assert.deepEqual(r.doc, {});
  assert.equal(ps.set('checkedItems', { [FIRST_CHECK_ID]: true }), false);
  assert.deepEqual(ps.get('checkedItems'), { [FIRST_CHECK_ID]: true });
  assert.equal(new PortalState(null, opts).load().persisted, true);
});

test('two tabs: each save replaces only its own section', () => {
  const st = new FakeStorage();
  const tabA = new PortalState(st, opts); tabA.load();
  const tabB = new PortalState(st, opts); tabB.load();
  tabA.set('checkedItems', { [FIRST_CHECK_ID]: true });
  tabB.set('eventsList', customEvents); // tabB never saw tabA's change in memory
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.checkedItems, { [FIRST_CHECK_ID]: true });
  assert.deepEqual(doc.eventsList, customEvents);
  tabA.setPref('view', 'patch');
  tabB.setPref('matrixFilter', 'LOW');
  assert.deepEqual(st.json(STATE_KEY).prefs, { view: 'patch', matrixFilter: 'LOW' });
});

test('unchanged saves are skipped (no storage event ping-pong between tabs)', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.set('checkedItems', { [FIRST_CHECK_ID]: true });
  ps.setPref('view', 'channels');
  st.writes = [];
  ps.set('checkedItems', { [FIRST_CHECK_ID]: true });
  ps.setPref('view', 'channels');
  assert.deepEqual(st.writes, []);
});

test('restore: legacy v0 backup (no schemaVersion)', () => {
  const v0 = JSON.stringify({ eventsList: customEvents, activeEventId: 'ev_custom', checkedItems: { [FIRST_CHECK_ID]: true },
    customStrategies: null, gearInventory: [], handoverNotes: { techhead: { text: 'note', savedAt: '1' } } });
  const r = validateBackup(v0);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.equal(r.legacy, true);
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.set('gearInventory', [{ id: 'G', name: 'Old', role: '', note: '', status: 'Healthy' }]);
  const v = { ...r.value, gearInventory: undefined }; // the portal maps an empty gear list to "use defaults"
  assert.equal(ps.applyBackup(v), true);
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.eventsList, customEvents);
  assert.equal(doc.activeEventId, 'ev_custom');
  assert.equal(doc.gearInventory, undefined);
  assert.deepEqual(doc.handoverNotes, { techhead: { text: 'note', savedAt: '1' } });
});

test('restore: v1 backup exported by the v1.8 portal', () => {
  const v1 = JSON.stringify({ schemaVersion: 1, app: BACKUP_APP_ID, exportedAt: '2026-11-30T08:00:00.000Z',
    eventsList: customEvents, activeEventId: 'ev_custom', checkedItems: {}, recCheckedItems: { rec_2: true },
    customStrategies: [], gearInventory: JSON.parse(legacyKeys().sdu_gear_v35), selectedServiceChannels: [1, 2, 3],
    channelEqOverrides: {}, masteringState: null, calcState: { dist: 3.2, temp: 28, xover: 90, bpm: null }, handoverNotes: {} });
  const r = validateBackup(v1);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.equal(r.legacy, false);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.value.calcState, { dist: 3.2, temp: 28, xover: 90 });
});

test('restore: new export round-trips; prefs alone are not a backup; newer schema rejected; bad backup rejected whole', () => {
  const st = new FakeStorage(legacyKeys());
  const ps = new PortalState(st, opts); ps.load();
  const exported = JSON.stringify(ps.exportDocument({ eventsList: customEvents }));
  const r = validateBackup(exported);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.value.recCalcState, JSON.parse(legacyKeys().agcm_rec_calc_v1));
  assert.equal(validateBackup(JSON.stringify({ schemaVersion: 1, prefs: { view: 'patch' } })).ok, false);
  assert.equal(validateBackup(JSON.stringify({ schemaVersion: 2, eventsList: customEvents })).ok, false);
  const bad = validateBackup(JSON.stringify({ schemaVersion: 1, eventsList: customEvents, checkedItems: { [FIRST_CHECK_ID]: 'yes' } }));
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(e => e.includes('true or false')));
  // A bad preference never rejects an otherwise good backup.
  const prefWarn = validateBackup(JSON.stringify({ schemaVersion: 1, checkedItems: {}, prefs: { view: 'gone' } }));
  assert.equal(prefWarn.ok, true);
  assert.ok(prefWarn.warnings.length > 0);
});
