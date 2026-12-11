#!/usr/bin/env node
/* =========================================================
   AGCM - KNUST rig engine tests (developer-only; not deployed). No dependencies: node:test + node:assert.
   Usage:  node scripts/test-rig.mjs
   Covers: the built-in "agcm-default" preset against the agcm-rig v1 schema and against the real
   rig it was migrated from (every channel, port, bus, output, DCA and fault), schema rejections,
   deriveRig() fault/port derivation (default rig and edited rigs), the {token} resolver, the
   data/hardware.js compatibility layer, and zero unresolved placeholders / zero hard-coded rig
   numbers in every content module, for the default rig and for an edited one.
   ========================================================= */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGCM_DEFAULT_RIG } from '../data/rigs/agcm-default.js';
import { validateRig, assertValidRig, RigValidationError, RIG_SCHEMA, RIG_SCHEMA_VERSION } from '../js/rig/schema.js';
import { deriveRig, channelById, isPatchable } from '../js/rig/derive.js';
import { resolveTokens, resolveDeep, findUnresolved, formatRanges } from '../js/rig/tokens.js';
import * as HW from '../data/hardware.js';
import * as checklists from '../data/content/checklists.js';
import * as strategies from '../data/content/strategies.js';
import * as sops from '../data/content/sops.js';
import * as defaults from '../data/content/defaults.js';
import * as eqGuides from '../data/content/eq-guides.js';

const CONTENT = {
  'data/content/checklists.js': checklists,
  'data/content/strategies.js': strategies,
  'data/content/sops.js': sops,
  'data/content/defaults.js': defaults,
  'data/content/eq-guides.js': eqGuides
};
const edit = fn => { const p = structuredClone(AGCM_DEFAULT_RIG); fn(p); return p; };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const strings = v => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
// Hard-coded rig numbers that must be written as tokens in content templates.
const HARD_CODED = /\b(?:Ch|Ports?|Analog|Fader)\s+\d|\bMIX\s+\d|\bOut(?:put)?s?\s+[A-H]\b|\b[A-H]=/;

/* Console output captured while running fn (for "no warnings" assertions). */
function captureWarnings(fn) {
  const warnings = [];
  const real = console.warn;
  console.warn = (...a) => warnings.push(a.join(' '));
  try { return { result: fn(), warnings }; } finally { console.warn = real; }
}

const R = deriveRig(AGCM_DEFAULT_RIG);

// ── The real rig, as it stood in data/hardware.js before the migration (ch, name, live port) ──
const REAL_INPUTS = [
  [1, 'Kick In', 1], [2, 'Kick Out', 2], [3, 'Snare Top', 3], [4, 'Snare Bottom', 4], [5, 'Rack Tom 1', 5],
  [6, 'Rack Tom 2', 6], [7, 'Rack Tom 3', 7], [8, 'Floor Tom', 8], [9, 'Bass Guitar', 9], [10, 'Electric Guitar', 10],
  [11, 'Main Keys', 11], [12, 'Aux Keys', 12], [13, 'Saxophone', 13], [14, 'Trumpet', 14], [15, 'Loops / Stems', 15],
  [16, 'Pastor', 16], [17, 'Lead Vocal', 17],
  [18, 'Open (Port 18 Broken)', null], [19, 'Open (Port 19 Broken)', null], [20, 'Open (Port 20 Broken)', null], [21, 'Open (Port 21 Broken)', null],
  [22, 'BV 1 (Soprano)', 22], [23, 'BV 2 (Soprano)', 23], [24, 'BV 3 (Alto)', 24], [25, 'BV 4 (Alto)', 25], [26, 'BV 5 (Tenor)', 26], [27, 'BV 6 (Tenor)', 27],
  [28, 'Open (Port 28 Spare)', 28], [29, 'Open (Ch 29)', null], [30, 'Open (Port 30 Broken)', null], [31, 'Open (Port 31 Broken)', null],
  [32, 'Playback', 29]
];
const REAL_BUSES = [['MIX 1', 'SUBS', 'Output C - Subs', 'ACTIVE'], ['MIX 2', 'Open', 'Unassigned (Open)', 'OPEN'], ['MIX 3', 'BAND MONITOR', 'Output H - Band Monitor', 'ACTIVE'],
  ['MIX 4', 'BV MONITOR', 'Output F - BV Monitors', 'ACTIVE'], ['MIX 5', 'MAIN L', 'Output A - Main PA Left', 'ACTIVE'], ['MIX 6', 'MAIN R', 'Output B - Main PA Right', 'ACTIVE'],
  ['MIX 7', 'DELAY L', 'Output D - Delay Left', 'ACTIVE'], ['MIX 8', 'DELAY R', 'Output E - Delay Right', 'ACTIVE']];
const REAL_OUTPUTS = [['A', 'MIX 5 - MAIN L'], ['B', 'MIX 6 - MAIN R'], ['C', 'MIX 1 - SUBS'], ['D', 'MIX 7 - DELAY L'], ['E', 'MIX 8 - DELAY R'],
  ['F', 'MIX 4 - BV MONITOR'], ['G', 'Aux / Event Dependent'], ['H', 'MIX 3 - BAND MONITOR']];
// js/portal/main.js PATCH_PRESETS, resolved (it still keeps its own copy until the portal reads the rig).
const PORTAL_PATCH_PRESETS = {
  full_sunday: [...range(1, 17), ...range(22, 27), 32],
  midweek_compact: [1, 3, 5, 8, 9, 10, 11, 12, 16, 17, 22, 23, 24, 25, 26, 27, 32],
  acoustic_prayer: [9, 11, 16, 17, 22, 23, 24, 26, 32],
  all_31: [...range(1, 17), ...range(22, 28), 32]
};

// ───────────────────────── Schema ─────────────────────────

test('agcm-default is a valid built-in agcm-rig v1 preset', () => {
  assert.deepEqual(validateRig(AGCM_DEFAULT_RIG), []);
  assert.equal(AGCM_DEFAULT_RIG.schema, RIG_SCHEMA);
  assert.equal(AGCM_DEFAULT_RIG.schemaVersion, RIG_SCHEMA_VERSION);
  assert.equal(AGCM_DEFAULT_RIG.id, 'agcm-default');
  assert.equal(AGCM_DEFAULT_RIG.builtIn, true);
  assert.doesNotThrow(() => assertValidRig(AGCM_DEFAULT_RIG));
});

test('schema rejects broken presets with readable paths', () => {
  const cases = [
    [p => { p.schema = 'other'; }, /^schema:/],
    [p => { p.schemaVersion = 2; }, /^schemaVersion:/],
    [p => { p.id = 'Not A Slug'; }, /^id:/],
    [p => { p.channels.pop(); }, /^channels: must list exactly 32/],
    [p => { p.channels[1].id = p.channels[0].id; }, /duplicate id "kick-in"/],
    [p => { p.channels[1].key = 'kick'; }, /duplicate key "kick"/],
    [p => { p.channels[2].port = 1; }, /duplicate stagebox port 1/],
    [p => { p.channels[0].port = 33; }, /^channels\[0\]\.port:/],
    [p => { p.channels[4].ch = 99; }, /^channels\[4\]\.ch: must be 5/],
    [p => { p.faults.deadInputs.push(40); }, /^faults\.deadInputs\[7\]:/],
    [p => { p.faults.brokenFaders = [0]; }, /^faults\.brokenFaders\[0\]:/],
    [p => { p.faults.faultyBuses = ['nope']; }, /unknown bus "nope"/],
    [p => { p.outputs[0].bus = 'nope'; }, /^outputs\[0\]\.bus: unknown bus/],
    [p => { p.outputs[1].bus = 'main-l'; }, /one output per bus/],
    [p => { p.outputs[0].port = 'Z'; }, /^outputs\[0\]\.port:/],
    [p => { delete p.outputs[6].consoleOut; }, /^outputs\[6\]\.consoleOut:/],
    [p => { p.dcas[0].channels.push('ghost'); }, /unknown channel "ghost"/],
    [p => { p.patchPresets.midweek_compact.channels.push('ghost'); }, /patchPresets\.midweek_compact\.channels\[17\]: unknown channel/],
    [p => { p.eqPresets.nokey = p.eqPresets.lv; }, /^eqPresets\.nokey: is not a channels\[\]\.key/],
    [p => { p.eqPresets.lv.eq[0].gain = 'loud'; }, /^eqPresets\.lv\.eq\[0\]\.gain:/],
    [p => { p.recording.sampleRateHz = 12345; }, /^recording\.sampleRateHz:/],
    [p => { p.recording.bitDepth = 20; }, /^recording\.bitDepth:/],
    [p => { p.venues.primary = 'Somewhere Else'; }, /^venues\.primary:/],
    [p => { p.console.rescueChannel = 'ghost'; }, /^console\.rescueChannel:/],
    [p => { p.channels[31].homePort = 29; }, /homePort: only needed when it differs/],
    [p => { p.channels[30].openSlot = false; }, /openSlot: must be true or left out/]
  ];
  for (const [mutate, expected] of cases) {
    const errors = validateRig(edit(mutate));
    assert.ok(errors.some(e => expected.test(e)), `expected ${expected} in:\n  ${errors.join('\n  ') || '(no errors)'}`);
  }
  assert.deepEqual(validateRig(null), ['rig: must be an object']);
});

test('deriveRig refuses an invalid preset', () => {
  assert.throws(() => deriveRig(edit(p => { p.channels[2].port = 1; })), err => err instanceof RigValidationError && err.errors.length > 0);
});

// ───────────────────────── Migration accuracy ─────────────────────────

test('every real channel and live port survives the migration', () => {
  assert.equal(R.channels.length, 32);
  assert.deepEqual(R.channels.map(c => [c.ch, c.name, c.port]), REAL_INPUTS);
  assert.deepEqual(HW.ALL_32_INPUTS.map(x => [x.ch, x.name, x.prefPort]), REAL_INPUTS);
  // Channel keys are saved-state and EQ-preset keys: they must not move.
  assert.deepEqual(R.channels.map(c => c.key), ['kick', 'ch02', 'ch11', 'ch28', 'tom1', 'tom2', 'ch05', 'floortom', 'bass', 'guitar', 'keys1', 'keys2',
    'ch22', 'ch14', 'ch30', 'ch19', 'lv', 'ch18', 'ch20', 'ch21', 'ch23', 'bv1', 'ch24', 'ch15', 'ch25', 'bv3', 'bv4', 'ch26', 'ch27', 'ch29', 'ch12', 'ch31']);
  assert.deepEqual(R.channels.filter(c => c.defaultOn).map(c => c.ch), [...range(1, 17), ...range(22, 27), 32]);
  assert.deepEqual(R.channels.filter(c => c.openSlot).map(c => c.ch), [18, 19, 20, 21, 28, 29, 30, 31]);
  assert.equal(channelById(R, 'lead-vocal').bus, 'Main L/R + Hall FX');
  assert.equal(channelById(R, 'bv1').bus, 'BV DCA + MIX 4 (L25)');
  assert.equal(channelById(R, 'playback').bus, 'Main L/R (MIX 5/6)');
  assert.equal(channelById(R, 'kick-in').bus, 'MIX 1 Subs + Main L/R');
});

test('buses MIX 1–8, outputs A–H, DCAs and faults match the real rig', () => {
  assert.deepEqual(R.buses.map(b => [b.label, b.name, b.snakeOut, b.status]), REAL_BUSES);
  assert.deepEqual(R.outputs.map(o => [o.port, o.consoleOut]), REAL_OUTPUTS);
  assert.deepEqual(HW.CONSOLE_OUTPUTS.map(b => [b.mix, b.name, b.snakeOut, b.status]), REAL_BUSES);
  assert.deepEqual(HW.AUDIOLINK_OUTPUTS.map(o => [o.port, o.consoleOut]), REAL_OUTPUTS);
  assert.deepEqual(R.dcas.map(d => [d.name, d.channelNumbers]), [['BV DCA', range(22, 27)], ['Speech DCA', [16]]]);
  assert.deepEqual(R.faults.deadPorts, [18, 19, 20, 21, 30, 31, 32]);
  assert.deepEqual(R.faults.brokenFaders, [18]);
  assert.equal(R.faults.faultyBusText, 'MIX 2');
  assert.equal(HW.FAULTS.brokenFaderCh, 18);
  assert.equal(HW.FAULTS.brokenMix, 'MIX 2');
});

test('PA, recording, venues, crew roles, EQ and patch presets are all carried over', () => {
  assert.equal(R.recording.sampleRateHz, 48000);
  assert.equal(R.recording.bitDepth, 24);
  assert.equal(R.recording.format, '48 kHz / 24-bit');
  assert.equal(R.recording.app, 'PreSonus Capture');
  assert.deepEqual([R.pa.dsp.full, R.pa.dsp.subHpfHz, R.pa.dsp.crossoverHz, R.pa.amp.model, R.pa.tops.model], ['Behringer DX2496', 38, 90, 'Vatasa IDOL 13', 'VS-215P']);
  assert.equal(R.venues.list.length, 7);
  assert.equal(R.venues.primary, 'Great Hall');
  assert.equal(R.venues.midweek, 'Independence Hall Dining Hall');
  assert.equal(R.crewRoles.length, 5);
  assert.deepEqual(defaults.DEFAULT_CREW_ROLES, R.crewRoles.map(r => ({ roleId: r.id, role: r.role, person: r.person })));
  // Every EQ guide entry has its curve in the rig, and every rig curve belongs to a guide entry.
  assert.deepEqual(Object.keys(R.eqPresets).sort(), Object.keys(eqGuides.TEMPLATES.CHANNELS).sort());
  assert.equal(Object.keys(R.eqPresets).length, 32);
  assert.equal(eqGuides.CHANNELS.lv.hpf, 80);
  assert.deepEqual(eqGuides.CHANNELS.kick.eq.map(b => b.freq), [56, 98, 210, 3800]);
  for (const [key, cps] of Object.entries(PORTAL_PATCH_PRESETS)) assert.deepEqual(R.patchPresets[key].channels, cps, `patch preset ${key}`);
});

// ───────────────────────── deriveRig: fault / port derivation ─────────────────────────

test('deriveRig: default rig ports, spares, open channels and patch text', () => {
  assert.deepEqual(R.warnings, []);
  assert.deepEqual(R.faults.healthyPorts, [...range(1, 17), ...range(22, 29)]);
  assert.equal(R.faults.healthyPortRanges, '1–17, 22–29');
  assert.deepEqual(R.faults.activePorts, [...range(1, 17), ...range(22, 27), 29]);
  assert.deepEqual(R.faults.sparePorts, [28]);
  assert.deepEqual(R.faults.openChannels, [18, 19, 20, 21, 29, 30, 31]);
  assert.equal(R.faults.openChannelRanges, '18–21, 29–31');
  assert.equal(R.faults.directPatchText, 'Ports 1–17 → Ch 1–17, Ports 22–27 → Ch 22–27');
  assert.equal(R.faults.softPatchText, 'Port 29 Playback → Ch 32');
  assert.deepEqual(R.inputs.map(x => x.status), range(1, 32).map(p => ([18, 19, 20, 21, 30, 31, 32].includes(p) ? 'DEAD' : p === 28 ? 'SPARE' : 'ACTIVE')));
  assert.equal(R.inputs[28].route, 'Route → Ch 32');
  // Open slots on dead ports remember the dead port; Playback remembers its own dead home port.
  assert.deepEqual(['open-18', 'open-30', 'open-29'].map(id => channelById(R, id).blockedPort), [18, 30, null]);
  assert.equal(channelById(R, 'playback').homePort, 32);
  for (let ch = 1; ch <= 32; ch++) assert.equal(isPatchable(R, ch), HW.isPatchableChannel(ch), `Ch ${ch}`);
});

test('deriveRig: repairing a port re-opens its slot; a new dead port reroutes its channel and warns', () => {
  const rig = deriveRig(edit(p => {
    p.faults.deadInputs = p.faults.deadInputs.filter(n => n !== 18).concat(5);
  }));
  // Port 18 repaired: Ch 18 is an open slot with a healthy port again (spare, patchable).
  const ch18 = channelById(rig, 'open-18');
  assert.equal(ch18.port, 18);
  assert.equal(ch18.patchable, true);
  assert.equal(rig.inputs[17].status, 'SPARE');
  assert.deepEqual(rig.faults.sparePorts, [18, 28]);
  // Port 5 dead: Rack Tom 1 loses its port, is flagged for soft-patching and a warning names it.
  const tom1 = channelById(rig, 'tom1');
  assert.equal(tom1.port, null);
  assert.equal(tom1.blockedPort, 5);
  assert.equal(tom1.rerouted, true);
  assert.equal(tom1.patchable, true);
  assert.deepEqual(rig.faults.reroutedChannels, [5]);
  assert.ok(rig.warnings.some(w => /Ch 5 \(tom1\) prefers dead Port 5/.test(w)), rig.warnings.join('\n'));
  assert.equal(rig.inputs[4].status, 'DEAD');
  assert.equal(rig.faults.deadPortRanges, '5, 19–21, 30–32');
  assert.equal(rig.faults.directPatchText, 'Ports 1–4 → Ch 1–4, Ports 6–17 → Ch 6–17, Ports 22–27 → Ch 22–27');
  assert.deepEqual(rig.faults.openChannels, [19, 20, 21, 29, 30, 31]);
});

test('deriveRig: moving a channel and faulting a bus update routing, text and warnings', () => {
  const rig = deriveRig(edit(p => {
    p.channels.find(c => c.id === 'spare').port = 29;             // spare and Playback swap ports
    p.channels.find(c => c.id === 'playback').port = 28;
    p.faults.faultyBuses = ['open', 'band-mon'];
    p.faults.brokenFaders = [18, 3];
  }));
  assert.equal(channelById(rig, 'playback').port, 28);
  assert.equal(channelById(rig, 'playback').mic, 'Port 28 → Soft-Patch Ch 32'); // preset text tokens follow
  assert.equal(rig.faults.softPatchText, 'Port 29 Open (Port 29 Spare) → Ch 28; Port 28 Playback → Ch 32');
  assert.deepEqual(rig.faults.sparePorts, [29]);
  assert.equal(channelById(rig, 'spare').name, 'Open (Port 29 Spare)');
  assert.deepEqual(rig.warnings.filter(w => /unresolved/.test(w)), []);
  assert.equal(rig.buses.find(b => b.id === 'band-mon').status, 'OPEN');
  assert.ok(rig.warnings.some(w => /MIX 3 is listed as faulty but still feeds Output H/.test(w)));
  assert.equal(rig.faults.brokenFaderText, '3, 18');
  assert.equal(rig.faults.faultyBusText, 'MIX 2, MIX 3');
});

test('deriveRig returns a deep-frozen rig and leaves the preset untouched', () => {
  const before = JSON.stringify(AGCM_DEFAULT_RIG);
  const rig = deriveRig(AGCM_DEFAULT_RIG);
  assert.equal(JSON.stringify(AGCM_DEFAULT_RIG), before);
  assert.ok(Object.isFrozen(rig) && Object.isFrozen(rig.channels[0]) && Object.isFrozen(rig.faults.deadPorts) && Object.isFrozen(rig.eqPresets.lv.eq[0]));
  assert.throws(() => { 'use strict'; rig.channels[0].port = 9; }, TypeError);
});

// ───────────────────────── Tokens ─────────────────────────

test('tokens: ch / port / bus / out / dca resolve with ranges and formats', () => {
  const t = s => resolveTokens(s, R);
  assert.equal(t('Ch {ch:lead-vocal}'), 'Ch 17');
  assert.equal(t('Ch {ch:kick-in|pad}'), 'Ch 01');
  assert.equal(t('Ch {ch:bv1..bv6}'), 'Ch 22–27');
  assert.equal(t('Ch {ch:snare-bottom,tom1,floor-tom,bass}'), 'Ch 4–5, 8–9');
  assert.equal(t('Port {port:playback}'), 'Port 29');
  assert.equal(t('Port {port:playback|home}'), 'Port 32');
  assert.equal(t('Ports {port:open-18..open-21}'), 'Ports 18–21');
  assert.equal(t('Ports {port:open-30..playback|home}'), 'Ports 30–32');
  assert.equal(t('{bus:subs} / {bus:subs|name} / {bus:subs|num} / {bus:all}'), 'MIX 1 / SUBS / 1 / MIX 1–8');
  assert.equal(t('Out {out:subs} ({out:subs|name}), Outputs {out:all}'), 'Out C (Subs), Outputs A–H');
  assert.equal(t('{dca:bv} = Ch {dca:bv|ch}'), 'BV DCA = Ch 22–27');
  assert.equal(t('{fault:deadPorts} | {fault:openChannels} | {fault:brokenFader} | {fault:faultyBus} | {fault:healthyCount}'), '18–21, 30–32 | 18–21, 29–31 | 18 | MIX 2 | 25');
  assert.equal(t('{rig:pa.dsp.short} @ {rig:recording.format}'), 'DX2496 @ 48 kHz / 24-bit');
  assert.equal(t('- {rig:venues.others|bullets}').split('\n- ').length, 6);
  assert.equal(formatRanges([3, 1, 2, 5, 7, 8, 9]), '1–3, 5, 7–9');
});

test('tokens: unknown or impossible tokens stay visible and are reported; plain braces are untouched', () => {
  const issues = [];
  const out = resolveTokens('A {ch:ghost} B {port:open-29} C {bus:subs|loud} D {fault:nope} E {rig:pa.nothing}', R, issues, 'x');
  assert.equal(out, 'A {ch:ghost} B {port:open-29} C {bus:subs|loud} D {fault:nope} E {rig:pa.nothing}');
  assert.deepEqual(issues.map(i => i.token), ['{ch:ghost}', '{port:open-29}', '{bus:subs|loud}', '{fault:nope}', '{rig:pa.nothing}']);
  assert.ok(issues.every(i => i.where === 'x' && i.reason));
  assert.equal(resolveTokens('{ not a token } {"json": 1} {x}', R), '{ not a token } {"json": 1} {x}');
  assert.equal(findUnresolved({ a: ['ok', 'Ch {ch:ghost}'] }).length, 1);
});

test('tokens: resolveDeep copies, resolves every string and types numeric keys', () => {
  const tpl = { chNum: '{ch:bass}', defaultSnakePort: '{port:playback}', other: '{ch:bass}', list: ['{out:subs}'], n: 4, z: null };
  const out = resolveDeep(tpl, R, { numericKeys: ['chNum', 'defaultSnakePort'] });
  assert.deepEqual(out, { chNum: 9, defaultSnakePort: 29, other: '9', list: ['C'], n: 4, z: null });
  assert.equal(tpl.chNum, '{ch:bass}');
});

// ───────────────────────── Compatibility layer ─────────────────────────

test('data/hardware.js still exposes the legacy shape, derived from agcm-default', () => {
  assert.equal(Object.keys(HW.SNAKE_MAP).length, 32);
  assert.deepEqual(HW.SNAKE_MAP[18], { label: 'BROKEN', ch: 'DO NOT USE', status: 'DEAD' });
  assert.deepEqual(HW.SNAKE_MAP[28], { label: 'Open', ch: 'Open', status: 'SPARE' });
  assert.deepEqual(HW.SNAKE_MAP[29], { label: 'Playback', ch: 'Route → Ch 32', status: 'ACTIVE' });
  assert.equal(HW.RIG.deadSnakePorts, HW.FAULTS.deadPorts);
  assert.equal(HW.RIG.healthySnakePorts, HW.HEALTHY_SNAKE_PORTS);
  assert.equal(HW.RIG.faults, HW.FAULTS);
  assert.deepEqual([HW.RIG.rescueCh, HW.RIG.subAuxBus, HW.RIG.captureApp, HW.RIG.snakeSpec, HW.RIG.channelCount], [22, 'MIX 1 (Subs)', 'PreSonus Capture', '32×8', 32]);
  assert.equal(HW.DEFAULT_RIG.id, 'agcm-default');
  assert.equal(HW.formatRanges, formatRanges);
});

// ───────────────────────── Content ─────────────────────────

test('every content module resolves with zero unresolved placeholders (default rig)', () => {
  for (const [file, mod] of Object.entries(CONTENT)) {
    assert.equal(typeof mod.buildContent, 'function', `${file} exports buildContent`);
    const { result: built, warnings } = captureWarnings(() => mod.buildContent(R));
    assert.deepEqual(warnings, [], `${file} warned while resolving`);
    assert.deepEqual(findUnresolved(built), [], `${file}: unresolved placeholders`);
    for (const name of Object.keys(built)) {
      assert.deepEqual(findUnresolved(mod[name]), [], `${file} export ${name}: unresolved placeholders`);
      assert.deepEqual(mod[name], built[name], `${file} export ${name} equals buildContent(DEFAULT_RIG)`);
    }
  }
});

test('content templates contain tokens and no hard-coded channel, port, bus or output numbers', () => {
  for (const [file, mod] of Object.entries(CONTENT)) {
    const texts = strings(mod.TEMPLATES);
    assert.ok(texts.some(s => /\{(ch|port|bus|out|dca|fault|rig):/.test(s)), `${file} TEMPLATES use tokens`);
    const offenders = texts.filter(s => HARD_CODED.test(s));
    assert.deepEqual(offenders, [], `${file}: write these numbers as {tokens}`);
  }
});

test('content follows an edited rig and still resolves completely', () => {
  const rig = deriveRig(edit(p => {
    p.faults.deadInputs = [19, 20, 21, 30, 31, 32];             // port 18 repaired
    p.channels.find(c => c.id === 'spare').port = 29;             // spare and Playback swap ports
    p.channels.find(c => c.id === 'playback').port = 28;
    p.buses.find(b => b.id === 'subs').mix = 9;                   // subs renumbered to MIX 9 …
    p.outputs.find(o => o.id === 'subs').port = 'G';              // … on Out G
    p.outputs.find(o => o.id === 'fills').port = 'C';
    p.dcas[0].name = 'Choir DCA';
  }));
  assert.deepEqual(rig.warnings, []);
  for (const [file, mod] of Object.entries(CONTENT)) {
    const { result: built, warnings } = captureWarnings(() => mod.buildContent(rig));
    assert.deepEqual(warnings, [], `${file} warned while resolving an edited rig`);
    assert.deepEqual(findUnresolved(built), [], `${file}: unresolved placeholders for an edited rig`);
  }
  const phases = checklists.buildContent(rig).CHECKLIST_PHASES;
  const text = strings(phases).join('\n');
  assert.match(text, /Port 28 Playback → Ch 32/);
  assert.match(text, /MIX 9 = SUBS \(Out G\)/);
  assert.match(text, /broken ports \(19–21, 30–32\)/);
  assert.equal(eqGuides.buildContent(rig).CHANNELS.ch31.defaultSnakePort, 28);
  assert.match(defaults.buildContent(rig).DEFAULT_EVENTS[0].cues[1].audio, /keep Choir DCA muted/);
});

// ───────────────────────── Portal rendering inputs (Batch 4) ─────────────────────────

test('console.eqBands: defaults to 4, is validated, and bounds every EQ preset', () => {
  assert.equal(R.console.eqBands, 4);
  const noBands = deriveRig(edit(p => { delete p.console.eqBands; }));
  assert.equal(noBands.console.eqBands, 4, 'left out → 4 bands');
  assert.equal(deriveRig(edit(p => { p.console.eqBands = 6; })).console.eqBands, 6);
  assert.ok(validateRig(edit(p => { p.console.eqBands = 0; })).some(e => e.startsWith('console.eqBands:')));
  assert.ok(validateRig(edit(p => { p.console.eqBands = 9; })).some(e => e.startsWith('console.eqBands:')));
  assert.ok(validateRig(edit(p => { p.console.eqBands = 3; })).some(e => /^eqPresets\.lv\.eq: has 4 bands; the console has 3/.test(e)));
});

test('channel groups: derived in rig order with channel ranges; ungrouped channels fall under Other', () => {
  assert.deepEqual(R.channelGroups.map(g => [g.label, g.rangeText]), [
    ['Drums', '1–8'], ['Band, Horns & Loops', '9–15'], ['Pastor, Playback & Open', '16, 18–21, 28–32'], ['Lead & BVs', '17, 22–27']
  ]);
  assert.equal(new Set(R.channelGroups.map(g => g.id)).size, R.channelGroups.length, 'group ids are unique');
  const rig = deriveRig(edit(p => { p.channels.forEach(c => { delete c.group; }); }));
  assert.deepEqual(rig.channelGroups.map(g => [g.label, g.channels.length]), [['Other', 32]]);
  assert.ok(validateRig(edit(p => { p.channels[0].group = ''; })).some(e => e.startsWith('channels[0].group:')));
});

test('mic colour-tape content follows the rig', () => {
  const lv = defaults.MIC_COLOR_CODES.find(m => m.id === 'lv');
  assert.equal(lv.where, 'Port 17 • Ch 17');
  const rig = deriveRig(edit(p => { p.channels.find(c => c.id === 'lead-vocal').port = 28; p.channels.find(c => c.id === 'spare').port = 17; }));
  assert.equal(defaults.buildContent(rig).MIC_COLOR_CODES.find(m => m.id === 'lv').where, 'Port 28 • Ch 17');
});
