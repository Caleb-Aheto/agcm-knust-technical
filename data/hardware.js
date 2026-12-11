/* =========================================================
   AGCM - KNUST rig — compatibility layer over the "agcm-default" rig preset
   The rig itself (console, AudioLink stagebox, the 1–32 input list, buses, outputs, DCAs, venues,
   faults) now lives in data/rigs/agcm-default.js and is derived by js/rig/derive.js. This module
   re-exports that derived rig in the shape the portal and home page have always read
   (RIG, FAULTS, SNAKE_MAP, AUDIOLINK_OUTPUTS, CONSOLE_OUTPUTS, ALL_32_INPUTS, HEALTHY_SNAKE_PORTS,
   isPatchableChannel, formatRanges), so they keep working unchanged.

   To change the rig, edit data/rigs/agcm-default.js — faults.deadInputs, faults.brokenFaders and
   faults.faultyBuses for hardware faults — never this file. Healthy ports, the snake map, open
   console channels, presets, patch sheets, WhatsApp lists and the checklist / SOP / gear text in
   data/content/ all follow. Keep docs/database-schema-blueprint.sql's hardware_faults seed in sync.
   Derivation warnings are logged once with the "[AGCM config]" prefix (scripts/check-data.mjs fails on them).
   ========================================================= */
import { AGCM_DEFAULT_RIG } from './rigs/agcm-default.js';
import { deriveRig, formatRanges } from '../js/rig/derive.js';

export { formatRanges };

/* The derived built-in rig (deep-frozen). New code should read this instead of the legacy exports below. */
export const DEFAULT_RIG = deriveRig(AGCM_DEFAULT_RIG);
DEFAULT_RIG.warnings.forEach(w => console.warn(`[AGCM config] ${w}`));

const R = DEFAULT_RIG;
const busById = id => R.buses.find(b => b.id === id);
const outputByBus = id => R.outputs.find(o => o.bus === id);
const subBus = R.console.subBus ? busById(R.console.subBus) : null;
const subOut = subBus ? outputByBus(subBus.id) : null;

// ── Legacy exports (plain mutable copies, as before) ──

// Physical AudioLink Patch List (Inputs 1–N)
export const SNAKE_MAP = Object.fromEntries(R.inputs.map(x => [x.port, { label: x.label, ch: x.route, status: x.status }]));

// Physical AudioLink Patch List (Outputs A–H)
export const AUDIOLINK_OUTPUTS = R.outputs.map(o => ({ port: o.port, name: o.name, consoleOut: o.consoleOut, role: o.role }));

// Console Patch List (Outputs MIX 1–8)
export const CONSOLE_OUTPUTS = R.buses.map(b => ({ mix: b.label, name: b.name, snakeOut: b.snakeOut, status: b.status, note: b.note }));

// Console Patch List (Inputs 1–N). prefPort is the LIVE port (null when the channel has no healthy port).
export const ALL_32_INPUTS = R.channels.map(c => {
  const x = {
    ch: c.ch, key: c.key, name: c.name,
    mic: c.rerouted ? `${c.mic} (reroute: preferred port is broken)` : c.mic,
    prefPort: c.port, hpf: c.hpf, pol: c.pol, gateKey: c.gateKey, bus: c.bus, defaultOn: c.defaultOn
  };
  if (c.openSlot) x.openSlot = true;
  return x;
});

const healthySnakePorts = [...R.faults.healthyPorts];

export const FAULTS = {
  deadPorts: [...R.faults.deadPorts],
  deadPortRanges: R.faults.deadPortRanges,
  healthyPorts: healthySnakePorts,
  activePorts: [...R.faults.activePorts],
  sparePorts: [...R.faults.sparePorts],
  sparePortRanges: R.faults.sparePortRanges,
  openConsoleChannels: [...R.faults.openChannels],
  openConsoleChRanges: R.faults.openChannelRanges,
  directPatchText: R.faults.directPatchText,
  softPatches: R.faults.softPatches.map(s => ({ ...s })),
  softPatchText: R.faults.softPatchText,
  brokenFaderCh: R.faults.brokenFaders[0] ?? null,
  brokenMix: R.faults.faultyBuses.length ? busById(R.faults.faultyBuses[0]).label : null
};

export const RIG = {
  consoleShort: R.console.short,
  consoleName: R.console.name,
  consoleModel: R.console.model,
  consoleFull: R.console.full,
  channelCount: R.console.channelCount,
  brokenFaderCh: FAULTS.brokenFaderCh,
  rescueCh: R.console.rescueCh ?? null,
  brokenMix: FAULTS.brokenMix,
  subAuxBus: subBus ? `${subBus.label}${subOut ? ` (${subOut.name})` : ''}` : null,
  captureApp: R.recording.app,
  sceneSlot: R.console.sceneSlot,

  snakeBrand: R.stagebox.brand,
  snakeSpec: R.stagebox.spec,
  snakeTotalPorts: R.stagebox.inputCount,
  deadSnakePorts: FAULTS.deadPorts,
  healthySnakePorts,

  dspShort: R.pa.dsp.short,
  dspFull: R.pa.dsp.full,
  ampModel: R.pa.amp.model,
  topSpeaker: R.pa.tops.model,

  primaryVenue: R.venues.primary,
  midweekVenue: R.venues.midweek,
  venues: [...R.venues.list],
  quickDistances: R.venues.quickDistances.map(d => ({ ...d })),

  faults: FAULTS,
  formatRanges
};

export const HEALTHY_SNAKE_PORTS = healthySnakePorts;

// A channel can be patched unless it is an open console slot with no healthy port behind it.
export function isPatchableChannel(ch) {
  const item = ALL_32_INPUTS.find(x => x.ch === ch);
  return !!item && !(item.openSlot && !item.prefPort);
}
