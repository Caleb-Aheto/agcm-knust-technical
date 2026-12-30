#!/usr/bin/env node
/* =========================================================
   AGCM - KNUST PortalState tests (developer-only; not deployed). No dependencies: node:test + node:assert.
   Usage:  node scripts/test-state.mjs
   Covers:
   • the one-time migration from the pre-v1.9 localStorage keys (zero data loss, idempotency, full/blocked
     storage, stale keys from an old tab, unreadable documents);
   • the v1 → v2 document upgrade (legacy channel keys and numeric channels → stable channel ids, cue ids,
     crew roleIds, backup-before-write, failed writes, partial/corrupt v1 data);
   • three-way merges between two tabs (every rule in js/portal/state.js), the conflict notice, the per-tab
     open plan, and unsaved sections retried after another tab wrote in between;
   • soundcheck ticks per plan (planChecks): the flat checkedItems migration from every older form, pruning, backups;
   • multi-tab saves, multi-rig state isolation and rig-bounded validation;
   • restoring JSON backups (legacy v0, v1 and v2) and the export round-trip;
   • rig preset files: export/import, strict validation, id/name auto-suffixing, built-in protection;
   • rig editor saves: renaming, and editor operations saved over a preset keeping its per-rig state;
   • failed saves (storage full): nothing is lost, later saves retry, backups include it, the page is told;
   • the Reference tempo field and the page's data-cfg-tpl templates (js/portal/helpers.js);
   • the 7-tool module registry: legacy hashes / saved views of the 10-module layout resolve to a real module.
   ========================================================= */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PortalState } from '../js/portal/state.js';
import {
  loadOrMigrate, validateBackup, upgradeV1ToV2, STATE_KEY, LEGACY_BACKUP_KEY, LEGACY_JSON_KEYS, LEGACY_PREF_KEYS,
  LEGACY_CHANNEL_KEY_TO_ID, LEGACY_CHANNEL_NUMBER_TO_ID
} from '../js/portal/migrate.js';
import { BACKUP_APP_ID, BACKUP_SCHEMA_VERSION, SECTION_KEYS, sanitizeDocument } from '../js/portal/schema.js';
import {
  BUILT_IN_RIGS, DEFAULT_RIG_ID, RIG_FILE_FORMAT, RIG_FILE_FORMAT_VERSION, emptyRigs, exportRigPreset, rigPresetFileText,
  parseRigPresetFile, importRigPreset, saveRigPreset, deleteRigPreset, duplicateRigPreset, setActiveRig, listRigPresets
} from '../js/rig/presets.js';
import { validateRig } from '../js/rig/schema.js';
import * as Ed from '../js/rig/editor.js';
import { AGCM_DEFAULT_RIG } from '../data/rigs/agcm-default.js';
import { DEFAULT_EVENTS } from '../data/content/defaults.js';
import { PORTAL_MODULES, PORTAL_MODULE_IDS, LEGACY_PORTAL_ROUTES, resolvePortalRoute } from '../data/modules.js';
import { CHECKLIST_PHASES } from '../data/content/checklists.js';
import { deriveRig } from '../js/rig/derive.js';
import { typedBpm, clampBpm, fillTemplate } from '../js/portal/helpers.js';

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
const SECOND_CHECK_ID = CHECKLIST_PHASES[0].items[1].id;
const clone = v => JSON.parse(JSON.stringify(v));
// Ticks of a plan that is in the built-in plans and in customEventsV1/V2.
const TICK_PLAN = DEFAULT_EVENTS[1].id;
const TICKS = { [TICK_PLAN]: { [FIRST_CHECK_ID]: true } };
const EQ = (hpf = 90) => ({ hpf, gains: [1, -2, 3, 0], freqs: [200, 800, 3000, 9000], qs: [1, 2, 1.5, 0.7] });

// v1 plans as the pre-v2 portal stored them (no rigId, no cue ids, no crew roleIds).
const customEventsV1 = [
  { id: 'ev_custom', name: 'Youth Night', type: 'Special Event', venue: 'Great Hall', time: '7pm', notes: 'Bring spare XLRs',
    crew: [{ role: 'FOH', person: 'Ama' }], cues: [{ time: '7:00', seg: 'Opening', lead: 'MC', audio: 'Ch 16', media: '-', status: 'LIVE NOW' }] },
  (({ rigId, ...e }) => ({ ...e, crew: e.crew.map(({ roleId, ...c }) => c), cues: e.cues.map(({ id, ...c }) => c) }))(DEFAULT_EVENTS[1])
];
// …and the same plans after the v2 upgrade.
const customEventsV2 = [
  { ...customEventsV1[0], rigId: DEFAULT_RIG_ID, crew: [{ roleId: 'foh', role: 'FOH', person: 'Ama' }], cues: [{ id: 'cue-1', ...customEventsV1[0].cues[0] }] },
  DEFAULT_EVENTS[1]
];
/* Every pre-v1.9 key a real browser may hold. */
function legacyKeys() {
  return {
    agcm_events_v4: JSON.stringify(customEventsV1),
    agcm_active_ev_v4: 'ev_custom',
    sdu_checked_v35: JSON.stringify({ [FIRST_CHECK_ID]: true, p2_1: false }),
    agcm_rec_checked_v1: JSON.stringify({ rec_1: true }),
    sdu_custom_strats_v35: JSON.stringify([{ id: 'cust_1', cat: 'VOCALS', title: 'My trick', body: 'Cut 300 Hz' }]),
    sdu_gear_v35: JSON.stringify([{ id: 'MIC-1', name: 'Spare SM58', role: 'Spare', note: '', status: 'Needs Attention' }]),
    agcm_sel_ch_v6: JSON.stringify([1, 3, 16, 17]),
    agcm_eq_overrides_v1: JSON.stringify({ lv: EQ() }),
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

/* A v1 "agcm_portal_state" document exactly as v1.9–v1.12 wrote it. */
function v1Document(extra = {}) {
  return {
    app: BACKUP_APP_ID, schemaVersion: 1, stateVersion: 1, appVersion: '1.12.0', savedAt: '2026-12-01T08:00:00.000Z',
    eventsList: [
      { id: 'ev_a', name: 'Sunday', type: '', venue: '', time: '', notes: '',
        crew: [{ role: 'FOH Console Engineer', person: 'Kofi' }, { role: 'Stage / Mic Runner', person: 'Esi' }, { role: 'Stage / Mic Runner', person: 'Yaw' }, { role: 'Lights & Video', person: '' }],
        cues: [{ time: '1', seg: 'A', lead: '', audio: '', media: '', status: 'Done' }, { time: '2', seg: 'B', lead: '', audio: '', media: '', status: 'Upcoming' }] }
    ],
    activeEventId: 'ev_a',
    checkedItems: { [FIRST_CHECK_ID]: true },
    selectedServiceChannels: [1, 3, 4, 18, 17],
    channelEqOverrides: { ch11: EQ(110), ch28: EQ(160), lv: EQ(), bogus_key: EQ() },
    recCalcState: { tracks: 24, mins: 90, sr: 48000, bits: 24 },
    prefs: { view: 'patch', activeChannel: 'ch11' },
    ...extra
  };
}

/* A valid 16-channel saved rig (the first half of the built-in rig). */
function miniRig(id = 'mini-rig', name = 'Mini Rig') {
  const p = clone(AGCM_DEFAULT_RIG);
  Object.assign(p, { id, name, builtIn: false });
  p.channels = p.channels.slice(0, 16);
  const ids = new Set(p.channels.map(c => c.id));
  const keys = new Set(p.channels.map(c => c.key));
  p.console.channelCount = 16;
  p.console.rescueChannel = 'pastor';
  p.stagebox.inputCount = 16;
  p.faults.deadInputs = [];
  p.faults.brokenFaders = [];
  p.dcas = p.dcas.map(d => ({ ...d, channels: d.channels.filter(c => ids.has(c)) }));
  Object.values(p.patchPresets).forEach(pp => { if (Array.isArray(pp.channels)) pp.channels = pp.channels.filter(c => ids.has(c)); });
  p.eqPresets = Object.fromEntries(Object.entries(p.eqPresets).filter(([k]) => keys.has(k)));
  return p;
}
const rigFile = preset => JSON.stringify({ format: RIG_FILE_FORMAT, formatVersion: RIG_FILE_FORMAT_VERSION, preset });

// ───────────────────────── Pre-v1.9 keys → v2 ─────────────────────────

test('fresh device: nothing migrated, nothing written', () => {
  const st = new FakeStorage();
  const r = loadOrMigrate(st, opts);
  assert.deepEqual(r.doc, {});
  assert.equal(r.migrated, false);
  assert.equal(r.persisted, true);
  assert.deepEqual(st.writes, []);
});

test('full legacy set migrates to v2 with zero data loss and backs up every raw key first', () => {
  const raw = legacyKeys();
  const st = new FakeStorage(raw);
  const r = loadOrMigrate(st, opts);
  assert.equal(r.migrated, true);
  assert.equal(r.persisted, true);
  const doc = st.json(STATE_KEY);
  assert.equal(doc.stateVersion, 2);
  assert.equal(doc.schemaVersion, 2);
  assert.equal(doc.app, BACKUP_APP_ID);
  assert.deepEqual(doc.rigs, { activeRigId: DEFAULT_RIG_ID, presets: {} });
  assert.deepEqual(doc.eventsList, customEventsV2);
  assert.equal(doc.activeEventId, 'ev_custom');
  assert.deepEqual(doc.planChecks, { ev_custom: JSON.parse(raw.sdu_checked_v35) }, 'the flat ticks go to the open plan');
  assert.equal(doc.checkedItems, undefined, 'the flat section is not stored');
  assert.deepEqual(doc.recCheckedItems, { rec_1: true });
  assert.deepEqual(doc.customStrategies, JSON.parse(raw.sdu_custom_strats_v35));
  assert.deepEqual(doc.gearInventory, JSON.parse(raw.sdu_gear_v35));
  // Numeric channels and legacy EQ keys → stable channel ids under the built-in rig.
  assert.deepEqual(doc.rigState, { [DEFAULT_RIG_ID]: { selectedChannels: ['kick-in', 'snare-top', 'pastor', 'lead-vocal'], eqOverrides: { 'lead-vocal': EQ() } } });
  assert.equal(doc.selectedServiceChannels, undefined, 'v1 section names are not stored');
  assert.equal(doc.channelEqOverrides, undefined);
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
  assert.equal(second.upgraded, false);
  assert.deepEqual(second.doc, first.doc);
  assert.deepEqual(st.writes, []);
  assert.equal(st.getItem(STATE_KEY), docText);
  assert.equal(st.getItem(LEGACY_BACKUP_KEY), bakText);
});

test('corrupt or invalid legacy values: valid sections kept, raw kept in the backup', () => {
  const raw = legacyKeys();
  raw.sdu_gear_v35 = '{not json';
  raw.agcm_sel_ch_v6 = JSON.stringify([1, 18, 'x', 17, 99]); // 18 = open slot behind a dead port; 99 = no such channel
  raw.agcm_events_v4 = JSON.stringify([{ id: 'ok_1', name: '', cues: [{ seg: 'Cue', status: 'Weird' }] }, { id: 'bad id!', name: 'x' }]);
  const st = new FakeStorage(raw);
  const r = loadOrMigrate(st, opts);
  const doc = st.json(STATE_KEY);
  assert.equal(doc.gearInventory, undefined, 'unreadable gear falls back to defaults');
  assert.deepEqual(doc.rigState[DEFAULT_RIG_ID].selectedChannels, ['kick-in', 'lead-vocal']);
  assert.equal(doc.eventsList.length, 1);
  assert.equal(doc.eventsList[0].name, 'Untitled plan');
  assert.equal(doc.eventsList[0].rigId, DEFAULT_RIG_ID);
  assert.deepEqual(doc.eventsList[0].cues.map(c => [c.id, c.status]), [['cue-1', 'Upcoming']]);
  assert.equal(doc.activeEventId, undefined, 'active plan no longer exists');
  assert.deepEqual(doc.planChecks, { ok_1: JSON.parse(raw.sdu_checked_v35) }, 'no open plan left: the ticks go to the first one');
  assert.ok(r.issues.some(i => i.includes('selectedServiceChannels[2]')));
  assert.ok(r.issues.some(i => i.includes('selectedServiceChannels[4]') && i.includes('1 to 32')));
  assert.ok(r.issues.some(i => i.includes('open-18')), 'unpatchable channel reported');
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
  assert.deepEqual(r.doc.eventsList, customEventsV2, 'migrated copy available in memory');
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
  assert.deepEqual(st.json(STATE_KEY).eventsList, customEventsV2);
  const bak = st.json(LEGACY_BACKUP_KEY);
  assert.equal(bak.entries[0].reason, 'unreadable-portal-state');
  assert.equal(bak.entries[0].keys[STATE_KEY], raw[STATE_KEY]);
});

test('invalid fields in a stored v2 document are dropped; the original is kept once', () => {
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ schemaVersion: 2, stateVersion: 2, checkedItems: { [FIRST_CHECK_ID]: true, p2_1: 'yes' }, prefs: { view: 'nope', matrixFilter: 'LOW' } }) });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.upgraded, false);
  assert.deepEqual(r.doc.planChecks, { [DEFAULT_EVENTS[0].id]: { [FIRST_CHECK_ID]: true } });
  assert.deepEqual(r.doc.prefs, { matrixFilter: 'LOW' });
  assert.ok(JSON.parse(st.getItem('agcm_sanitize_backup_v1'))[STATE_KEY].includes('"yes"'));
});

// ───────────────────────── v1 document → v2 ─────────────────────────

test('v1 → v2: legacy channel keys, numeric channels, cue ids and crew roleIds; raw v1 backed up before the write', () => {
  const v1 = v1Document();
  const v1Text = JSON.stringify(v1);
  const st = new FakeStorage({ [STATE_KEY]: v1Text });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.upgraded, true);
  assert.equal(r.migrated, false);
  assert.equal(r.persisted, true);
  // Backup-before-write: the raw v1 document is recoverable and was written first.
  const bak = st.json(LEGACY_BACKUP_KEY);
  assert.equal(bak.entries.length, 1);
  assert.equal(bak.entries[0].reason, 'schema-v1-to-v2');
  assert.equal(bak.entries[0].keys[STATE_KEY], v1Text);
  assert.ok(st.writes.indexOf(LEGACY_BACKUP_KEY) < st.writes.indexOf(STATE_KEY));

  const doc = st.json(STATE_KEY);
  assert.equal(doc.schemaVersion, 2);
  assert.equal(doc.stateVersion, 2);
  assert.deepEqual(doc.rigs, { activeRigId: DEFAULT_RIG_ID, presets: {} });
  assert.deepEqual(doc.rigState, {
    [DEFAULT_RIG_ID]: {
      // Ch 18 is an open slot behind a dead port: dropped (with a warning); the rest sorted by channel.
      selectedChannels: ['kick-in', 'snare-top', 'snare-bottom', 'lead-vocal'],
      eqOverrides: { 'snare-top': EQ(110), 'snare-bottom': EQ(160), 'lead-vocal': EQ() }
    }
  });
  assert.ok(r.issues.some(i => i.includes('bogus_key')), 'unknown legacy EQ key reported');
  assert.ok(r.issues.some(i => i.includes('open-18')), 'unpatchable channel reported');
  const ev = doc.eventsList[0];
  assert.equal(ev.rigId, DEFAULT_RIG_ID);
  assert.deepEqual(ev.cues.map(c => c.id), ['cue-1', 'cue-2']);
  // roleIds come from the rig's crew roles by label; repeats get a suffix; unknown roles are slugged.
  assert.deepEqual(ev.crew.map(c => c.roleId), ['foh-engineer', 'mic-runner', 'mic-runner-2', 'lights-and-video']);
  assert.deepEqual(ev.crew.map(c => c.person), ['Kofi', 'Esi', 'Yaw', '']);
  assert.equal(doc.activeEventId, 'ev_a');
  assert.deepEqual(doc.planChecks, { ev_a: v1.checkedItems });
  assert.deepEqual(doc.recCalcState, v1.recCalcState);
  assert.deepEqual(doc.prefs, v1.prefs);
  assert.equal(doc.selectedServiceChannels, undefined);
  assert.equal(doc.channelEqOverrides, undefined);

  // Idempotent: the second load writes nothing.
  st.writes = [];
  const again = loadOrMigrate(st, opts);
  assert.equal(again.upgraded, false);
  assert.deepEqual(st.writes, []);
  assert.deepEqual(again.doc, r.doc);

  // The portal's v1-shaped view still works (numbers / legacy keys of the active rig).
  const ps = new PortalState(st, opts); ps.load();
  assert.deepEqual(ps.get('selectedServiceChannels'), [1, 3, 4, 17]);
  assert.deepEqual(Object.keys(ps.get('channelEqOverrides')).sort(), ['ch11', 'ch28', 'lv']);
});

test('v1 → v2 legacy maps come from the rig data (ch11 → snare-top, ch28 → snare-bottom, Ch 17 → lead-vocal)', () => {
  assert.equal(LEGACY_CHANNEL_KEY_TO_ID.ch11, 'snare-top');
  assert.equal(LEGACY_CHANNEL_KEY_TO_ID.ch28, 'snare-bottom');
  assert.equal(LEGACY_CHANNEL_KEY_TO_ID.lv, 'lead-vocal');
  assert.equal(LEGACY_CHANNEL_NUMBER_TO_ID[17], 'lead-vocal');
  assert.equal(LEGACY_CHANNEL_NUMBER_TO_ID[32], 'playback');
  for (const c of AGCM_DEFAULT_RIG.channels) {
    assert.equal(LEGACY_CHANNEL_KEY_TO_ID[c.key], c.id);
    assert.equal(LEGACY_CHANNEL_NUMBER_TO_ID[c.ch], c.id);
  }
});

test('v1 → v2: the backup cannot be written → v1 document untouched, v2 runs from memory, next load retries', () => {
  const v1Text = JSON.stringify(v1Document());
  const st = new FakeStorage({ [STATE_KEY]: v1Text }, { failSet: k => k === LEGACY_BACKUP_KEY });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.upgraded, true);
  assert.equal(r.persisted, false);
  assert.equal(st.getItem(STATE_KEY), v1Text, 'v1 document not replaced without a backup');
  assert.deepEqual(r.doc.rigState[DEFAULT_RIG_ID].selectedChannels, ['kick-in', 'snare-top', 'snare-bottom', 'lead-vocal']);
  st.failSet = null;
  const again = loadOrMigrate(st, opts);
  assert.equal(again.persisted, true);
  assert.equal(st.json(STATE_KEY).schemaVersion, 2);
});

test('v1 → v2: the v2 write fails or reads back wrong → the v1 document is put back exactly', () => {
  const v1Text = JSON.stringify(v1Document());
  const failing = new FakeStorage({ [STATE_KEY]: v1Text }, { failSet: k => k === STATE_KEY });
  assert.equal(loadOrMigrate(failing, opts).persisted, false);
  assert.equal(failing.getItem(STATE_KEY), v1Text);

  let mangle = true;
  const mangled = new FakeStorage({ [STATE_KEY]: v1Text }, { mangle: (k, v) => (k === STATE_KEY && mangle ? v.slice(0, -3) : v) });
  const r = loadOrMigrate(mangled, opts);
  assert.equal(r.persisted, false);
  mangle = false;
  // The restore write went through the mangler too; what matters is that no half-written v2 remains
  // and the raw v1 text is recoverable from the backup.
  assert.notEqual(mangled.getItem(STATE_KEY)?.includes('"schemaVersion":2'), true);
  assert.equal(mangled.json(LEGACY_BACKUP_KEY).entries[0].keys[STATE_KEY], v1Text);
});

test('v1 → v2: partial / corrupt v1 payloads keep every readable section', () => {
  const doc = v1Document({
    selectedServiceChannels: 'not a list',
    channelEqOverrides: ['nope'],
    eventsList: [null, 'x', { id: 'ok', name: 'Kept', crew: 'bad', cues: [{ id: 'c-1', seg: 'A' }, { id: 'c-1', seg: 'B' }, { id: 'bad id!', seg: 'C' }, { seg: 'D' }] }],
    customStrategies: [{ id: 's1', cat: 'NOPE', title: 'x', body: 'y' }],
    rigState: { ghost: { selectedChannels: ['kick-in'] } }
  });
  delete doc.recCalcState;
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify(doc) });
  const r = loadOrMigrate(st, opts);
  assert.equal(r.persisted, true);
  const out = st.json(STATE_KEY);
  assert.equal(out.rigState, undefined, 'nothing readable for rigState');
  assert.deepEqual(out.eventsList.map(e => e.id), ['ok']);
  assert.deepEqual(out.eventsList[0].crew, []);
  // A valid id is kept; a duplicate or malformed id is replaced; a missing one is filled.
  assert.deepEqual(out.eventsList[0].cues.map(c => [c.id, c.seg]), [['c-1', 'A'], ['cue-2', 'B'], ['cue-3', 'C'], ['cue-4', 'D']]);
  assert.deepEqual(out.customStrategies, []);
  assert.deepEqual(out.planChecks, { ok: doc.checkedItems });
  assert.equal(out.activeEventId, undefined);
  for (const what of ['selectedServiceChannels must be a list', 'channelEqOverrides must be an object', 'duplicates cue id', 'ghost']) {
    assert.ok(r.issues.some(i => i.includes(what)), `issue reported: ${what}`);
  }
  // Non-object input never throws.
  assert.deepEqual(upgradeV1ToV2(null), { schemaVersion: 2 });
});

test('a document from a newer portal is backed up before this portal cleans it up', () => {
  const v3 = JSON.stringify({ schemaVersion: 3, stateVersion: 3, checkedItems: { [FIRST_CHECK_ID]: true }, futureSection: { a: 1 } });
  const st = new FakeStorage({ [STATE_KEY]: v3 });
  const r = loadOrMigrate(st, opts);
  assert.deepEqual(r.doc.planChecks, { [DEFAULT_EVENTS[0].id]: { [FIRST_CHECK_ID]: true } });
  assert.equal(st.json(LEGACY_BACKUP_KEY).entries[0].reason, 'newer-schema-v3');
  assert.equal(st.json(LEGACY_BACKUP_KEY).entries[0].keys[STATE_KEY], v3);
});

// ───────────────────────── PortalState ─────────────────────────

test('blocked storage: the portal still loads (memory only)', () => {
  const st = new FakeStorage(legacyKeys(), { blocked: true });
  const ps = new PortalState(st, opts);
  const r = ps.load();
  assert.deepEqual(r.doc, {});
  assert.equal(ps.set('planChecks', TICKS), false);
  assert.deepEqual(ps.get('planChecks'), TICKS);
  assert.equal(new PortalState(null, opts).load().persisted, true);
});

/* A portal with saved plans whose storage has just filled up (every later write fails until full = false). */
function fullStorage() {
  const state = { full: false };
  const st = new FakeStorage({}, { failSet: () => state.full });
  const ps = new PortalState(st, opts); ps.load();
  ps.set('eventsList', customEventsV2);
  const edited = clone(customEventsV2);
  edited[0].notes = 'EDITED WHILE FULL';
  state.full = true;
  return { state, st, ps, edited };
}

test('storage full: a failed edit survives a later save of another section and is written with it', () => {
  const { state, st, ps, edited } = fullStorage();
  assert.equal(ps.set('eventsList', edited), false);
  assert.equal(ps.set('planChecks', TICKS), false);
  ps.setPref('view', 'patch');
  assert.equal(ps.get('eventsList')[0].notes, 'EDITED WHILE FULL', 'other failed saves keep it in memory');
  state.full = false;
  assert.equal(ps.set('recCheckedItems', { rec_1: true }), true);
  const doc = st.json(STATE_KEY);
  assert.equal(doc.eventsList[0].notes, 'EDITED WHILE FULL');
  assert.deepEqual(doc.planChecks, TICKS);
  assert.equal(doc.prefs.view, 'patch');
  assert.equal(ps.unsaved.size, 0);
});

test('storage full: an unchanged save retries what is pending; undoing the edit settles without a write', () => {
  const { state, st, ps, edited } = fullStorage();
  ps.set('eventsList', edited);
  state.full = false;
  assert.equal(ps.set('eventsList', edited), true, 'same value again: still has to be written');
  assert.equal(st.json(STATE_KEY).eventsList[0].notes, 'EDITED WHILE FULL');
  const b = fullStorage();
  b.ps.set('eventsList', b.edited);
  assert.equal(b.ps.set('eventsList', customEventsV2), true, 'back to the stored copy: nothing is unsaved');
  assert.equal(b.ps.unsaved.size, 0);
});

test('storage full: the backup export contains the unsaved edits, also after another tab saved', () => {
  const { state, st, ps, edited } = fullStorage();
  let fire;
  ps.onExternalChange(() => {}, { addEventListener: (type, fn) => { fire = fn; }, removeEventListener() {} });
  ps.set('eventsList', edited);
  assert.equal(ps.exportDocument().eventsList[0].notes, 'EDITED WHILE FULL');
  state.full = false;
  const other = new PortalState(st, opts); other.load();
  other.set('planChecks', TICKS);
  fire({ key: STATE_KEY });
  const out = ps.exportDocument();
  assert.equal(out.eventsList[0].notes, 'EDITED WHILE FULL', 'the unsaved section wins over the stored one');
  assert.deepEqual(out.planChecks, TICKS, 'the other tab\'s section is picked up');
  const check = validateBackup(JSON.stringify(out));
  assert.ok(check.ok, check.errors.join('; '));
  assert.equal(check.value.eventsList[0].notes, 'EDITED WHILE FULL');
});

test('storage full: a rig can still be duplicated, opened, edited and deleted for this visit', () => {
  const { state, st, ps } = fullStorage();
  const dup = ps.duplicateRigPreset(DEFAULT_RIG_ID);
  assert.ok(dup.ok);
  assert.equal(dup.stored, false);
  const id = dup.preset.id;
  assert.ok(ps.setActiveRig(id).ok, 'the unsaved copy is known to the next rig action');
  assert.equal(ps.activeRigId(), id);
  ps.setRigState(id, { selectedChannels: ['kick-in'] });
  assert.ok(ps.saveRigPreset(Ed.setStageboxField(dup.preset, 'brand', 'StageRack'), { overwrite: true }).ok);
  assert.equal(ps.activeRig().stagebox.brand, 'StageRack');
  assert.deepEqual(ps.exportDocument().rigState[id], { selectedChannels: ['kick-in'] });
  assert.ok(ps.deleteRigPreset(id).ok);
  assert.equal(ps.activeRigId(), DEFAULT_RIG_ID);
  assert.equal(ps.getRigState(id).selectedChannels, undefined);
  state.full = false;
  ps.set('planChecks', {});
  assert.deepEqual(st.json(STATE_KEY).rigs, { activeRigId: DEFAULT_RIG_ID, presets: {} });
});

test('save status: the page is told once when saving stops working and once when it works again', () => {
  const { state, ps, edited } = fullStorage();
  const seen = [];
  const off = ps.onSaveStatus(ok => seen.push(ok));
  ps.set('eventsList', edited);
  ps.set('planChecks', TICKS);
  assert.deepEqual(seen, [false]);
  state.full = false;
  ps.set('planChecks', {});
  ps.set('planChecks', TICKS);
  assert.deepEqual(seen, [false, true]);
  off();
  state.full = true;
  ps.set('planChecks', {});
  assert.deepEqual(seen, [false, true]);
});

test('two tabs: each save replaces only its own section', () => {
  const st = new FakeStorage();
  const tabA = new PortalState(st, opts); tabA.load();
  const tabB = new PortalState(st, opts); tabB.load();
  tabA.set('planChecks', TICKS);
  tabB.set('eventsList', customEventsV1); // tabB never saw tabA's change in memory
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.planChecks, TICKS);
  assert.deepEqual(doc.eventsList, customEventsV2, 'plans are normalized (rigId, cue ids, roleIds) on save');
  tabA.setPref('view', 'patch');
  tabB.setPref('matrixFilter', 'LOW');
  assert.deepEqual(st.json(STATE_KEY).prefs, { view: 'patch', matrixFilter: 'LOW' });
});

test('unchanged saves are skipped (no storage event ping-pong between tabs)', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.set('planChecks', TICKS);
  ps.setPref('view', 'channels');
  ps.set('selectedServiceChannels', [1, 2]);
  ps.set('eventsList', customEventsV1);
  st.writes = [];
  ps.set('planChecks', TICKS);
  ps.setPref('view', 'channels');
  ps.set('selectedServiceChannels', [2, 1]);
  ps.set('eventsList', customEventsV1); // same plans without ids: normalize to the same stored copy
  assert.deepEqual(st.writes, []);
});

test('a cue added without an id gets a stable id that survives later saves of the same in-memory list', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  const list = clone(customEventsV2);
  list[0].cues.push({ time: '8:00', seg: 'Closing', lead: '', audio: '', media: '', status: 'Upcoming' });
  ps.set('eventsList', list);
  const ids = st.json(STATE_KEY).eventsList[0].cues.map(c => c.id);
  assert.deepEqual(ids, ['cue-1', 'cue-2']);
  list[0].crew.push({ role: 'Video Switcher', person: 'Ama' });
  ps.set('eventsList', list);
  const ev = st.json(STATE_KEY).eventsList[0];
  assert.deepEqual(ev.cues.map(c => c.id), ids);
  assert.deepEqual(ev.crew.map(c => c.roleId), ['foh', 'video-switcher']);
});

test('multi-rig: selections and EQ edits are isolated per rig; switching back restores the first rig', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.set('selectedServiceChannels', [1, 3, 17, 32]);
  ps.set('channelEqOverrides', { lv: EQ() });
  assert.ok(ps.saveRigPreset(miniRig()).ok);
  assert.equal(ps.setActiveRig('mini-rig').stored, true);
  assert.equal(ps.activeRigId(), 'mini-rig');
  assert.equal(ps.get('selectedServiceChannels'), undefined, 'the new rig starts with its own (empty) state');
  ps.set('selectedServiceChannels', [1, 2]);
  ps.set('channelEqOverrides', { kick: EQ(40) });
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.rigState[DEFAULT_RIG_ID], { selectedChannels: ['kick-in', 'snare-top', 'lead-vocal', 'playback'], eqOverrides: { 'lead-vocal': EQ() } });
  assert.deepEqual(doc.rigState['mini-rig'], { selectedChannels: ['kick-in', 'kick-out'], eqOverrides: { 'kick-in': EQ(40) } });
  ps.setActiveRig(DEFAULT_RIG_ID);
  assert.deepEqual(ps.get('selectedServiceChannels'), [1, 3, 17, 32]);
  assert.deepEqual(ps.get('channelEqOverrides'), { lv: EQ() });
  // Channel ids are validated against THAT rig: Ch 32 "playback" does not exist on the 16-channel rig.
  ps.setRigState('mini-rig', { selectedChannels: ['kick-in', 'playback'] });
  assert.deepEqual(st.json(STATE_KEY).rigState['mini-rig'].selectedChannels, ['kick-in']);
  assert.deepEqual(st.json(STATE_KEY).rigState[DEFAULT_RIG_ID].selectedChannels, ['kick-in', 'snare-top', 'lead-vocal', 'playback']);
  // A second tab sees the same isolation after reload.
  const other = new PortalState(st, opts); other.load();
  assert.deepEqual(other.getRigState('mini-rig').eqOverrides, { 'kick-in': EQ(40) });
});

test('EQ edits carry one value per band of THAT rig\'s console (console.eqBands)', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  const six = miniRig('six-band', 'Six Band'); six.console.eqBands = 6;
  assert.equal(ps.saveRigPreset(six).ok, true);
  ps.setActiveRig('six-band');
  const ov6 = { hpf: 80, gains: [1, 2, 3, 4, 5, 6], freqs: [60, 150, 400, 1000, 3000, 9000], qs: [1, 1, 1, 1, 1, 0.7] };
  ps.set('channelEqOverrides', { kick: ov6 });
  assert.deepEqual(st.json(STATE_KEY).rigState['six-band'].eqOverrides, { 'kick-in': ov6 });
  // A 4-value edit does not fit a 6-band console: the next load drops it (and keeps the rest).
  ps.set('channelEqOverrides', { kick: EQ(40), bass: ov6 });
  const reloaded = new PortalState(st, opts); reloaded.load();
  assert.deepEqual(reloaded.getRigState('six-band').eqOverrides, { bass: ov6 });
  assert.deepEqual(reloaded.get('channelEqOverrides'), { bass: ov6 });
});

test('multi-rig: deleting a saved rig drops its state, moves its plans to the default rig, never touches built-ins', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.saveRigPreset(miniRig());
  ps.setActiveRig('mini-rig');
  ps.set('selectedServiceChannels', [1]);
  ps.set('eventsList', [{ id: 'ev_m', name: 'Mini plan', crew: [], cues: [] }]);
  assert.equal(st.json(STATE_KEY).eventsList[0].rigId, 'mini-rig', 'a new plan is built for the active rig');
  const del = ps.deleteRigPreset('mini-rig');
  assert.equal(del.ok, true);
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.rigs, { activeRigId: DEFAULT_RIG_ID, presets: {} });
  assert.equal(doc.rigState, undefined);
  assert.equal(doc.eventsList[0].rigId, DEFAULT_RIG_ID);
  assert.equal(ps.deleteRigPreset(DEFAULT_RIG_ID).ok, false);
});

test('rig-bounded fields: recording track count is checked against the active rig, not a fixed 32', () => {
  const rigs = { activeRigId: 'mini-rig', presets: { 'mini-rig': miniRig() } };
  const base = { schemaVersion: 2, rigs, recCalcState: { tracks: 24, mins: 60, sr: 48000, bits: 24 } };
  const small = validateBackup(JSON.stringify(base));
  assert.equal(small.ok, false);
  assert.ok(small.errors.some(e => e.includes('recCalcState.tracks must be between 1 and 16')));
  const big = validateBackup(JSON.stringify({ ...base, rigs: { ...rigs, activeRigId: DEFAULT_RIG_ID } }));
  assert.equal(big.ok, true, big.errors.join('; '));
  assert.equal(validateBackup(JSON.stringify({ ...base, rigs: undefined, recCalcState: { tracks: 33 } })).ok, false);
  // Lenient load drops the out-of-range field and keeps the rest.
  const { doc } = sanitizeDocument(base);
  assert.deepEqual(doc.recCalcState, { mins: 60, sr: 48000, bits: 24 });
});

// ───────────────────────── Two tabs: three-way merge ─────────────────────────

const cue = (id, status = 'Upcoming', extra = {}) => ({ id, time: '', seg: id.toUpperCase(), lead: '', audio: '', media: '', status, ...extra });
const plan = (id, extra = {}) => ({ id, name: 'Plan ' + id, rigId: DEFAULT_RIG_ID, type: '', venue: '', time: '', notes: '',
  crew: [{ roleId: 'foh', role: 'FOH', person: '' }, { roleId: 'stage', role: 'Stage', person: '' }], cues: [cue('a'), cue('b'), cue('c')], ...extra });

/* Two open tabs on the same storage, both showing the same plans. edit(tab, fn) does what a tool does: change
   the copy it holds and save it. A tab learns about the other one's save only when told to (tab.sync()). */
function twoTabs(plans = [plan('p1'), plan('p2'), plan('p3')], extra = {}) {
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ schemaVersion: 2, stateVersion: 2, eventsList: plans, ...extra }) });
  const open = () => {
    const ps = new PortalState(st, { ...opts, tabStorage: new FakeStorage() }); ps.load();
    const tab = { ps, conflicts: [], events: ps.get('eventsList'), checks: ps.get('planChecks', {}) };
    ps.onConflict(list => tab.conflicts.push(...list.map(c => c.path.join('/'))));
    ps.onExternalChange(() => {}, { addEventListener: (type, fn) => { tab.fire = () => fn({ key: STATE_KEY }); }, removeEventListener() {} });
    tab.read = () => { tab.events = ps.get('eventsList'); tab.checks = ps.get('planChecks', {}); };
    tab.sync = () => { tab.fire(); tab.read(); };
    return tab;
  };
  return { st, A: open(), B: open(), stored: () => st.json(STATE_KEY).eventsList, byId: id => st.json(STATE_KEY).eventsList.find(e => e.id === id) };
}
const find = (list, id, key = 'id') => list.find(x => x[key] === id);
const edit = (tab, fn) => { const next = fn(tab.events); if (Array.isArray(next)) tab.events = next; return tab.ps.set('eventsList', tab.events); };
const without = (list, id) => list.filter(x => x.id !== id);

test('merge: edits to different plans, fields, cues and crew rows are all kept, without a notice', () => {
  const { A, B, byId } = twoTabs();
  edit(A, l => { find(l, 'p1').notes = 'A notes'; find(find(l, 'p1').cues, 'a').audio = 'A audio'; find(find(l, 'p1').crew, 'foh', 'roleId').person = 'Ama'; });
  edit(B, l => {
    find(l, 'p2').name = 'B name'; find(l, 'p1').venue = 'B venue';
    find(find(l, 'p1').cues, 'a').media = 'B media'; find(find(l, 'p1').cues, 'b').lead = 'B lead'; find(find(l, 'p1').crew, 'stage', 'roleId').person = 'Yaw';
  });
  const p1 = byId('p1');
  assert.deepEqual([p1.notes, p1.venue, byId('p2').name], ['A notes', 'B venue', 'B name']);
  assert.deepEqual(p1.cues, [cue('a', 'Upcoming', { audio: 'A audio', media: 'B media' }), cue('b', 'Upcoming', { lead: 'B lead' }), cue('c')]);
  assert.deepEqual(p1.crew.map(c => c.person), ['Ama', 'Yaw']);
  assert.deepEqual([...A.conflicts, ...B.conflicts], []);
});

test('merge: a tab that has not re-read the plans can save again and again without undoing the other tab', () => {
  const { A, B, byId } = twoTabs();
  edit(A, l => { find(l, 'p1').notes = 'A'; });
  edit(B, l => { find(l, 'p2').notes = 'B1'; });
  edit(B, l => { find(l, 'p2').notes = 'B2'; });
  B.fire(); // the storage event arrived, but the page is waiting for a text field and still holds its old copy
  edit(B, l => { find(l, 'p2').notes = 'B3'; });
  edit(A, l => { find(l, 'p1').notes = 'A2'; });
  assert.deepEqual([byId('p1').notes, byId('p2').notes], ['A2', 'B3']);
  assert.deepEqual([...A.conflicts, ...B.conflicts], []);
});

test('merge: ticks from both tabs are kept, on the same plan and on different plans', () => {
  const { st, A, B } = twoTabs();
  A.ps.set('planChecks', { p1: { [FIRST_CHECK_ID]: true } });
  B.ps.set('planChecks', { p1: { [SECOND_CHECK_ID]: true }, p2: { [FIRST_CHECK_ID]: true } });
  assert.deepEqual(st.json(STATE_KEY).planChecks, { p1: { [FIRST_CHECK_ID]: true, [SECOND_CHECK_ID]: true }, p2: { [FIRST_CHECK_ID]: true } });
  // A resets its plan while B ticks one more step: only what A saw is cleared.
  A.sync(); B.sync();
  B.ps.set('planChecks', { ...B.checks, p1: { ...B.checks.p1, p2_1: true } });
  A.ps.set('planChecks', { ...A.checks, p1: {} });
  assert.deepEqual(st.json(STATE_KEY).planChecks, { p1: { p2_1: true }, p2: { [FIRST_CHECK_ID]: true } });
  assert.deepEqual([...A.conflicts, ...B.conflicts], []);
});

test('merge: items added in both tabs are all kept, in order', () => {
  const { A, B, stored, byId } = twoTabs();
  edit(A, l => { l.push(plan('new-a')); find(l, 'p1').cues.push(cue('x-a')); });
  edit(B, l => { l.push(plan('new-b')); find(l, 'p1').cues.push(cue('x-b')); });
  assert.deepEqual(stored().map(e => e.id), ['p1', 'p2', 'p3', 'new-a', 'new-b']);
  assert.deepEqual(byId('p1').cues.map(c => c.id), ['a', 'b', 'c', 'x-a', 'x-b']);
});

test('merge: the same field changed in both tabs → the last save wins and that tab is told', () => {
  const { A, B, byId } = twoTabs();
  const seen = [];
  B.ps.onConflict(list => seen.push(...list));
  edit(A, l => { find(l, 'p1').notes = 'from A'; find(find(l, 'p1').crew, 'foh', 'roleId').person = 'Ama'; });
  edit(B, l => { find(l, 'p1').notes = 'from B'; find(find(l, 'p1').crew, 'foh', 'roleId').person = 'Kofi'; });
  assert.equal(byId('p1').notes, 'from B');
  assert.equal(byId('p1').crew[0].person, 'Kofi');
  assert.deepEqual(A.conflicts, []);
  assert.deepEqual(B.conflicts, ['eventsList/p1/notes', 'eventsList/p1/crew/foh/person']);
  assert.equal(seen[0].plan, 'Plan p1');
  edit(B, l => { find(l, 'p1').notes = 'from B, typed on'; });
  assert.equal(B.conflicts.length, 2, 'typing on is not a new conflict');
  // The same change in both tabs is not a conflict.
  A.sync(); B.sync();
  edit(A, l => { find(l, 'p2').venue = 'Great Hall'; });
  edit(B, l => { find(l, 'p2').venue = 'Great Hall'; });
  assert.deepEqual([A.conflicts.length, B.conflicts.length], [0, 2]);
});

test('merge: deleted in one tab, edited in the other → the edited plan stays where it was (either save order)', () => {
  for (const editFirst of [true, false]) {
    for (const id of ['p1', 'p2', 'p3']) {
      const { A, B, stored, byId } = twoTabs();
      const del = () => edit(A, l => [...without(l, id), plan('new')]);
      const change = () => edit(B, l => { find(l, id).notes = 'still needed'; });
      if (editFirst) { change(); del(); } else { del(); change(); }
      assert.deepEqual(stored().map(e => e.id), ['p1', 'p2', 'p3', 'new'], `${id}, ${editFirst ? 'edit' : 'delete'} first`);
      assert.equal(byId(id).notes, 'still needed');
    }
  }
  // Nobody edited it: the deletion stands.
  const { A, B, stored } = twoTabs();
  edit(A, l => without(l, 'p2'));
  edit(B, l => { find(l, 'p3').notes = 'x'; });
  assert.deepEqual(stored().map(e => e.id), ['p1', 'p3']);
});

test('merge: a deleted and an edited cue follow the same rule; neighbours deleted by the other tab do not move it', () => {
  const { A, B, byId } = twoTabs();
  edit(A, l => { const p = find(l, 'p1'); p.cues = without(p.cues, 'b'); find(p.cues, 'a').lead = 'kept by A'; });
  edit(B, l => { const p = find(l, 'p1'); p.cues = without(p.cues, 'a'); find(p.cues, 'b').lead = 'kept by B'; });
  assert.deepEqual(byId('p1').cues.map(c => [c.id, c.lead]), [['a', 'kept by A'], ['b', 'kept by B'], ['c', '']]);
});

test('merge: a plan that survives a deletion keeps its soundcheck ticks', () => {
  const { st, A, B } = twoTabs(undefined, { planChecks: { p2: { [FIRST_CHECK_ID]: true }, p1: { [SECOND_CHECK_ID]: true } } });
  edit(A, l => without(l, 'p2'));
  assert.deepEqual(st.json(STATE_KEY).planChecks, { p1: { [SECOND_CHECK_ID]: true } });
  edit(B, l => { find(l, 'p2').notes = 'still needed'; });
  assert.deepEqual(st.json(STATE_KEY).planChecks, { p1: { [SECOND_CHECK_ID]: true }, p2: { [FIRST_CHECK_ID]: true } });
});

test('merge: two cues LIVE NOW → the saving tab\'s cue stays live, the other becomes Done', () => {
  const live = (l, id, done) => { const { cues } = find(l, 'p1'); if (done) find(cues, done).status = 'Done'; find(cues, id).status = 'LIVE NOW'; };
  const one = twoTabs();
  edit(one.A, l => live(l, 'a'));
  edit(one.B, l => live(l, 'b'));
  assert.deepEqual(one.byId('p1').cues.map(c => c.status), ['Done', 'LIVE NOW', 'Upcoming']);
  // Both tabs move on from the same live cue, to different cues.
  const two = twoTabs([plan('p1', { cues: [cue('a', 'LIVE NOW'), cue('b'), cue('c')] })]);
  edit(two.A, l => live(l, 'c', 'a'));
  edit(two.B, l => live(l, 'b', 'a'));
  assert.deepEqual(two.byId('p1').cues.map(c => c.status), ['Done', 'LIVE NOW', 'Done']);
  // B only edits text while A goes live: A's cue is left alone.
  const three = twoTabs([plan('p1', { cues: [cue('a', 'LIVE NOW'), cue('b'), cue('c')] })]);
  edit(three.A, l => live(l, 'b', 'a'));
  edit(three.B, l => { find(find(l, 'p1').cues, 'a').lead = 'MC'; });
  assert.deepEqual(three.byId('p1').cues.map(c => c.status), ['Done', 'LIVE NOW', 'Upcoming']);
});

test('merge: a restored backup replaces what the other tab saved', () => {
  const { st, A, B, stored } = twoTabs();
  edit(B, l => { find(l, 'p1').notes = 'B edit'; l.push(plan('b-only')); });
  const backup = validateBackup(JSON.stringify({ schemaVersion: 2, eventsList: [plan('p1'), plan('old')], activeEventId: 'old', planChecks: { old: { [FIRST_CHECK_ID]: true } } }));
  assert.equal(backup.ok, true, backup.errors.join('; '));
  A.ps.applyBackup(backup.value);
  assert.deepEqual(stored(), [plan('p1'), plan('old')]);
  assert.deepEqual(st.json(STATE_KEY).planChecks, { old: { [FIRST_CHECK_ID]: true } });
  assert.deepEqual(A.conflicts, []);
  assert.equal(A.ps.openPlanId(), 'old', 'the restoring tab opens the backup\'s plan');
});

test('merge: first saves on a fresh device — the built-in defaults are the base in both tabs', () => {
  const st = new FakeStorage();
  const [a, b] = [0, 1].map(() => { const ps = new PortalState(st, opts); ps.load(); return ps; });
  const conflicts = [];
  [a, b].forEach(ps => ps.onConflict(l => conflicts.push(...l)));
  const [la, lb] = [a, b].map(ps => ps.get('eventsList', clone(DEFAULT_EVENTS)));
  const calc = { dist: 3.2, temp: 28 };
  [a, b].forEach(ps => ps.get('calcState', calc));
  la[0].notes = 'A'; a.set('eventsList', la); a.set('calcState', { ...calc, temp: 31 });
  lb[1].notes = 'B'; b.set('eventsList', lb); b.set('calcState', { ...calc, dist: 20 });
  const doc = st.json(STATE_KEY);
  assert.deepEqual([doc.eventsList[0].notes, doc.eventsList[1].notes], ['A', 'B']);
  assert.deepEqual(doc.calcState, { dist: 20, temp: 31 });
  assert.deepEqual(conflicts, []);
  // Saving the defaults unchanged stores nothing, so the device keeps receiving updated defaults.
  const st2 = new FakeStorage();
  const c = new PortalState(st2, opts); c.load();
  c.set('eventsList', c.get('eventsList', clone(DEFAULT_EVENTS)));
  assert.deepEqual(st2.writes, []);
});

test('merge: other sections — strategies, gear, patch selection and EQ edits by channel', () => {
  const { st, A, B } = twoTabs(undefined, { gearInventory: ['G1', 'G2'].map(id => ({ id, name: id, role: '', note: '', status: 'Healthy' })),
    rigState: { [DEFAULT_RIG_ID]: { selectedChannels: ['kick-in', 'snare-top'], eqOverrides: { bass: EQ(50) } } } });
  const strat = id => ({ id, cat: 'VOCALS', title: id, body: 'x' });
  [A, B].forEach(t => { t.gear = t.ps.get('gearInventory'); t.sel = t.ps.get('selectedServiceChannels'); t.eq = t.ps.get('channelEqOverrides', {}); t.ps.get('customStrategies', []); });
  A.gear[0].status = 'Needs Attention'; A.ps.set('gearInventory', A.gear);
  B.gear[1].status = 'Faulty / Bypassed'; B.ps.set('gearInventory', B.gear);
  A.ps.set('customStrategies', [strat('s-a')]); B.ps.set('customStrategies', [strat('s-b')]);
  A.ps.set('selectedServiceChannels', [...A.sel, 17]); B.ps.set('selectedServiceChannels', [2, 3]); // B drops Ch 1, adds Ch 2
  A.ps.set('channelEqOverrides', { ...A.eq, lv: EQ(110) }); B.ps.set('channelEqOverrides', { ...B.eq, kick: EQ(40) });
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.gearInventory.map(g => g.status), ['Needs Attention', 'Faulty / Bypassed']);
  assert.deepEqual(doc.customStrategies.map(s => s.id), ['s-a', 's-b']);
  assert.deepEqual(doc.rigState[DEFAULT_RIG_ID].selectedChannels, ['kick-out', 'snare-top', 'lead-vocal'], 'in channel order');
  assert.deepEqual(doc.rigState[DEFAULT_RIG_ID].eqOverrides, { bass: EQ(50), 'lead-vocal': EQ(110), 'kick-in': EQ(40) });
  assert.deepEqual([...A.conflicts, ...B.conflicts], []);
});

test('merge: an EQ edit made before the page noticed a rig switch stays with the rig it was made on', () => {
  const { st, A, B } = twoTabs();
  A.ps.get('channelEqOverrides', {});
  B.ps.saveRigPreset(miniRig()); B.ps.setActiveRig('mini-rig');
  A.fire(); // not re-read yet
  A.ps.set('channelEqOverrides', { lv: EQ() });
  assert.deepEqual(st.json(STATE_KEY).rigState, { [DEFAULT_RIG_ID]: { eqOverrides: { 'lead-vocal': EQ() } } });
  assert.equal(st.json(STATE_KEY).rigs.activeRigId, 'mini-rig');
});

test('merge: a list with a repeated id is never merged item by item (nothing is silently dropped)', () => {
  const g = (name, status = 'Healthy') => ({ id: 'SAME', name, role: '', note: '', status });
  const { st, A, B } = twoTabs(undefined, { gearInventory: [g('one'), g('two')] });
  A.ps.get('gearInventory'); B.ps.get('gearInventory');
  A.ps.set('gearInventory', [g('one', 'Needs Attention'), g('two')]);
  B.ps.set('gearInventory', [g('one'), g('two', 'Needs Attention')]);
  assert.deepEqual(st.json(STATE_KEY).gearInventory, [g('one'), g('two', 'Needs Attention')]);
  assert.deepEqual(B.conflicts, ['gearInventory']);
});

// ── Failed saves + another tab ──

/* Tab A cannot write; tab B can (A's storage double fails only for A). */
function oneTabFull(plans) {
  const t = twoTabs(plans);
  const real = t.st;
  const state = { full: true };
  const gate = { getItem: k => real.getItem(k), removeItem: k => real.removeItem(k), key: i => real.key(i), get length() { return real.length; },
    setItem: (k, v) => { if (state.full) throw new Error('QuotaExceededError'); real.setItem(k, v); } };
  t.A.ps.storage = gate; t.A.ps.st = { ...t.A.ps.st, set: (k, v) => { try { gate.setItem(k, v); return true; } catch { return false; } } };
  return { ...t, state };
}

test('unsaved + another tab: the retry keeps both tabs\' edits, with or without a storage event in between', () => {
  for (const event of [true, false]) {
    const { A, B, state, byId } = oneTabFull();
    assert.equal(edit(A, l => { find(l, 'p1').notes = 'A unsaved'; }), false);
    edit(B, l => { find(l, 'p2').notes = 'B1'; find(l, 'p1').venue = 'B venue'; });
    if (event) A.sync();
    assert.equal(find(A.ps.latest().eventsList, 'p1').notes, 'A unsaved');
    assert.equal(find(A.ps.latest().eventsList, 'p2').notes, 'B1');
    B.read();
    edit(B, l => { find(l, 'p2').notes = 'B2'; }); // B goes on editing: A's older picture of p2 must not win
    if (event) A.sync();
    assert.equal(edit(A, l => { find(l, 'p3').notes = 'A second, also unsaved'; }), false);
    assert.equal(find(A.ps.exportDocument({ eventsList: A.events }).eventsList, 'p2').notes, 'B2', 'the backup has both');
    state.full = false;
    assert.equal(A.ps.set('recCheckedItems', { rec_1: true }), true, 'any later save retries');
    assert.deepEqual([byId('p1').notes, byId('p1').venue, byId('p2').notes, byId('p3').notes], ['A unsaved', 'B venue', 'B2', 'A second, also unsaved']);
    assert.equal(A.ps.unsaved.size, 0);
    assert.deepEqual([...A.conflicts, ...B.conflicts], []);
  }
});

test('unsaved + another tab: the same field → the unsaved edit wins once it is written, and the tab is told once', () => {
  const { A, B, state, byId } = oneTabFull();
  edit(A, l => { find(l, 'p1').notes = 'A unsaved'; });
  edit(B, l => { find(l, 'p1').notes = 'B'; });
  A.sync();
  assert.deepEqual(A.conflicts, ['eventsList/p1/notes']);
  state.full = false;
  A.ps.setPref('view', 'patch');
  assert.equal(byId('p1').notes, 'A unsaved');
  assert.equal(A.conflicts.length, 1);
});

test('unsaved + another tab: a plan the other tab deleted comes back with its edit and its ticks', () => {
  const { st, A, B, state, stored } = oneTabFull();
  B.ps.set('planChecks', { p2: { [FIRST_CHECK_ID]: true } });
  A.sync();
  edit(A, l => { find(l, 'p2').notes = 'A unsaved'; });
  B.read();
  edit(B, l => without(l, 'p2'));
  A.sync();
  assert.equal(find(A.events, 'p2').notes, 'A unsaved');
  assert.equal(A.checks.p2[FIRST_CHECK_ID], true);
  state.full = false;
  A.ps.setPref('view', 'patch');
  assert.deepEqual(stored().map(e => e.id), ['p1', 'p2', 'p3']);
  assert.deepEqual(st.json(STATE_KEY).planChecks, { p2: { [FIRST_CHECK_ID]: true } });
});

test('unsaved + another tab: a backup that could not be written still replaces when it is retried', () => {
  const { A, B, state, stored } = oneTabFull();
  assert.equal(A.ps.applyBackup({ eventsList: [plan('p1', { name: 'Restored' })], activeEventId: 'p1' }), false);
  edit(B, l => { find(l, 'p2').notes = 'B'; });
  A.sync();
  assert.deepEqual(A.events.map(e => e.name), ['Restored']);
  state.full = false;
  A.ps.setPref('view', 'patch');
  assert.deepEqual(stored(), [plan('p1', { name: 'Restored' })]);
});

test('unsaved on a fresh device: another tab\'s first save is merged, not replaced', () => {
  const st = new FakeStorage();
  const a = new PortalState(st, opts); a.load();
  const b = new PortalState(st, opts); b.load();
  const [la, lb] = [a, b].map(ps => ps.get('eventsList', clone(DEFAULT_EVENTS)));
  st.failSet = () => true;
  la[0].notes = 'A'; assert.equal(a.set('eventsList', la), false);
  st.failSet = null;
  lb[1].notes = 'B'; b.set('eventsList', lb);
  assert.equal(a.setPref('view', 'patch'), true);
  assert.deepEqual(st.json(STATE_KEY).eventsList.slice(0, 2).map(e => e.notes), ['A', 'B']);
});

// ── The open plan of each tab ──

test('open plan: selecting a plan in one tab does not switch the other; a reload keeps it; a new tab starts on the last one', () => {
  const { st, A, B } = twoTabs();
  assert.deepEqual([A.ps.openPlanId(), B.ps.openPlanId()], ['p1', 'p1']);
  A.ps.set('activeEventId', 'p2');
  B.sync();
  assert.deepEqual([A.ps.openPlanId(), B.ps.openPlanId()], ['p2', 'p1']);
  edit(B, l => { find(l, 'p1').notes = 'x'; });
  B.ps.set('activeEventId', 'p3');
  A.sync();
  assert.equal(A.ps.openPlanId(), 'p2');
  assert.equal(A.ps.exportDocument({ eventsList: A.events, activeEventId: 'p2' }).activeEventId, 'p2', 'a backup opens the plan this tab shows');
  const reloaded = new PortalState(st, { ...opts, tabStorage: A.ps.tab && { getItem: k => A.ps.tab.get(k), setItem: (k, v) => A.ps.tab.set(k, v), removeItem: k => A.ps.tab.remove(k) } });
  reloaded.load();
  assert.equal(reloaded.openPlanId(), 'p2');
  const fresh = new PortalState(st, { ...opts, tabStorage: new FakeStorage() }); fresh.load();
  assert.equal(fresh.openPlanId(), 'p3');
  // Session storage blocked: remembered for the visit.
  const blocked = new PortalState(st, { ...opts, tabStorage: new FakeStorage({}, { blocked: true }) }); blocked.load();
  blocked.set('activeEventId', 'p1');
  assert.equal(blocked.openPlanId(), 'p1');
});

test('open plan: deleted by another tab → the first available plan opens, and stays open', () => {
  const { st, A, B } = twoTabs();
  A.ps.set('activeEventId', 'p2');
  B.sync();
  B.events = without(B.events, 'p2');
  B.ps.update({ eventsList: B.events, activeEventId: 'p3' });
  A.sync();
  assert.equal(A.ps.openPlanId(A.events), 'p1', 'the first plan, not the one the other tab has open');
  assert.equal(B.ps.openPlanId(), 'p3');
  // The only plan is replaced by a blank one.
  B.ps.update({ eventsList: [plan('blank')], activeEventId: 'blank' });
  A.sync();
  assert.equal(A.ps.openPlanId(A.events), 'blank');
  // Opening a plan that was deleted a moment ago never stores a dangling id.
  A.ps.set('activeEventId', 'p2');
  assert.equal(st.json(STATE_KEY).activeEventId, undefined);
  assert.equal(A.ps.openPlanId(), 'blank');
});

// ───────────────────────── Soundcheck ticks per plan (planChecks) ─────────────────────────

const FLAT = { [FIRST_CHECK_ID]: true, [SECOND_CHECK_ID]: false };

test('planChecks: the flat ticks of a stored v1 or v2 document move to the open plan once', () => {
  for (const [activeEventId, target] of [['p2', 'p2'], [undefined, 'p1'], ['gone', 'p1']]) {
    for (const version of [{ schemaVersion: 1, stateVersion: 1 }, { schemaVersion: 2, stateVersion: 2 }]) {
      const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ ...version, eventsList: [plan('p1'), plan('p2')], activeEventId, checkedItems: FLAT }) });
      const r = loadOrMigrate(st, opts);
      assert.deepEqual(r.doc.planChecks, { [target]: FLAT });
      const doc = st.json(STATE_KEY);
      assert.deepEqual(doc.planChecks, { [target]: FLAT });
      assert.equal('checkedItems' in doc, false, 'the flat section is gone from storage');
      assert.equal(doc.schemaVersion, 2);
      st.writes = [];
      assert.deepEqual(loadOrMigrate(st, opts).doc, r.doc);
      assert.deepEqual(st.writes, [], 'a second load has nothing to do');
    }
  }
  // No plans saved: the built-in plans are in use.
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ schemaVersion: 2, stateVersion: 2, checkedItems: FLAT, activeEventId: DEFAULT_EVENTS[1].id }) });
  assert.deepEqual(loadOrMigrate(st, opts).doc.planChecks, { [DEFAULT_EVENTS[1].id]: FLAT });
});

test('planChecks: pre-v1.9 keys, with and without an open plan', () => {
  const raw = { agcm_events_v4: JSON.stringify([plan('p1'), plan('p2')]), sdu_checked_v35: JSON.stringify(FLAT) };
  assert.deepEqual(loadOrMigrate(new FakeStorage({ ...raw, agcm_active_ev_v4: 'p2' }), opts).doc.planChecks, { p2: FLAT });
  assert.deepEqual(loadOrMigrate(new FakeStorage(raw), opts).doc.planChecks, { p1: FLAT });
  assert.deepEqual(loadOrMigrate(new FakeStorage({ sdu_checked_v35: JSON.stringify(FLAT) }), opts).doc.planChecks, { [DEFAULT_EVENTS[0].id]: FLAT });
});

test('planChecks: v0, v1 and v2 backups with flat ticks', () => {
  const body = { eventsList: [plan('p1'), plan('p2')], activeEventId: 'p2', checkedItems: FLAT };
  for (const v of [{}, { schemaVersion: 1 }, { schemaVersion: 2 }]) {
    const r = validateBackup(JSON.stringify({ ...v, ...body }));
    assert.equal(r.ok, true, r.errors.join('; '));
    assert.deepEqual(r.value.planChecks, { p2: FLAT });
    assert.equal(r.value.checkedItems, undefined);
    assert.ok(!r.warnings.some(w => w.includes('checkedItems')), 'a normal upgrade needs no note');
  }
  // Ticks only: they belong to the plan open now (else the first plan in use).
  const only = JSON.stringify({ schemaVersion: 2, checkedItems: FLAT });
  assert.deepEqual(validateBackup(only, [plan('x'), plan('y')], { currentActiveId: 'y' }).value.planChecks, { y: FLAT });
  assert.deepEqual(validateBackup(only, [plan('x'), plan('y')]).value.planChecks, { x: FLAT });
  // A backup with its own plans never uses the id of the plan open now.
  assert.deepEqual(validateBackup(JSON.stringify({ ...body, activeEventId: undefined }), [], { currentActiveId: 'p2' }).value.planChecks, { p1: FLAT });
  assert.equal(validateBackup(JSON.stringify({ schemaVersion: 2, checkedItems: { [FIRST_CHECK_ID]: 1 } }), [plan('x')]).ok, false, 'still strict');
});

test('planChecks: wins over checkedItems when both are there; ticks of deleted plans are pruned; bad ticks rejected', () => {
  const both = { schemaVersion: 2, stateVersion: 2, eventsList: [plan('p1'), plan('p2')], activeEventId: 'p1', checkedItems: FLAT,
    planChecks: { p2: { [SECOND_CHECK_ID]: true, 'no-such-step': true }, gone: { [FIRST_CHECK_ID]: true } } };
  const kept = { p2: { [SECOND_CHECK_ID]: true } };
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify(both) });
  assert.deepEqual(loadOrMigrate(st, opts).doc.planChecks, kept);
  assert.equal(st.json(STATE_KEY).checkedItems, undefined);
  const r = validateBackup(JSON.stringify(both));
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.value.planChecks, kept);
  assert.ok(r.warnings.some(w => w.includes('checkedItems: ignored')) && r.warnings.some(w => w.includes('unknown plan "gone"')));
  // An empty planChecks (everything was reset) still wins.
  assert.deepEqual(validateBackup(JSON.stringify({ ...both, planChecks: {} })).value.planChecks, {});
  for (const bad of [[], { p1: 'x' }, { p1: { [FIRST_CHECK_ID]: 'yes' } }]) assert.equal(validateBackup(JSON.stringify({ ...both, planChecks: bad })).ok, false);
  // Deleting a plan in the portal takes its ticks along, in the same write.
  const ps = new PortalState(st, opts); ps.load();
  st.writes = [];
  ps.set('eventsList', [plan('p1')]);
  assert.deepEqual(st.json(STATE_KEY).planChecks, {});
  assert.equal(st.writes.length, 1);
  assert.throws(() => ps.set('checkedItems', FLAT), /Unknown PortalState section/);
});

test('planChecks: a backup round-trips every plan\'s ticks and drops nothing', () => {
  const checks = { p1: { [FIRST_CHECK_ID]: true }, p2: FLAT };
  const { A } = twoTabs([plan('p1'), plan('p2')], { planChecks: checks });
  const text = JSON.stringify(A.ps.exportDocument({ eventsList: A.events, activeEventId: 'p2', planChecks: A.checks }));
  assert.equal(JSON.parse(text).checkedItems, undefined);
  const r = validateBackup(text);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.warnings, []);
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ schemaVersion: 2, stateVersion: 2, eventsList: [plan('p1')], planChecks: { p1: { [SECOND_CHECK_ID]: true } } }) });
  const ps = new PortalState(st, opts); ps.load();
  assert.equal(ps.applyBackup(r.value), true);
  assert.deepEqual(st.json(STATE_KEY).planChecks, checks, 'replaced, not merged');
  assert.equal(ps.openPlanId(), 'p2');
});

// ───────────────────────── Backups ─────────────────────────

test('restore: legacy v0 backup (no schemaVersion)', () => {
  const v0 = JSON.stringify({ eventsList: customEventsV1, activeEventId: 'ev_custom', checkedItems: { [FIRST_CHECK_ID]: true },
    customStrategies: null, gearInventory: [], handoverNotes: { techhead: { text: 'note', savedAt: '1' } } });
  const r = validateBackup(v0);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.equal(r.legacy, true);
  assert.equal(r.upgradedFrom, 0);
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.set('gearInventory', [{ id: 'G', name: 'Old', role: '', note: '', status: 'Healthy' }]);
  const v = { ...r.value, gearInventory: undefined }; // the portal maps an empty gear list to "use defaults"
  assert.equal(ps.applyBackup(v), true);
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.eventsList, customEventsV2);
  assert.equal(doc.activeEventId, 'ev_custom');
  assert.deepEqual(doc.planChecks, { ev_custom: { [FIRST_CHECK_ID]: true } });
  assert.equal(doc.gearInventory, undefined);
  assert.deepEqual(doc.handoverNotes, { techhead: { text: 'note', savedAt: '1' } });
});

test('restore: v1 backup exported by the v1.8–v1.12 portal is upgraded; other rigs keep their state', () => {
  const v1 = JSON.stringify({ schemaVersion: 1, app: BACKUP_APP_ID, exportedAt: '2026-11-30T08:00:00.000Z',
    eventsList: customEventsV1, activeEventId: 'ev_custom', checkedItems: {}, recCheckedItems: { rec_2: true },
    customStrategies: [], gearInventory: JSON.parse(legacyKeys().sdu_gear_v35), selectedServiceChannels: [1, 2, 3],
    channelEqOverrides: { ch28: EQ(150) }, masteringState: null, calcState: { dist: 3.2, temp: 28, xover: 90, bpm: null }, handoverNotes: {} });
  const r = validateBackup(v1);
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.equal(r.legacy, false);
  assert.equal(r.upgradedFrom, 1);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.value.calcState, { dist: 3.2, temp: 28, xover: 90 });
  assert.deepEqual(r.value.eventsList, customEventsV2);
  assert.equal(r.value.rigs, undefined, 'an old backup does not reset the saved rigs');
  assert.deepEqual(r.value.rigState, { [DEFAULT_RIG_ID]: { selectedChannels: ['kick-in', 'kick-out', 'snare-top'], eqOverrides: { 'snare-bottom': EQ(150) } } });

  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  ps.saveRigPreset(miniRig());
  ps.setRigState('mini-rig', { selectedChannels: ['bass'] });
  assert.equal(ps.applyBackup(r.value), true);
  const doc = st.json(STATE_KEY);
  assert.deepEqual(doc.rigState['mini-rig'], { selectedChannels: ['bass'] });
  assert.deepEqual(doc.rigState[DEFAULT_RIG_ID].selectedChannels, ['kick-in', 'kick-out', 'snare-top']);
  assert.ok(doc.rigs.presets['mini-rig']);

  // v1 numeric channels are still bounded: an out-of-range channel rejects the backup.
  const bad = validateBackup(JSON.stringify({ schemaVersion: 1, selectedServiceChannels: [1, 40] }));
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(e => e.includes('selectedServiceChannels[1]')));
});

test('restore: v2 export round-trips (custom rig + per-rig state); prefs alone are not a backup; newer schema rejected; bad backup rejected whole', () => {
  const st = new FakeStorage(legacyKeys());
  const ps = new PortalState(st, opts); ps.load();
  ps.saveRigPreset(miniRig());
  ps.setRigState('mini-rig', { selectedChannels: ['bass', 'pastor'] });
  const exported = ps.exportDocument({ eventsList: customEventsV1, selectedServiceChannels: [1, 17], channelEqOverrides: {} });
  assert.equal(exported.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.equal(exported.selectedServiceChannels, undefined, 'v1 view names are exported as rigState');
  assert.deepEqual(exported.rigState[DEFAULT_RIG_ID], { selectedChannels: ['kick-in', 'lead-vocal'], eqOverrides: {} });
  assert.deepEqual(exported.eventsList, customEventsV2);
  const r = validateBackup(JSON.stringify(exported));
  assert.equal(r.ok, true, r.errors.join('; '));
  assert.deepEqual(r.warnings, []);
  assert.equal(r.upgradedFrom, null);
  assert.deepEqual(r.value.recCalcState, JSON.parse(legacyKeys().agcm_rec_calc_v1));
  assert.deepEqual(r.value.rigs.presets['mini-rig'], miniRig());
  assert.deepEqual(r.value.rigState['mini-rig'], { selectedChannels: ['bass', 'pastor'] });
  // Restoring on a fresh device brings the custom rig and its state along.
  const st2 = new FakeStorage();
  const ps2 = new PortalState(st2, opts); ps2.load();
  assert.equal(ps2.applyBackup(r.value), true);
  assert.deepEqual(ps2.listRigs().map(x => x.id), [DEFAULT_RIG_ID, 'mini-rig']);
  assert.deepEqual(ps2.getRigState('mini-rig'), { selectedChannels: ['bass', 'pastor'] });

  assert.equal(validateBackup(JSON.stringify({ schemaVersion: 2, prefs: { view: 'patch' } })).ok, false);
  assert.equal(validateBackup(JSON.stringify({ schemaVersion: 3, eventsList: customEventsV2 })).ok, false);
  const bad = validateBackup(JSON.stringify({ schemaVersion: 2, eventsList: customEventsV2, checkedItems: { [FIRST_CHECK_ID]: 'yes' } }));
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(e => e.includes('true or false')));
  // A bad preference never rejects an otherwise good backup.
  const prefWarn = validateBackup(JSON.stringify({ schemaVersion: 2, checkedItems: {}, prefs: { view: 'gone' } }));
  assert.equal(prefWarn.ok, true);
  assert.ok(prefWarn.warnings.length > 0);
});

test('restore: strict v2 checks for rigs, rigState and plans', () => {
  const ok = { schemaVersion: 2, eventsList: [{ id: 'e', name: 'E', cues: [{ seg: 'no id yet' }], crew: [{ role: 'FOH Console Engineer', person: '' }] }] };
  const good = validateBackup(JSON.stringify(ok));
  assert.equal(good.ok, true, good.errors.join('; '));
  assert.deepEqual(good.value.eventsList[0].cues.map(c => c.id), ['cue-1'], 'missing ids are filled, not errors');
  assert.deepEqual(good.value.eventsList[0].crew.map(c => c.roleId), ['foh-engineer']);
  assert.equal(good.value.eventsList[0].rigId, DEFAULT_RIG_ID);

  const cases = [
    [{ rigState: { [DEFAULT_RIG_ID]: { selectedChannels: ['kick-in', 'no-such-channel'] } } }, 'must be a channel id of rig "agcm-default"'],
    [{ rigState: { [DEFAULT_RIG_ID]: { selectedChannels: [3] } } }, 'must be a channel id'],
    [{ rigState: { [DEFAULT_RIG_ID]: { eqOverrides: { 'lead-vocal': { hpf: 999, gains: [0, 0, 0, 0], freqs: [100, 200, 300, 400], qs: [1, 1, 1, 1] } } } } }, 'hpf must be between 20 and 400'],
    [{ eventsList: [{ id: 'e', name: 'E', rigId: 'gone' }] }, 'is not a known rig'],
    [{ eventsList: [{ id: 'e', name: 'E', cues: [{ id: 'a', seg: 'x' }, { id: 'a', seg: 'y' }] }] }, 'duplicates cue id'],
    [{ eventsList: [{ id: 'e', name: 'E', crew: [{ roleId: 'Bad Id', role: 'x' }] }] }, 'is not a valid role id'],
    [{ rigs: { activeRigId: 'gone' }, checkedItems: {} }, 'activeRigId "gone" is not a known rig'],
    [{ rigs: { presets: { 'mini-rig': { ...miniRig(), builtIn: true } } }, checkedItems: {} }, 'builtIn must be false'],
    [{ rigs: { presets: { other: miniRig() } }, checkedItems: {} }, 'must equal its key'],
    [{ rigs: { presets: { 'mini-rig': { ...miniRig(), channels: [] } } }, checkedItems: {} }, 'must list exactly 16 channels']
  ];
  for (const [extra, msg] of cases) {
    const r = validateBackup(JSON.stringify({ schemaVersion: 2, ...extra }));
    assert.equal(r.ok, false, `rejected: ${msg}`);
    assert.ok(r.errors.some(e => e.includes(msg)), `expected "${msg}" in ${JSON.stringify(r.errors)}`);
  }
  // Safely ignored (warnings): a stored copy of a built-in rig, state for an unknown rig, an unpatchable channel.
  const warn = validateBackup(JSON.stringify({ schemaVersion: 2, rigs: { presets: { [DEFAULT_RIG_ID]: AGCM_DEFAULT_RIG } },
    rigState: { ghost: {}, [DEFAULT_RIG_ID]: { selectedChannels: ['open-18', 'bass'] } } }));
  assert.equal(warn.ok, true, warn.errors.join('; '));
  assert.deepEqual(warn.value.rigs.presets, {}, 'built-ins are never stored');
  assert.deepEqual(warn.value.rigState, { [DEFAULT_RIG_ID]: { selectedChannels: ['bass'] } });
  assert.equal(warn.warnings.length, 3);
});

// ───────────────────────── Rig preset files ─────────────────────────

test('preset export: { format, formatVersion, preset } for built-in and saved rigs', () => {
  const file = exportRigPreset(emptyRigs(), DEFAULT_RIG_ID, { now });
  assert.deepEqual(Object.keys(file), ['format', 'formatVersion', 'exportedAt', 'preset']);
  assert.equal(file.format, 'agcm-rig');
  assert.equal(file.formatVersion, 1);
  assert.deepEqual(file.preset, AGCM_DEFAULT_RIG);
  assert.notEqual(file.preset, AGCM_DEFAULT_RIG, 'a copy, never the built-in object');
  assert.equal(exportRigPreset(emptyRigs(), 'nope'), null);
  const parsed = parseRigPresetFile(rigPresetFileText(emptyRigs(), DEFAULT_RIG_ID, { now }));
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  assert.deepEqual(parsed.warnings, []);
});

test('preset import: never overwrites — ids get "-2", names get " (2)", builtIn becomes false', () => {
  let rigs = emptyRigs();
  const text = rigPresetFileText(rigs, DEFAULT_RIG_ID, { now });
  const a = importRigPreset(rigs, text);
  assert.equal(a.ok, true, a.errors.join('; '));
  assert.equal(a.preset.id, 'agcm-default-2');
  assert.equal(a.preset.name, `${AGCM_DEFAULT_RIG.name} (2)`);
  assert.equal(a.preset.builtIn, false);
  assert.deepEqual(a.renamed, { fromId: DEFAULT_RIG_ID, id: 'agcm-default-2', fromName: AGCM_DEFAULT_RIG.name, name: `${AGCM_DEFAULT_RIG.name} (2)` });
  assert.ok(a.warnings.some(w => w.includes('built-in')));
  assert.deepEqual(BUILT_IN_RIGS[DEFAULT_RIG_ID], AGCM_DEFAULT_RIG, 'built-in untouched');
  assert.deepEqual(rigs, emptyRigs(), 'input rigs never mutated');
  rigs = a.rigs;
  const b = importRigPreset(rigs, text);
  assert.equal(b.preset.id, 'agcm-default-3');
  assert.equal(b.preset.name, `${AGCM_DEFAULT_RIG.name} (3)`);
  rigs = b.rigs;
  const c = importRigPreset(rigs, rigFile(miniRig()));
  assert.equal(c.ok, true);
  assert.equal(c.renamed, null, 'no collision, no rename');
  const d = importRigPreset(c.rigs, rigFile(miniRig()));
  assert.deepEqual([d.preset.id, d.preset.name], ['mini-rig-2', 'Mini Rig (2)']);
  assert.deepEqual(listRigPresets(d.rigs).map(p => p.id), [DEFAULT_RIG_ID, 'agcm-default-2', 'agcm-default-3', 'mini-rig', 'mini-rig-2']);
  // Imported presets are valid rigs and round-trip through export.
  const again = parseRigPresetFile(rigPresetFileText(d.rigs, 'mini-rig-2', { now }));
  assert.deepEqual(again.preset, d.preset);
  assert.deepEqual(validateRig(d.preset), []);
});

test('preset import: strict validation rejects the whole file and saves nothing', () => {
  const rigs = emptyRigs();
  const broken = miniRig();
  broken.channels[3].port = 99;
  delete broken.recording;
  const cases = [
    ['', 'empty'],
    ['{nope', 'not valid JSON'],
    ['[]', 'JSON object'],
    [JSON.stringify({ format: 'something-else', formatVersion: 1, preset: miniRig() }), 'format must be "agcm-rig"'],
    [JSON.stringify({ format: 'agcm-rig', formatVersion: 2, preset: miniRig() }), 'newer portal'],
    [JSON.stringify({ format: 'agcm-rig', formatVersion: 0, preset: miniRig() }), 'formatVersion'],
    [JSON.stringify({ format: 'agcm-rig', formatVersion: 1 }), 'preset must be an object'],
    [rigFile(broken), 'preset.channels[3].port'],
    [rigFile({ ...miniRig(), id: 'Not A Slug' }), 'preset.id'],
    [rigFile({ ...miniRig(), name: 'x'.repeat(200) }), 'at most 120 characters'],
    ['x'.repeat(600000), 'too large']
  ];
  for (const [text, msg] of cases) {
    const r = importRigPreset(rigs, text);
    assert.equal(r.ok, false, `rejected: ${msg}`);
    assert.ok(r.errors.some(e => e.includes(msg)), `expected "${msg}" in ${JSON.stringify(r.errors)}`);
    assert.equal(r.rigs, rigs, 'rigs unchanged');
  }
  assert.ok(parseRigPresetFile(rigFile(broken)).errors.some(e => e.startsWith('preset.recording')));
  const extra = parseRigPresetFile(JSON.stringify({ format: 'agcm-rig', formatVersion: 1, preset: miniRig(), junk: 1 }));
  assert.equal(extra.ok, true);
  assert.ok(extra.warnings.some(w => w.includes('junk')));
});

test('rig management: built-in rigs cannot be saved over, deleted or stored; edits need overwrite', () => {
  let rigs = emptyRigs();
  assert.ok(saveRigPreset(rigs, { ...clone(AGCM_DEFAULT_RIG) }).errors[0].includes('built-in'));
  assert.ok(saveRigPreset(rigs, { ...clone(AGCM_DEFAULT_RIG), builtIn: false }).errors[0].includes('cannot be overwritten'));
  assert.ok(saveRigPreset(rigs, { ...miniRig(), builtIn: true }).errors[0].includes('built-in'));
  assert.equal(deleteRigPreset(rigs, DEFAULT_RIG_ID).ok, false);
  assert.equal(setActiveRig(rigs, 'nope').ok, false);
  const saved = saveRigPreset(rigs, miniRig());
  assert.equal(saved.ok, true);
  rigs = saved.rigs;
  assert.deepEqual(Object.keys(rigs.presets), ['mini-rig'], 'built-ins are never copied into presets');
  const renamed = { ...miniRig(), name: 'Mini Rig v2' };
  assert.equal(saveRigPreset(rigs, renamed).ok, false, 'taken id without overwrite');
  rigs = saveRigPreset(rigs, renamed, { overwrite: true }).rigs;
  assert.equal(rigs.presets['mini-rig'].name, 'Mini Rig v2');
  const dup = duplicateRigPreset(rigs, DEFAULT_RIG_ID);
  assert.equal(dup.ok, true);
  assert.deepEqual([dup.preset.id, dup.preset.builtIn], ['agcm-default-copy', false]);
  assert.equal(dup.preset.name, `${AGCM_DEFAULT_RIG.name} (2)`);
  rigs = setActiveRig(dup.rigs, 'mini-rig').rigs;
  const del = deleteRigPreset(rigs, 'mini-rig');
  assert.equal(del.rigs.activeRigId, DEFAULT_RIG_ID, 'deleting the active rig falls back to the default');
});

test('PortalState rig import persists, survives reload and refuses invalid files without writing', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  const r = ps.importRigPreset(rigFile(miniRig()));
  assert.equal(r.ok, true);
  assert.equal(r.stored, true);
  const reloaded = new PortalState(st, opts); reloaded.load();
  assert.deepEqual(reloaded.listRigs().map(x => x.id), [DEFAULT_RIG_ID, 'mini-rig']);
  assert.equal(JSON.parse(reloaded.exportRigPreset('mini-rig')).preset.name, 'Mini Rig');
  st.writes = [];
  const bad = reloaded.importRigPreset('{"format":"agcm-rig","formatVersion":1,"preset":{}}');
  assert.equal(bad.ok, false);
  assert.equal(bad.stored, false);
  assert.deepEqual(st.writes, []);
  assert.ok(SECTION_KEYS.indexOf('rigs') < SECTION_KEYS.indexOf('rigState') && SECTION_KEYS.indexOf('rigState') < SECTION_KEYS.indexOf('eventsList'), 'rigs validate first');
});

// ───────────────────────── Rig editor saves (Batch 5) ─────────────────────────

test('rename: saved rigs only, unique names (case-insensitive), id and per-rig state unchanged, survives reload', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  assert.ok(ps.saveRigPreset(miniRig()).ok);
  assert.ok(ps.saveRigPreset(miniRig('other-rig', 'Other Rig')).ok);
  ps.setActiveRig('mini-rig');
  ps.set('selectedServiceChannels', [1, 2]);
  assert.equal(ps.renameRigPreset(DEFAULT_RIG_ID, 'Mine').ok, false, 'built-in rigs cannot be renamed');
  assert.equal(ps.renameRigPreset('ghost', 'Mine').ok, false);
  assert.equal(ps.renameRigPreset('mini-rig', '   ').ok, false);
  assert.equal(ps.renameRigPreset('mini-rig', 'x'.repeat(121)).ok, false);
  assert.match(ps.renameRigPreset('mini-rig', 'other rig').errors[0], /already called/);
  assert.match(ps.renameRigPreset('mini-rig', AGCM_DEFAULT_RIG.name.toUpperCase()).errors[0], /already called/, 'built-in names are taken too');
  st.writes = [];
  const r = ps.renameRigPreset('mini-rig', '  Dining Hall Rig  ');
  assert.equal(r.ok, true);
  assert.equal(r.preset.name, 'Dining Hall Rig', 'trimmed');
  assert.ok(st.writes.length > 0);
  assert.equal(ps.renameRigPreset('mini-rig', 'dining hall rig').ok, true, 'a rig may change the case of its own name');
  const reloaded = new PortalState(st, opts); reloaded.load();
  assert.equal(reloaded.activeRigId(), 'mini-rig', 'the id never changes');
  assert.equal(reloaded.listRigs().find(x => x.id === 'mini-rig').name, 'dining hall rig');
  assert.deepEqual(reloaded.get('selectedServiceChannels'), [1, 2], 'patch selection is kept');
});

test('editor saves: moving and removing channels keeps selections and EQ edits keyed by channel id', () => {
  const st = new FakeStorage();
  const ps = new PortalState(st, opts); ps.load();
  assert.ok(ps.saveRigPreset(miniRig()).ok);
  ps.setActiveRig('mini-rig');
  const base = clone(AGCM_DEFAULT_RIG);
  const keyOf = id => base.channels.find(c => c.id === id).key;
  ps.set('selectedServiceChannels', [1, 2, 3]);                           // kick-in, kick-out, snare-top
  ps.set('channelEqOverrides', { [keyOf('snare-top')]: EQ(120) });
  const current = () => clone(ps.doc.rigs.presets['mini-rig']);
  // Move Kick In below Kick Out: the ids follow the channels, so the selection is the same three channels.
  assert.ok(ps.saveRigPreset(Ed.moveChannel(current(), 'kick-in', 1), { overwrite: true }).ok);
  assert.deepEqual(st.json(STATE_KEY).rigState['mini-rig'].selectedChannels, ['kick-in', 'kick-out', 'snare-top']);
  assert.deepEqual([...ps.get('selectedServiceChannels')].sort((a, b) => a - b), [1, 2, 3]);
  // Remove Kick Out: Snare Top is now Ch 2 and keeps its EQ edit.
  assert.ok(ps.saveRigPreset(Ed.removeChannel(current(), 'kick-out'), { overwrite: true }).ok);
  assert.deepEqual([...ps.get('selectedServiceChannels')].sort((a, b) => a - b), [1, 2]);
  assert.deepEqual(ps.get('channelEqOverrides'), { [keyOf('snare-top')]: EQ(120) });
  assert.equal(ps.activeRig().channels.find(c => c.id === 'snare-top').ch, 2);
  // The built-in rig's own state is never touched by edits to a saved copy.
  assert.equal(ps.getRigState(DEFAULT_RIG_ID).selectedChannels, undefined);
  // An invalid edit is refused and nothing is written.
  st.writes = [];
  const broken = current(); broken.channels[0].name = '';
  assert.equal(ps.saveRigPreset(broken, { overwrite: true }).ok, false);
  assert.deepEqual(st.writes, []);
});

test('tempo field: half-typed values are ignored, leaving the field clamps, an empty field keeps the last tempo', () => {
  assert.deepEqual(['1', '12', '120', '', '-', 'abc', '221', '39.9', '40', '220'].map(typedBpm), [null, null, 120, null, null, null, null, null, 40, 220]);
  assert.equal(clampBpm('1', 76), 40);
  assert.equal(clampBpm('999', 76), 220);
  assert.equal(clampBpm('0', 76), 40);
  for (const empty of ['', ' ', undefined, null, 'abc']) assert.equal(clampBpm(empty, 92), 92);
});

test('page templates: names and rig tokens fill in, follow the rig, fall back to "—" and are escaped as HTML', () => {
  const rig = deriveRig(AGCM_DEFAULT_RIG);
  const LV = 'Ch {ch:lead-vocal} (LV) and Ch {ch:bv4} (BV 4)';
  assert.equal(fillTemplate(LV, {}, rig), 'Ch 17 (LV) and Ch 25 (BV 4)');
  const moved = deriveRig(Ed.moveChannel({ ...clone(AGCM_DEFAULT_RIG), id: 'moved', builtIn: false }, 'lead-vocal', -1));
  assert.equal(fillTemplate(LV, {}, moved), 'Ch 16 (LV) and Ch 25 (BV 4)');
  const without = deriveRig(Ed.removeChannel({ ...clone(AGCM_DEFAULT_RIG), id: 'less', builtIn: false }, 'bv4'));
  assert.equal(fillTemplate(LV, {}, without), 'Ch 17 (LV) and Ch — (BV 4)');
  assert.equal(fillTemplate('{brand} {unknown} {not a name}', { brand: '<i>A&B</i>' }, rig), '<i>A&B</i> {unknown} {not a name}');
  assert.equal(fillTemplate('<b>{brand}</b>', { brand: '<i>A&B</i>' }, rig, true), '<b>&lt;i&gt;A&amp;B&lt;/i&gt;</b>');
  const hostile = clone(AGCM_DEFAULT_RIG);
  hostile.buses[0].name = '<img src=x>';
  assert.equal(fillTemplate('{bus:subs|name}', {}, deriveRig(hostile), true), '&lt;img src=x&gt;', 'rig text from an imported preset is escaped too');
});

test('module registry: 7 tools, legacy hashes and saved views always resolve to a real module', () => {
  assert.deepEqual(PORTAL_MODULE_IDS, ['planner', 'patch', 'channels', 'checklist', 'recording', 'reference', 'gear']);
  // Every legacy id of the v1.14 ten-module layout (and every alias) points at a current module and one of its sections.
  for (const [legacy, route] of Object.entries(LEGACY_PORTAL_ROUTES)) {
    assert.ok(PORTAL_MODULE_IDS.includes(route.view), `${legacy} → ${route.view}`);
    if (route.section) assert.ok(PORTAL_MODULES.find(m => m.id === route.view).sections.some(s => s.id === route.section), `${legacy} → #${route.section}`);
    assert.deepEqual(resolvePortalRoute('#' + legacy), route);
  }
  for (const old of ['mastering', 'recording', 'matrix', 'forensics', 'calculators', 'sop']) assert.ok(resolvePortalRoute(old), old);
  assert.deepEqual(resolvePortalRoute('masking'), { view: 'reference', section: 'ref-masking' });
  assert.deepEqual(resolvePortalRoute('REF-STRATEGIES'), { view: 'reference', section: 'ref-strategies' });
  assert.deepEqual(resolvePortalRoute('gear'), { view: 'gear', section: null });
  assert.equal(resolvePortalRoute('nope'), null);
  assert.equal(resolvePortalRoute(''), null);

  // A saved "view" preference from the old layout is kept as the module that holds it now (not dropped).
  const st = new FakeStorage({ [STATE_KEY]: JSON.stringify({ schemaVersion: 2, stateVersion: 2, checkedItems: {}, prefs: { view: 'mastering' } }) });
  const ps = new PortalState(st, opts); ps.load();
  assert.equal(ps.getPref('view'), 'recording');
  const restored = validateBackup(JSON.stringify({ schemaVersion: 2, checkedItems: {}, prefs: { view: 'calculators' } }));
  assert.equal(restored.ok, true);
  assert.equal(restored.value.prefs.view, 'reference');
  assert.equal(validateBackup(JSON.stringify({ schemaVersion: 2, checkedItems: {}, prefs: { view: 'gone' } })).value.prefs.view, undefined);
});
