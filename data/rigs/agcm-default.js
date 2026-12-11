/* =========================================================
   AGCM - KNUST built-in rig preset "agcm-default" (agcm-rig schema v1)
   The department's real Great Hall rig: console, AudioLink 32×8 stagebox, the 32-channel input list,
   output buses (MIX 1–8 → Out A–H), DCAs, hardware faults, EQ and patch presets, PA, recording
   settings, venues and crew roles. Pure data: js/rig/schema.js validates it and js/rig/derive.js
   (deriveRig) works out the live patch, healthy/spare ports, open console channels and fault text.
   data/hardware.js re-exports the derived rig in its old shape for the portal.

   Editing rules
   • channels[].port is the stagebox input patched to that channel. A channel whose port is in
     faults.deadInputs loses it when the rig is derived: an open slot just stays open, any other
     channel is soft-patched by the portal to the next free healthy port (and deriveRig warns).
     homePort (optional) records the channel's own port when it is deliberately soft-patched
     elsewhere (Playback: home Port 32 is dead, so it runs on Port 29).
   • Text fields may use {ch:…} {port:…} {bus:…} {out:…} {dca:…} tokens (see js/rig/tokens.js);
     deriveRig resolves them, so a renumbered rig never shows stale numbers.
   • channels[].key is the saved-state / EQ-preset key (legacy ids — keep them stable).
   • channels[].tape mirrors the stage colour-tape standard (data/content/defaults.js MIC_COLOR_CODES).
   • This preset is read-only in the portal: the Rig Editor duplicates it before any edit.
   • Keep docs/database-schema-blueprint.sql's hardware_faults seed and docs/ARCHITECTURE.md's
     fault-bypass rules in sync with faults (scripts/check-data.mjs enforces it).
   ========================================================= */
export const AGCM_DEFAULT_RIG = {
  schema: 'agcm-rig',
  schemaVersion: 1,
  id: 'agcm-default',
  name: 'AGCM - KNUST Great Hall Rig',
  builtIn: true,

  console: {
    short: 'Console',
    name: 'FOH Console',
    model: 'FOH Mixing Console',
    full: 'Digital FOH Mixing Console',
    channelCount: 32,
    eqBands: 4, // parametric bands per channel strip (eqPresets[].eq has at most this many)
    busPrefix: 'MIX',
    sceneSlot: 'AGCM_GREAT_HALL_BASE',
    rescueChannel: 'bv1', // the BV channel LV is soft-swapped to if they grab a BV mic
    subBus: 'subs'
  },

  stagebox: {
    brand: 'AudioLink',
    spec: '32×8',
    inputCount: 32,
    outputPorts: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
  },

  // ── HARDWARE FAULTS: edit these when the rig changes; everything else is derived ──
  faults: {
    deadInputs: [18, 19, 20, 21, 30, 31, 32], // stagebox input ports
    brokenFaders: [18],                        // console fader numbers
    faultyBuses: ['open']                      // bus ids (MIX 2), left unassigned
  },

  // Console Patch List (Inputs 1–32)
  channels: [
    { ch: 1, id: 'kick-in', key: 'kick', name: 'Kick In', mic: 'Dynamic Kick Mic', port: 1, hpf: '35 Hz', pol: '0°', gateKey: '145 Hz', bus: '{bus:subs} Subs + Main L/R', defaultOn: true, group: 'Drums' },
    { ch: 2, id: 'kick-out', key: 'ch02', name: 'Kick Out', mic: 'Sub / Outer Kick Mic', port: 2, hpf: '30 Hz', pol: '0°', gateKey: '60 Hz', bus: '{bus:subs} Subs + Main L/R', defaultOn: true, group: 'Drums' },
    { ch: 3, id: 'snare-top', key: 'ch11', name: 'Snare Top', mic: 'Cardioid Dynamic', port: 3, hpf: '100 Hz', pol: '0°', gateKey: 'Exp 190 Hz', bus: 'Drums + Plate FX', defaultOn: true, group: 'Drums' },
    { ch: 4, id: 'snare-bottom', key: 'ch28', name: 'Snare Bottom', mic: 'Cardioid Dynamic', port: 4, hpf: '160 Hz', pol: 'Ø ON (-180°)', gateKey: 'Key 200 Hz', bus: 'Drums Bus', defaultOn: true, group: 'Drums' },
    { ch: 5, id: 'tom1', key: 'tom1', name: 'Rack Tom 1', mic: 'Clip-On Dynamic', port: 5, hpf: '95 Hz', pol: 'Ø ON (-180°)', gateKey: '170 Hz', bus: 'Drums + Main L/R', defaultOn: true, group: 'Drums' },
    { ch: 6, id: 'tom2', key: 'tom2', name: 'Rack Tom 2', mic: 'Clip-On Dynamic', port: 6, hpf: '80 Hz', pol: '0°', gateKey: '140 Hz', bus: 'Drums + Main L/R', defaultOn: true, group: 'Drums' },
    { ch: 7, id: 'tom3', key: 'ch05', name: 'Rack Tom 3', mic: 'Clip-On Dynamic', port: 7, hpf: '70 Hz', pol: '0°', gateKey: '120 Hz', bus: 'Drums + Main L/R', defaultOn: true, group: 'Drums' },
    { ch: 8, id: 'floor-tom', key: 'floortom', name: 'Floor Tom', mic: 'Dynamic Tom Mic', port: 8, hpf: '55 Hz', pol: 'Ø ON (-180°)', gateKey: '95 Hz (Blocks Snare)', bus: '{bus:subs} Subs + Main L/R', defaultOn: true, group: 'Drums' },
    { ch: 9, id: 'bass', key: 'bass', name: 'Bass Guitar', mic: 'Active / Passive DI', port: 9, hpf: '38 Hz', pol: 'Ø ON (-180°)', gateKey: 'Exp -52dB', bus: '{bus:subs} Subs + Main L/R', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 10, id: 'guitar', key: 'guitar', name: 'Electric Guitar', mic: 'Amp Cab Dynamic / DI', port: 10, hpf: '110 Hz', pol: '0°', gateKey: 'Exp -48dB', bus: 'Band Bus (Pan R35)', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 11, id: 'keys-main', key: 'keys1', name: 'Main Keys', mic: 'Mono / Stereo DI', port: 11, hpf: '120 Hz', pol: '0°', gateKey: 'OFF', bus: 'Band Bus (Pan L45)', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 12, id: 'keys-aux', key: 'keys2', name: 'Aux Keys', mic: 'DI (-20dB Pad)', port: 12, hpf: '140 Hz', pol: '0°', gateKey: 'OFF', bus: 'Band Bus (Pan R45)', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 13, id: 'sax', key: 'ch22', name: 'Saxophone', mic: 'Bell Clip / Dynamic', port: 13, hpf: '130 Hz', pol: '0°', gateKey: 'Exp -40dB', bus: 'Band Bus (Pan L30)', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 14, id: 'trumpet', key: 'ch14', name: 'Trumpet', mic: 'Dynamic Brass Mic', port: 14, hpf: '140 Hz', pol: '0°', gateKey: 'Exp -40dB', bus: 'Band Bus (Pan R30)', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 15, id: 'loops', key: 'ch30', name: 'Loops / Stems', mic: 'Audio Interface / DI', port: 15, hpf: '40 Hz', pol: '0°', gateKey: 'OFF', bus: '{bus:subs} Subs + Main L/R', defaultOn: true, group: 'Band, Horns & Loops' },
    { ch: 16, id: 'pastor', key: 'ch19', name: 'Pastor', mic: 'Wireless Headset/Handheld', port: 16, hpf: '125 Hz', pol: '0°', gateKey: 'Soft Exp 2:1', bus: '{dca:speech} (100% Dry)', defaultOn: true, group: 'Pastor, Playback & Open' },
    { ch: 17, id: 'lead-vocal', key: 'lv', name: 'Lead Vocal', mic: 'Primary SM58 / Beta 58A', port: 17, hpf: '80 Hz', pol: '0°', gateKey: 'Soft Exp 2:1', bus: 'Main L/R + Hall FX', defaultOn: true, group: 'Lead & BVs', tape: 'red' },
    { ch: 18, id: 'open-18', key: 'ch18', name: 'Open (Port {port:open-18} Broken)', mic: 'Leave Ch {ch:open-18} Open', port: 18, hpf: 'OPEN', pol: '—', gateKey: 'Port {port:open-18} BROKEN', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 19, id: 'open-19', key: 'ch20', name: 'Open (Port {port:open-19} Broken)', mic: 'Leave Ch {ch:open-19} Open', port: 19, hpf: 'OPEN', pol: '—', gateKey: 'Port {port:open-19} BROKEN', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 20, id: 'open-20', key: 'ch21', name: 'Open (Port {port:open-20} Broken)', mic: 'Leave Ch {ch:open-20} Open', port: 20, hpf: 'OPEN', pol: '—', gateKey: 'Port {port:open-20} BROKEN', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 21, id: 'open-21', key: 'ch23', name: 'Open (Port {port:open-21} Broken)', mic: 'Leave Ch {ch:open-21} Open', port: 21, hpf: 'OPEN', pol: '—', gateKey: 'Port {port:open-21} BROKEN', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 22, id: 'bv1', key: 'bv1', name: 'BV 1 (Soprano)', mic: 'Cardioid Dynamic', port: 22, hpf: '135 Hz', pol: '0°', gateKey: 'Exp 3:1 (-36dB)', bus: '{dca:bv} + {bus:bv-mon} (L25)', defaultOn: true, group: 'Lead & BVs', tape: 'blue' },
    { ch: 23, id: 'bv2', key: 'ch24', name: 'BV 2 (Soprano)', mic: 'Cardioid Dynamic', port: 23, hpf: '135 Hz', pol: '0°', gateKey: 'Exp 3:1 (-36dB)', bus: '{dca:bv} + {bus:bv-mon} (R25)', defaultOn: true, group: 'Lead & BVs', tape: 'blue' },
    { ch: 24, id: 'bv3', key: 'ch15', name: 'BV 3 (Alto)', mic: 'Cardioid Dynamic', port: 24, hpf: '130 Hz', pol: '0°', gateKey: 'Exp 3:1 (-36dB)', bus: '{dca:bv} + {bus:bv-mon} (L35)', defaultOn: true, group: 'Lead & BVs', tape: 'green' },
    { ch: 25, id: 'bv4', key: 'ch25', name: 'BV 4 (Alto)', mic: 'Cardioid Dynamic', port: 25, hpf: '130 Hz', pol: '0°', gateKey: 'Exp 3:1 (-36dB)', bus: '{dca:bv} + {bus:bv-mon} (R35)', defaultOn: true, group: 'Lead & BVs', tape: 'green' },
    { ch: 26, id: 'bv5', key: 'bv3', name: 'BV 5 (Tenor)', mic: 'Cardioid Dynamic (+6dB)', port: 26, hpf: '130 Hz', pol: '0°', gateKey: 'Exp 3:1 (-38dB)', bus: '{dca:bv} + {bus:bv-mon} (L15)', defaultOn: true, group: 'Lead & BVs', tape: 'yellow' },
    { ch: 27, id: 'bv6', key: 'bv4', name: 'BV 6 (Tenor)', mic: 'Cardioid Dynamic', port: 27, hpf: '130 Hz', pol: '0°', gateKey: 'Exp 3:1 (-38dB)', bus: '{dca:bv} + {bus:bv-mon} (R15)', defaultOn: true, group: 'Lead & BVs', tape: 'purple' },
    { ch: 28, id: 'spare', key: 'ch26', name: 'Open (Port {port:spare} Spare)', mic: 'Spare Healthy Port {port:spare}', port: 28, hpf: '100 Hz', pol: '0°', gateKey: 'Open / Spare', bus: 'Assignable Spare', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 29, id: 'open-29', key: 'ch27', name: 'Open (Ch {ch:open-29})', mic: 'Port {port:playback} Soft-Patched → Ch {ch:playback}', port: null, hpf: 'OPEN', pol: '—', gateKey: 'Open', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 30, id: 'open-30', key: 'ch29', name: 'Open (Port {port:open-30} Broken)', mic: 'Leave Ch {ch:open-30} Open', port: 30, hpf: 'OPEN', pol: '—', gateKey: 'Port {port:open-30} BROKEN', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 31, id: 'open-31', key: 'ch12', name: 'Open (Port {port:open-31} Broken)', mic: 'Leave Ch {ch:open-31} Open', port: 31, hpf: 'OPEN', pol: '—', gateKey: 'Port {port:open-31} BROKEN', bus: 'Unassigned / Open', defaultOn: false, openSlot: true, group: 'Pastor, Playback & Open' },
    { ch: 32, id: 'playback', key: 'ch31', name: 'Playback', mic: 'Port {port:playback} → Soft-Patch Ch {ch:playback}', port: 29, homePort: 32, hpf: '45 Hz', pol: '0°', gateKey: 'OFF', bus: 'Main L/R ({bus:main-l}/{bus:main-r|num})', defaultOn: true, group: 'Pastor, Playback & Open' }
  ],

  // Console Patch List (Outputs MIX 1–8). Routing to the stagebox lives on outputs[].bus.
  buses: [
    { id: 'subs',     mix: 1, name: 'SUBS',         note: 'Aux-fed Sub Bus (Kick, Bass, Floor Tom, Keys/Loops)' },
    { id: 'open',     mix: 2, name: 'Open',         note: 'Leave Physical {bus:open} Unassigned / Open' },
    { id: 'band-mon', mix: 3, name: 'BAND MONITOR', note: 'Stage Instrument & Drum Monitor Bus' },
    { id: 'bv-mon',   mix: 4, name: 'BV MONITOR',   note: 'Vocalists & Choir Stage Wedge Bus' },
    { id: 'main-l',   mix: 5, name: 'MAIN L',       note: 'FOH Left Master Matrix / Bus' },
    { id: 'main-r',   mix: 6, name: 'MAIN R',       note: 'FOH Right Master Matrix / Bus' },
    { id: 'delay-l',  mix: 7, name: 'DELAY L',      note: 'Delay Fill Left Bus' },
    { id: 'delay-r',  mix: 8, name: 'DELAY R',      note: 'Delay Fill Right Bus' }
  ],

  // Physical AudioLink Patch List (Outputs A–H). bus: null = not fed by a console MIX (consoleOut says what).
  outputs: [
    { id: 'main-l',   port: 'A', name: 'Main PA Left',  bus: 'main-l',   role: 'Primary Left Line Array / FOH Top' },
    { id: 'main-r',   port: 'B', name: 'Main PA Right', bus: 'main-r',   role: 'Primary Right Line Array / FOH Top' },
    { id: 'subs',     port: 'C', name: 'Subs',          bus: 'subs',     role: 'Mono/Center Subwoofer Bus → {rig:pa.dsp.short} (38–90 Hz)' },
    { id: 'delay-l',  port: 'D', name: 'Delay Left',    bus: 'delay-l',  role: 'Mid-Hall Delay Fill Left (Time-Aligned)' },
    { id: 'delay-r',  port: 'E', name: 'Delay Right',   bus: 'delay-r',  role: 'Mid-Hall Delay Fill Right (Time-Aligned)' },
    { id: 'bv-mon',   port: 'F', name: 'BV Monitors',   bus: 'bv-mon',   role: 'Backing Vocal Stage Wedge Mix' },
    { id: 'fills',    port: 'G', name: 'Front Fills / IEMs (Depending on event/service)', bus: null, consoleOut: 'Aux / Event Dependent', role: 'Front Fill Speakers or In-Ear Monitor Feed' },
    { id: 'band-mon', port: 'H', name: 'Band Monitor',  bus: 'band-mon', role: 'Drums, Keys & Band Stage Wedge Mix' }
  ],

  dcas: [
    { id: 'bv',     name: 'BV DCA',     channels: ['bv1', 'bv2', 'bv3', 'bv4', 'bv5', 'bv6'] },
    { id: 'speech', name: 'Speech DCA', channels: ['pastor'] }
  ],

  // Patch-builder presets. channels: 'defaults' (every defaultOn channel), 'defaults+spare' (plus open
  // slots with a healthy port) or a list of channel ids. Channels without a healthy port are dropped.
  patchPresets: {
    full_sunday:     { label: 'Full Master Patch',     channels: 'defaults' },
    midweek_compact: { label: 'Midweek / Dining Hall', channels: ['kick-in', 'snare-top', 'tom1', 'floor-tom', 'bass', 'guitar', 'keys-main', 'keys-aux', 'pastor', 'lead-vocal', 'bv1', 'bv2', 'bv3', 'bv4', 'bv5', 'bv6', 'playback'] },
    acoustic_prayer: { label: 'Prayer / Acoustic Set', channels: ['bass', 'keys-main', 'pastor', 'lead-vocal', 'bv1', 'bv2', 'bv3', 'bv5', 'playback'] },
    all_31:          { label: 'Full + Spare Ports',    channels: 'defaults+spare' }
  },

  // Channel-strip EQ starting points, keyed by channels[].key (HPF Hz, the problem frequency the
  // portal's EQ canvas highlights, and four parametric bands).
  eqPresets: {
    lv: { hpf: 80, problemFreq: 786, problemGain: 9.5, eq: [
      { freq: 240, q: 1, gain: 4.5, desc: 'Restore chest warmth (200–300 Hz body)' },
      { freq: 786, q: 3, gain: -4.5, desc: 'Cut nasal capsule resonance @ 786 Hz' },
      { freq: 1150, q: 2.2, gain: -3.5, desc: 'Tame 800Hz–2kHz belt harshness' },
      { freq: 8000, q: 0.7, gain: 3.5, desc: 'High-shelf air & vocal presence' }
    ] },
    kick: { hpf: 35, problemFreq: 97, problemGain: 8.5, eq: [
      { freq: 56, q: 1.4, gain: 5.5, desc: 'Deep sub-bass chest thump boost' },
      { freq: 98, q: 2.8, gain: -7.5, desc: 'Cut hollow 96.9 Hz knock & Bass collision' },
      { freq: 210, q: 1.6, gain: -7, desc: 'Clear shell cardboard boxiness (160–350 Hz)' },
      { freq: 3800, q: 1.4, gain: 6.5, desc: 'Beater click & transient snap' }
    ] },
    ch02: { hpf: 30, problemFreq: 180, problemGain: 6, eq: [
      { freq: 52, q: 1.5, gain: 4.5, desc: 'Deep 52 Hz sub weight' },
      { freq: 160, q: 2.2, gain: -6, desc: 'Remove resonant head boom' },
      { freq: 400, q: 1.8, gain: -4.5, desc: 'Scoop outer shell boxiness' },
      { freq: 2500, q: 1.2, gain: -3, desc: 'Let Ch {ch:kick-in} Kick In own beater click' }
    ] },
    ch11: { hpf: 100, problemFreq: 520, problemGain: 5.5, eq: [
      { freq: 185, q: 1.4, gain: 3, desc: 'Fat snare body & chest weight' },
      { freq: 520, q: 2.4, gain: -4, desc: 'Cut boxy ring overhang' },
      { freq: 1100, q: 2, gain: -2, desc: 'Clear vocal pocket' },
      { freq: 4500, q: 1.2, gain: 3.5, desc: 'Crisp rimshot crack & wire snap' }
    ] },
    ch28: { hpf: 160, problemFreq: 450, problemGain: 5, eq: [
      { freq: 185, q: 1.8, gain: -4, desc: 'Let Snare Top own fundamental weight' },
      { freq: 450, q: 2.2, gain: -4.5, desc: 'Cut snare buzz ring' },
      { freq: 3800, q: 1.4, gain: 3.5, desc: 'Crisp snare wire snap' },
      { freq: 9500, q: 0.8, gain: 3, desc: 'Sizzle air' }
    ] },
    tom1: { hpf: 95, problemFreq: 420, problemGain: 6, eq: [
      { freq: 165, q: 1.6, gain: 3.5, desc: 'Reinforce 172 Hz fundamental rack tom body' },
      { freq: 420, q: 2.2, gain: -6.5, desc: 'Scoop cardboard boxiness & snare wash' },
      { freq: 850, q: 2, gain: -3, desc: 'Reduce mid-range ring overhang' },
      { freq: 4800, q: 1.5, gain: 4, desc: 'Stick attack definition' }
    ] },
    tom2: { hpf: 80, problemFreq: 360, problemGain: 5, eq: [
      { freq: 138, q: 1.5, gain: 4, desc: 'Boost 140 Hz mid-tom fundamental punch' },
      { freq: 360, q: 2.2, gain: -6, desc: 'Clean papery boxiness' },
      { freq: 900, q: 1.8, gain: -2.5, desc: 'Tighten sustain tail' },
      { freq: 4500, q: 1.4, gain: 4.5, desc: 'Stick attack snap' }
    ] },
    ch05: { hpf: 70, problemFreq: 340, problemGain: 5.5, eq: [
      { freq: 118, q: 1.5, gain: 4, desc: 'Low rack tom fundamental punch' },
      { freq: 340, q: 2.4, gain: -6, desc: 'Cut tubby mid-ring' },
      { freq: 800, q: 1.8, gain: -2.5, desc: 'Clean sustain overhang' },
      { freq: 4400, q: 1.4, gain: 4, desc: 'Stick attack snap' }
    ] },
    floortom: { hpf: 55, problemFreq: 205, problemGain: 7.5, eq: [
      { freq: 88, q: 1.5, gain: 5, desc: 'Deep Floor Tom thunder fundamental' },
      { freq: 205, q: 2.8, gain: -6.5, desc: 'Notch 204.6 Hz Snare bleed & tubby resonance' },
      { freq: 380, q: 2, gain: -5, desc: 'Remove hollow barrel ring' },
      { freq: 4200, q: 1.5, gain: 4.5, desc: 'Beater/stick articulation' }
    ] },
    bass: { hpf: 38, problemFreq: 108, problemGain: 8, eq: [
      { freq: 62, q: 1.5, gain: -2.5, desc: 'Leave 50–65 Hz sub pocket priority to Kick Drum' },
      { freq: 115, q: 1.8, gain: 2.5, desc: 'Controlled upper-bass note sustain pocket' },
      { freq: 230, q: 2.2, gain: -4.5, desc: 'Clean low-mid mud buildup' },
      { freq: 1100, q: 1.4, gain: 6.5, desc: 'Bring out finger/fret harmonic definition' }
    ] },
    guitar: { hpf: 110, problemFreq: 2509, problemGain: 11, eq: [
      { freq: 320, q: 1.4, gain: 4.5, desc: 'Restore missing lower-mid guitar body' },
      { freq: 1100, q: 1.6, gain: 2, desc: 'Support musical midrange note weight' },
      { freq: 2510, q: 3.5, gain: -7.5, desc: 'Surgical notch on 2,508.6 Hz ice-pick spike' },
      { freq: 6500, q: 1.2, gain: -4, desc: 'Smooth harsh digital fizz above 6 kHz' }
    ] },
    keys1: { hpf: 120, problemFreq: 312, problemGain: 8, eq: [
      { freq: 180, q: 1.8, gain: -3.5, desc: 'Clear left-hand low-mid chord thickness' },
      { freq: 315, q: 2.2, gain: -6, desc: 'Carve 312 Hz pad mud colliding with BVs' },
      { freq: 580, q: 2, gain: -3.5, desc: 'Open pocket for Lead Vocal chest & warmth' },
      { freq: 4500, q: 1, gain: 3.5, desc: 'Restore piano hammer clarity & air' }
    ] },
    keys2: { hpf: 140, problemFreq: 463, problemGain: 7.5, eq: [
      { freq: 280, q: 1.8, gain: -3, desc: 'Trim lower synth body' },
      { freq: 465, q: 2.4, gain: -5.5, desc: 'Cut dominant 463 Hz boxy synth horn buildup' },
      { freq: 1250, q: 2, gain: -4, desc: 'Carve vocal presence pocket for LV & Tenors' },
      { freq: 7500, q: 0.8, gain: 2, desc: 'Smooth top shimmer' }
    ] },
    ch22: { hpf: 130, problemFreq: 2250, problemGain: 7, eq: [
      { freq: 220, q: 1.4, gain: 2, desc: 'Warm brass body' },
      { freq: 560, q: 2.2, gain: -3, desc: 'Reduce horn honk' },
      { freq: 2250, q: 2.8, gain: -4.5, desc: 'Tame piercing reed bite' },
      { freq: 9000, q: 0.8, gain: 1.5, desc: 'Breath air' }
    ] },
    ch14: { hpf: 140, problemFreq: 1850, problemGain: 6.5, eq: [
      { freq: 260, q: 1.4, gain: 2, desc: 'Add lower brass warmth' },
      { freq: 680, q: 2, gain: -3, desc: 'Clear midrange horn boxiness' },
      { freq: 1850, q: 2.6, gain: -4.5, desc: 'Tame aggressive upper-mid brass bite' },
      { freq: 8500, q: 1, gain: -2, desc: 'Smooth harsh high harmonics' }
    ] },
    ch30: { hpf: 40, problemFreq: 280, problemGain: 5, eq: [
      { freq: 65, q: 1.4, gain: 2, desc: 'Controlled sub-loop warmth' },
      { freq: 280, q: 2.2, gain: -4, desc: 'Cut loop low-mid mud' },
      { freq: 1200, q: 1.8, gain: -2.5, desc: 'Keep vocal pocket open' },
      { freq: 8000, q: 0.8, gain: 2, desc: 'Crisp shaker/percussion top air' }
    ] },
    ch19: { hpf: 125, problemFreq: 315, problemGain: 6, eq: [
      { freq: 190, q: 1.6, gain: -2.5, desc: 'Control chest proximity boom' },
      { freq: 315, q: 2.8, gain: -4.5, desc: 'Ring out primary hall feedback node' },
      { freq: 2500, q: 2.2, gain: -2, desc: 'Prevent PA horn harshness on loud preaching' },
      { freq: 6500, q: 1, gain: 2, desc: 'Crisp consonant diction' }
    ] },
    ch18: { hpf: 120, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-18} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:open-18} Broken' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Start BVs at Ch {ch:bv1}' }
    ] },
    ch20: { hpf: 120, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-19} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:open-19} Broken' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Start BVs at Ch {ch:bv1}' }
    ] },
    ch21: { hpf: 120, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-20} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:open-20} Broken' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Start BVs at Ch {ch:bv1}' }
    ] },
    ch23: { hpf: 120, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-21} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:open-21} Broken' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Start BVs at Ch {ch:bv1}' }
    ] },
    bv1: { hpf: 135, problemFreq: 312, problemGain: 7.5, eq: [
      { freq: 312, q: 2.5, gain: -5.5, desc: 'Cut 312.2 Hz stage wash & proximity mud' },
      { freq: 620, q: 2.2, gain: -3.5, desc: 'Clean boxy honk' },
      { freq: 2800, q: 1.8, gain: -2, desc: 'Tuck slightly behind Lead Vocal presence pocket' },
      { freq: 7500, q: 0.8, gain: 2.5, desc: 'Soft harmonic blend air' }
    ] },
    ch24: { hpf: 140, problemFreq: 330, problemGain: 6, eq: [
      { freq: 220, q: 1.5, gain: -2, desc: 'Keep choir low end lean' },
      { freq: 330, q: 2.4, gain: -4.5, desc: 'Cut cumulative mud' },
      { freq: 3000, q: 1.8, gain: -2.5, desc: 'Carve center Lead Vocal space' },
      { freq: 10500, q: 0.8, gain: 2.5, desc: 'Soprano air halo' }
    ] },
    ch15: { hpf: 130, problemFreq: 340, problemGain: 6.5, eq: [
      { freq: 210, q: 1.4, gain: -1.5, desc: 'Keep alto chest lean' },
      { freq: 340, q: 2.4, gain: -4.5, desc: 'Cut lower-mid ensemble mud' },
      { freq: 2900, q: 1.8, gain: -2, desc: 'Sit behind Lead Vocal pocket' },
      { freq: 9500, q: 0.8, gain: 2, desc: 'Smooth choir air blend' }
    ] },
    ch25: { hpf: 135, problemFreq: 350, problemGain: 6, eq: [
      { freq: 210, q: 1.5, gain: -2, desc: 'Control chest buildup' },
      { freq: 350, q: 2.4, gain: -4.5, desc: 'Clean lower-mid wooliness' },
      { freq: 2800, q: 1.8, gain: -2, desc: 'Blend behind Lead Vocal' },
      { freq: 9500, q: 0.8, gain: 2, desc: 'Top sheen' }
    ] },
    bv3: { hpf: 130, problemFreq: 700, problemGain: 7, eq: [
      { freq: 240, q: 1.5, gain: 2, desc: 'Support Tenor lower chest note weight' },
      { freq: 700, q: 2.6, gain: -5.5, desc: 'Cut dominant 699.8 Hz boxy/nasal throat resonance' },
      { freq: 1400, q: 2, gain: -3, desc: 'Prevent Tenor from masking Lead Vocal @ 1–2 kHz' },
      { freq: 7000, q: 0.8, gain: 2.5, desc: 'Blend top air with BV group' }
    ] },
    bv4: { hpf: 135, problemFreq: 786, problemGain: 9, eq: [
      { freq: 240, q: 1.2, gain: 3, desc: 'Compensate weak low-mid capsule output' },
      { freq: 786, q: 3, gain: -5.5, desc: 'Tame 786.0 Hz capsule resonance spike' },
      { freq: 1300, q: 2.2, gain: -3.5, desc: 'Carve nasal upper-mids' },
      { freq: 7500, q: 0.8, gain: 2.5, desc: 'Add top-end air' }
    ] },
    ch26: { hpf: 100, problemFreq: 320, problemGain: 4, eq: [
      { freq: 200, q: 1.5, gain: -2, desc: 'Control proximity boom' },
      { freq: 320, q: 2.2, gain: -3.5, desc: 'Clean low-mid mud' },
      { freq: 2800, q: 1.6, gain: 1.5, desc: 'Clear articulation' },
      { freq: 8000, q: 0.8, gain: 2, desc: 'Natural air' }
    ] },
    ch27: { hpf: 100, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-29} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:playback} → Ch {ch:playback}' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Use Ch {ch:playback} for Playback' }
    ] },
    ch29: { hpf: 100, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-30} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:open-30} Broken' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Leave Open' }
    ] },
    ch12: { hpf: 100, problemFreq: 500, problemGain: 0, eq: [
      { freq: 120, q: 1, gain: 0, desc: 'Channel {ch:open-31} Open' },
      { freq: 500, q: 1, gain: 0, desc: 'Port {port:open-31} Broken' },
      { freq: 2000, q: 1, gain: 0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1, gain: 0, desc: 'Leave Open' }
    ] },
    ch31: { hpf: 45, problemFreq: 2500, problemGain: 3.5, eq: [
      { freq: 65, q: 1.2, gain: 1, desc: 'Warm walk-in sub presence' },
      { freq: 300, q: 1.8, gain: -2, desc: 'Reduce hall boom' },
      { freq: 2500, q: 1.8, gain: -2.5, desc: 'Reduce ear fatigue on loud masters' },
      { freq: 10000, q: 0.8, gain: 1, desc: 'Smooth top end' }
    ] }
  },

  pa: {
    dsp: { short: 'DX2496', full: 'Behringer DX2496', subHpfHz: 38, crossoverHz: 90, slope: 'LR24' },
    amp: { model: 'Vatasa IDOL 13', channels: 2, wattsPerChannel: 1300, inputTrimDb: -3 },
    tops: { model: 'VS-215P', aesWatts: 1000 }
  },

  recording: {
    app: 'PreSonus Capture',
    interface: 'Console USB 32×32',
    sampleRateHz: 48000,
    altSampleRateHz: 44100,
    bitDepth: 24,
    tapPoint: 'Pre-EQ / Pre-Fader',
    targetRmsDbfs: -18,
    maxPeakDbfs: -6,
    minFreeDiskGb: 25
  },

  venues: {
    primary: 'Great Hall',
    midweek: 'Independence Hall Dining Hall',
    list: [
      'Great Hall',
      'Great Hall Foyer',
      'Independence Hall Dining Hall',
      'Queens Hall Dining Hall',
      'Africa Hall Dining Hall',
      'Katanga Hall Dining Hall',
      'CCB Auditorium'
    ],
    // Great Hall measurements for the delay calculator's quick-pick buttons.
    quickDistances: [
      { label: 'Kick→Tom1 (1.0m)', m: 1.0 },
      { label: 'Kick→FloorTom (1.4m)', m: 1.4 },
      { label: 'Stage Depth (3.2m)', m: 3.2 },
      { label: 'Mid-Hall Delay Fill (18.5m)', m: 18.5 },
      { label: 'Back Wall (48.1m)', m: 48.1 }
    ]
  },

  // id is the stable roleId that service-plan crew assignments are keyed by (keep ids stable).
  crewRoles: [
    { id: 'foh-engineer',     role: 'FOH Console Engineer',       person: 'Assigned FOH Console Lead' },
    { id: 'monitor-engineer', role: 'Monitor / Stage Engineer',   person: 'Assign Tech' },
    { id: 'mic-runner',       role: 'Stage / Mic Runner',         person: 'Assign Runner' },
    { id: 'recording-lead',   role: 'Recording & Mastering Lead', person: 'Assign Tech' },
    { id: 'setup-lead',       role: 'Setup & Conveyance Lead',    person: 'Assign Crew' }
  ]
};
