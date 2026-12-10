/* =========================================================
   AGCM - KNUST rig truth — SINGLE SOURCE OF TRUTH for hardware
   Console, AudioLink 32×8 snake, outputs, the 1–32 input/channel map, venues and hardware faults.
   Edit ONLY deadSnakePorts (plus brokenFaderCh / brokenMix) when the rig changes: healthy ports,
   SNAKE_MAP fault entries, open console channels, presets, patch sheets, WhatsApp lists and the
   checklist / SOP / gear text in data/content/ are all derived from it.
   Keep docs/database-schema-blueprint.sql's hardware_faults seed in sync.
   The fault data is derived once, when this module is first evaluated.
   ========================================================= */

const C = {
  consoleShort: "Console",
  consoleName: "FOH Console",
  consoleModel: "FOH Mixing Console",
  consoleFull: "Digital FOH Mixing Console",
  channelCount: 32,
  brokenFaderCh: 18,
  rescueCh: 22,
  brokenMix: "MIX 2",
  subAuxBus: "MIX 1 (Subs)",
  captureApp: "PreSonus Capture",
  sceneSlot: "AGCM_GREAT_HALL_BASE",

  snakeBrand: "AudioLink",
  snakeSpec: "32×8",
  snakeTotalPorts: 32,
  // ── HARDWARE FAULTS: SINGLE SOURCE OF TRUTH ──
  // Edit ONLY this list (plus brokenFaderCh / brokenMix above) when the rig changes.
  // healthySnakePorts, SNAKE_MAP fault entries, open console channels, presets,
  // patch sheets, WhatsApp lists and checklist text are all derived from it below.
  // Keep docs/database-schema-blueprint.sql's hardware_faults seed in sync.
  deadSnakePorts: [18, 19, 20, 21, 30, 31, 32],
  healthySnakePorts: [], // derived — do not edit

  dspShort: "DX2496",
  dspFull: "Behringer DX2496",
  ampModel: "Vatasa IDOL 13",
  topSpeaker: "VS-215P",

  primaryVenue: "Great Hall",
  midweekVenue: "Independence Hall Dining Hall",
  venues: [
    "Great Hall",
    "Great Hall Foyer",
    "Independence Hall Dining Hall",
    "Queens Hall Dining Hall",
    "Africa Hall Dining Hall",
    "Katanga Hall Dining Hall",
    "CCB Auditorium"
  ],

  quickDistances: [
    { label: "Kick→Tom1 (1.0m)", m: 1.0 },
    { label: "Kick→FloorTom (1.4m)", m: 1.4 },
    { label: "Stage Depth (3.2m)", m: 3.2 },
    { label: "Mid-Hall Delay Fill (18.5m)", m: 18.5 },
    { label: "Back Wall (48.1m)", m: 48.1 }
  ]
};

// Physical AudioLink Patch List (Inputs 1–32)
export const SNAKE_MAP = {
  1:  { label: 'Kick In',         ch: 'Ch 1',          status: 'ACTIVE' },
  2:  { label: 'Kick Out',        ch: 'Ch 2',          status: 'ACTIVE' },
  3:  { label: 'Snare Top',       ch: 'Ch 3',          status: 'ACTIVE' },
  4:  { label: 'Snare Bottom',    ch: 'Ch 4',          status: 'ACTIVE' },
  5:  { label: 'Rack Tom 1',      ch: 'Ch 5',          status: 'ACTIVE' },
  6:  { label: 'Rack Tom 2',      ch: 'Ch 6',          status: 'ACTIVE' },
  7:  { label: 'Rack Tom 3',      ch: 'Ch 7',          status: 'ACTIVE' },
  8:  { label: 'Floor Tom',       ch: 'Ch 8',          status: 'ACTIVE' },
  9:  { label: 'Bass Guitar',     ch: 'Ch 9',          status: 'ACTIVE' },
  10: { label: 'Electric Guitar', ch: 'Ch 10',         status: 'ACTIVE' },
  11: { label: 'Main Keys',       ch: 'Ch 11',         status: 'ACTIVE' },
  12: { label: 'Aux Keys',        ch: 'Ch 12',         status: 'ACTIVE' },
  13: { label: 'Saxophone',       ch: 'Ch 13',         status: 'ACTIVE' },
  14: { label: 'Trumpet',         ch: 'Ch 14',         status: 'ACTIVE' },
  15: { label: 'Loops / Stems',   ch: 'Ch 15',         status: 'ACTIVE' },
  16: { label: 'Pastor',          ch: 'Ch 16',         status: 'ACTIVE' },
  17: { label: 'Lead Vocal',      ch: 'Ch 17',         status: 'ACTIVE' },
  18: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   },
  19: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   },
  20: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   },
  21: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   },
  22: { label: 'BV 1 (Soprano)',  ch: 'Ch 22',         status: 'ACTIVE' },
  23: { label: 'BV 2 (Soprano)',  ch: 'Ch 23',         status: 'ACTIVE' },
  24: { label: 'BV 3 (Alto)',     ch: 'Ch 24',         status: 'ACTIVE' },
  25: { label: 'BV 4 (Alto)',     ch: 'Ch 25',         status: 'ACTIVE' },
  26: { label: 'BV 5 (Tenor)',    ch: 'Ch 26',         status: 'ACTIVE' },
  27: { label: 'BV 6 (Tenor)',    ch: 'Ch 27',         status: 'ACTIVE' },
  28: { label: 'Open',            ch: 'Open',          status: 'SPARE'  },
  29: { label: 'Playback',        ch: 'Route → Ch 32', status: 'ACTIVE' },
  30: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   },
  31: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   },
  32: { label: 'BROKEN',       ch: 'DO NOT USE',    status: 'DEAD'   }
};

// Physical AudioLink Patch List (Outputs A–H)
export const AUDIOLINK_OUTPUTS = [
  { port: 'A', name: 'Main PA Left',  consoleOut: 'MIX 5 - MAIN L',       role: 'Primary Left Line Array / FOH Top' },
  { port: 'B', name: 'Main PA Right', consoleOut: 'MIX 6 - MAIN R',       role: 'Primary Right Line Array / FOH Top' },
  { port: 'C', name: 'Subs',          consoleOut: 'MIX 1 - SUBS',         role: `Mono/Center Subwoofer Bus → ${C.dspShort} (38–90 Hz)` },
  { port: 'D', name: 'Delay Left',    consoleOut: 'MIX 7 - DELAY L',      role: 'Mid-Hall Delay Fill Left (Time-Aligned)' },
  { port: 'E', name: 'Delay Right',   consoleOut: 'MIX 8 - DELAY R',      role: 'Mid-Hall Delay Fill Right (Time-Aligned)' },
  { port: 'F', name: 'BV Monitors',   consoleOut: 'MIX 4 - BV MONITOR',   role: 'Backing Vocal Stage Wedge Mix' },
  { port: 'G', name: 'Front Fills / IEMs (Depending on event/service)', consoleOut: 'Aux / Event Dependent', role: 'Front Fill Speakers or In-Ear Monitor Feed' },
  { port: 'H', name: 'Band Monitor',  consoleOut: 'MIX 3 - BAND MONITOR', role: 'Drums, Keys & Band Stage Wedge Mix' }
];

// Console Patch List (Outputs MIX 1–8)
export const CONSOLE_OUTPUTS = [
  { mix: 'MIX 1', name: 'SUBS',         snakeOut: 'Output C - Subs',          status: 'ACTIVE', note: 'Aux-fed Sub Bus (Kick, Bass, Floor Tom, Keys/Loops)' },
  { mix: 'MIX 2', name: 'Open',         snakeOut: 'Unassigned (Open)',        status: 'OPEN',   note: 'Leave Physical MIX 2 Unassigned / Open' },
  { mix: 'MIX 3', name: 'BAND MONITOR', snakeOut: 'Output H - Band Monitor',  status: 'ACTIVE', note: 'Stage Instrument & Drum Monitor Bus' },
  { mix: 'MIX 4', name: 'BV MONITOR',   snakeOut: 'Output F - BV Monitors',   status: 'ACTIVE', note: 'Vocalists & Choir Stage Wedge Bus' },
  { mix: 'MIX 5', name: 'MAIN L',       snakeOut: 'Output A - Main PA Left',  status: 'ACTIVE', note: 'FOH Left Master Matrix / Bus' },
  { mix: 'MIX 6', name: 'MAIN R',       snakeOut: 'Output B - Main PA Right', status: 'ACTIVE', note: 'FOH Right Master Matrix / Bus' },
  { mix: 'MIX 7', name: 'DELAY L',      snakeOut: 'Output D - Delay Left',    status: 'ACTIVE', note: 'Delay Fill Left Bus' },
  { mix: 'MIX 8', name: 'DELAY R',      snakeOut: 'Output E - Delay Right',   status: 'ACTIVE', note: 'Delay Fill Right Bus' }
];

// Console Patch List (Inputs 1–32)
export const ALL_32_INPUTS = [
  { ch: 1,  key: 'kick',     name: 'Kick In',         mic: 'Dynamic Kick Mic',         prefPort: 1,  hpf: '35 Hz',  pol: '0°',           gateKey: '145 Hz',              bus: 'MIX 1 Subs + Main L/R', defaultOn: true },
  { ch: 2,  key: 'ch02',     name: 'Kick Out',        mic: 'Sub / Outer Kick Mic',     prefPort: 2,  hpf: '30 Hz',  pol: '0°',           gateKey: '60 Hz',               bus: 'MIX 1 Subs + Main L/R', defaultOn: true },
  { ch: 3,  key: 'ch11',     name: 'Snare Top',       mic: 'Cardioid Dynamic',         prefPort: 3,  hpf: '100 Hz', pol: '0°',           gateKey: 'Exp 190 Hz',          bus: 'Drums + Plate FX',      defaultOn: true },
  { ch: 4,  key: 'ch28',     name: 'Snare Bottom',    mic: 'Cardioid Dynamic',         prefPort: 4,  hpf: '160 Hz', pol: 'Ø ON (-180°)', gateKey: 'Key 200 Hz',          bus: 'Drums Bus',             defaultOn: true },
  { ch: 5,  key: 'tom1',     name: 'Rack Tom 1',      mic: 'Clip-On Dynamic',          prefPort: 5,  hpf: '95 Hz',  pol: 'Ø ON (-180°)', gateKey: '170 Hz',              bus: 'Drums + Main L/R',      defaultOn: true },
  { ch: 6,  key: 'tom2',     name: 'Rack Tom 2',      mic: 'Clip-On Dynamic',          prefPort: 6,  hpf: '80 Hz',  pol: '0°',           gateKey: '140 Hz',              bus: 'Drums + Main L/R',      defaultOn: true },
  { ch: 7,  key: 'ch05',     name: 'Rack Tom 3',      mic: 'Clip-On Dynamic',          prefPort: 7,  hpf: '70 Hz',  pol: '0°',           gateKey: '120 Hz',              bus: 'Drums + Main L/R',      defaultOn: true },
  { ch: 8,  key: 'floortom', name: 'Floor Tom',       mic: 'Dynamic Tom Mic',          prefPort: 8,  hpf: '55 Hz',  pol: 'Ø ON (-180°)', gateKey: '95 Hz (Blocks Snare)',bus: 'MIX 1 Subs + Main L/R', defaultOn: true },
  { ch: 9,  key: 'bass',     name: 'Bass Guitar',     mic: 'Active / Passive DI',      prefPort: 9,  hpf: '38 Hz',  pol: 'Ø ON (-180°)', gateKey: 'Exp -52dB',           bus: 'MIX 1 Subs + Main L/R', defaultOn: true },
  { ch: 10, key: 'guitar',   name: 'Electric Guitar', mic: 'Amp Cab Dynamic / DI',     prefPort: 10, hpf: '110 Hz', pol: '0°',           gateKey: 'Exp -48dB',           bus: 'Band Bus (Pan R35)',    defaultOn: true },
  { ch: 11, key: 'keys1',    name: 'Main Keys',       mic: 'Mono / Stereo DI',         prefPort: 11, hpf: '120 Hz', pol: '0°',           gateKey: 'OFF',                 bus: 'Band Bus (Pan L45)',    defaultOn: true },
  { ch: 12, key: 'keys2',    name: 'Aux Keys',        mic: 'DI (-20dB Pad)',           prefPort: 12, hpf: '140 Hz', pol: '0°',           gateKey: 'OFF',                 bus: 'Band Bus (Pan R45)',    defaultOn: true },
  { ch: 13, key: 'ch22',     name: 'Saxophone',       mic: 'Bell Clip / Dynamic',      prefPort: 13, hpf: '130 Hz', pol: '0°',           gateKey: 'Exp -40dB',           bus: 'Band Bus (Pan L30)',    defaultOn: true },
  { ch: 14, key: 'ch14',     name: 'Trumpet',         mic: 'Dynamic Brass Mic',        prefPort: 14, hpf: '140 Hz', pol: '0°',           gateKey: 'Exp -40dB',           bus: 'Band Bus (Pan R30)',    defaultOn: true },
  { ch: 15, key: 'ch30',     name: 'Loops / Stems',   mic: 'Audio Interface / DI',     prefPort: 15, hpf: '40 Hz',  pol: '0°',           gateKey: 'OFF',                 bus: 'MIX 1 Subs + Main L/R', defaultOn: true },
  { ch: 16, key: 'ch19',     name: 'Pastor',          mic: 'Wireless Headset/Handheld',prefPort: 16, hpf: '125 Hz', pol: '0°',           gateKey: 'Soft Exp 2:1',        bus: 'Speech DCA (100% Dry)', defaultOn: true },
  { ch: 17, key: 'lv',       name: 'Lead Vocal',      mic: 'Primary SM58 / Beta 58A',  prefPort: 17, hpf: '80 Hz',  pol: '0°',           gateKey: 'Soft Exp 2:1',        bus: 'Main L/R + Hall FX',    defaultOn: true },
  { ch: 18, key: 'ch18',     name: 'Open (Port 18 Broken)', mic: 'Leave Ch 18 Open',   prefPort: null, hpf: 'OPEN', pol: '—',            gateKey: 'Port 18 BROKEN',   bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 19, key: 'ch20',     name: 'Open (Port 19 Broken)', mic: 'Leave Ch 19 Open',   prefPort: null, hpf: 'OPEN', pol: '—',            gateKey: 'Port 19 BROKEN',   bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 20, key: 'ch21',     name: 'Open (Port 20 Broken)', mic: 'Leave Ch 20 Open',   prefPort: null, hpf: 'OPEN', pol: '—',            gateKey: 'Port 20 BROKEN',   bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 21, key: 'ch23',     name: 'Open (Port 21 Broken)', mic: 'Leave Ch 21 Open',   prefPort: null, hpf: 'OPEN', pol: '—',            gateKey: 'Port 21 BROKEN',   bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 22, key: 'bv1',      name: 'BV 1 (Soprano)',  mic: 'Cardioid Dynamic',         prefPort: 22, hpf: '135 Hz', pol: '0°',           gateKey: 'Exp 3:1 (-36dB)',     bus: 'BV DCA + MIX 4 (L25)',  defaultOn: true },
  { ch: 23, key: 'ch24',     name: 'BV 2 (Soprano)',  mic: 'Cardioid Dynamic',         prefPort: 23, hpf: '135 Hz', pol: '0°',           gateKey: 'Exp 3:1 (-36dB)',     bus: 'BV DCA + MIX 4 (R25)',  defaultOn: true },
  { ch: 24, key: 'ch15',     name: 'BV 3 (Alto)',     mic: 'Cardioid Dynamic',         prefPort: 24, hpf: '130 Hz', pol: '0°',           gateKey: 'Exp 3:1 (-36dB)',     bus: 'BV DCA + MIX 4 (L35)',  defaultOn: true },
  { ch: 25, key: 'ch25',     name: 'BV 4 (Alto)',     mic: 'Cardioid Dynamic',         prefPort: 25, hpf: '130 Hz', pol: '0°',           gateKey: 'Exp 3:1 (-36dB)',     bus: 'BV DCA + MIX 4 (R35)',  defaultOn: true },
  { ch: 26, key: 'bv3',      name: 'BV 5 (Tenor)',    mic: 'Cardioid Dynamic (+6dB)',  prefPort: 26, hpf: '130 Hz', pol: '0°',           gateKey: 'Exp 3:1 (-38dB)',     bus: 'BV DCA + MIX 4 (L15)',  defaultOn: true },
  { ch: 27, key: 'bv4',      name: 'BV 6 (Tenor)',    mic: 'Cardioid Dynamic',         prefPort: 27, hpf: '130 Hz', pol: '0°',           gateKey: 'Exp 3:1 (-38dB)',     bus: 'BV DCA + MIX 4 (R15)',  defaultOn: true },
  { ch: 28, key: 'ch26',     name: 'Open (Port 28 Spare)',  mic: 'Spare Healthy Port 28', prefPort: 28, hpf: '100 Hz', pol: '0°',        gateKey: 'Open / Spare',        bus: 'Assignable Spare',      defaultOn: false, openSlot: true },
  { ch: 29, key: 'ch27',     name: 'Open (Ch 29)',    mic: 'Port 29 Soft-Patched → Ch 32', prefPort: null, hpf: 'OPEN', pol: '—',       gateKey: 'Open',                bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 30, key: 'ch29',     name: 'Open (Port 30 Broken)', mic: 'Leave Ch 30 Open',   prefPort: null, hpf: 'OPEN', pol: '—',            gateKey: 'Port 30 BROKEN',   bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 31, key: 'ch12',     name: 'Open (Port 31 Broken)', mic: 'Leave Ch 31 Open',   prefPort: null, hpf: 'OPEN', pol: '—',            gateKey: 'Port 31 BROKEN',   bus: 'Unassigned / Open',     defaultOn: false, openSlot: true },
  { ch: 32, key: 'ch31',     name: 'Playback',        mic: 'Port 29 → Soft-Patch Ch 32', prefPort: 29, hpf: '45 Hz',  pol: '0°',          gateKey: 'OFF',                 bus: 'Main L/R (MIX 5/6)',    defaultOn: true }
];

// =========================================================
// DERIVED HARDWARE FAULT DATA (from C.deadSnakePorts — do not hand-edit)
// =========================================================
export function formatRanges(nums) {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : String(s[i]));
    i = j;
  }
  return out.join(', ');
}

(function deriveFaults() {
  const total = C.snakeTotalPorts || 32;
  const dead = [...new Set((C.deadSnakePorts || []).map(Number))]
    .filter(p => Number.isInteger(p) && p >= 1 && p <= total)
    .sort((a, b) => a - b);
  C.deadSnakePorts = dead;
  C.healthySnakePorts = Array.from({ length: total }, (_, i) => i + 1).filter(p => !dead.includes(p));

  // Enforce dead ports on the physical snake map.
  for (let p = 1; p <= total; p++) {
    if (dead.includes(p)) {
      SNAKE_MAP[p] = { label: 'BROKEN', ch: 'DO NOT USE', status: 'DEAD' };
    } else if (!SNAKE_MAP[p] || SNAKE_MAP[p].status === 'DEAD') {
      if (SNAKE_MAP[p]) console.warn(`[AGCM config] SNAKE_MAP marks Port ${p} DEAD but it is not in deadSnakePorts — showing it as an open spare.`);
      SNAKE_MAP[p] = { label: 'Open', ch: 'Open', status: 'SPARE' };
    }
  }

  // An input whose preferred port is dead loses that port; the patch allocator
  // then soft-patches it to the next free healthy port.
  ALL_32_INPUTS.forEach(x => {
    if (x.prefPort && dead.includes(x.prefPort)) {
      console.warn(`[AGCM config] Ch ${x.ch} (${x.name}) prefers dead Port ${x.prefPort} — it will be soft-patched to a free healthy port.`);
      x.prefPort = null;
      if (!x.openSlot) x.mic = `${x.mic} (reroute: preferred port is broken)`;
    }
  });

  const direct = ALL_32_INPUTS.filter(x => x.prefPort && x.prefPort === x.ch && !x.openSlot).map(x => x.ch).sort((a, b) => a - b);
  const directRuns = formatRanges(direct).split(', ').filter(Boolean)
    .map(r => `Port${r.includes('–') ? 's' : ''} ${r} → Ch ${r}`);
  const soft = ALL_32_INPUTS.filter(x => x.prefPort && x.prefPort !== x.ch);
  const openCh = ALL_32_INPUTS.filter(x => x.openSlot && !x.prefPort).map(x => x.ch);
  const ports = status => Object.keys(SNAKE_MAP).map(Number).filter(p => SNAKE_MAP[p].status === status);

  C.faults = {
    deadPorts: dead,
    deadPortRanges: formatRanges(dead) || 'none',
    healthyPorts: C.healthySnakePorts,
    activePorts: ports('ACTIVE'),
    sparePorts: ports('SPARE'),
    sparePortRanges: formatRanges(ports('SPARE')) || 'none',
    openConsoleChannels: openCh,
    openConsoleChRanges: formatRanges(openCh) || 'none',
    directPatchText: directRuns.join(', '),
    softPatches: soft.map(x => ({ port: x.prefPort, ch: x.ch, name: x.name })),
    softPatchText: soft.map(x => `Port ${x.prefPort} ${x.name} → Ch ${x.ch}`).join('; ') || 'no soft patches',
    brokenFaderCh: C.brokenFaderCh,
    brokenMix: C.brokenMix
  };
  C.formatRanges = formatRanges;
})();
const F = C.faults;

export const RIG = C;
export const FAULTS = F;
export const HEALTHY_SNAKE_PORTS = C.healthySnakePorts;

// A channel can be patched unless it is an open console slot with no healthy port behind it.
export function isPatchableChannel(ch) {
  const item = ALL_32_INPUTS.find(x => x.ch === ch);
  return !!item && !(item.openSlot && !item.prefPort);
}
