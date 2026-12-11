/* =========================================================
   AGCM - KNUST Audio Portal module registry — SINGLE SOURCE OF TRUTH
   Drives the home-page module cards, the portal's desktop rail (tablist),
   the mobile module bar ("Module X / 10" + label) and the mobile module grid.
   • id     — must match the portal's <section id="view-{id}"> and the URL hash.
   • icon   — a symbol name from assets/icons/ui-v1.svg (without the "i-" prefix).
   • label  — short name: rail, mobile bar and mobile grid.
   • title  — long name: home-page card heading.
   • kicker — home-page card kicker; tone — card colour (blue|purp|em|cyan|ind|rose|amb).
   Order here is the tab order everywhere.
   ========================================================= */
export const PORTAL_MODULES = Object.freeze([
  { id: 'planner', icon: 'calendar', label: 'Service Planner', title: 'Service Planner', kicker: 'PLAN & RUN', tone: 'blue',
    desc: 'Coordinate service setups, assign crew leads, run Order of Service cues, and share duty rosters to WhatsApp.' },
  { id: 'channels', icon: 'sliders-horizontal', label: 'Channels', title: 'Channels', kicker: 'CONSOLE VAULT', tone: 'purp',
    desc: 'Interactive 4-band parametric EQ, high-pass filters, gate key filters, and dynamics presets across 32 inputs.' },
  { id: 'checklist', icon: 'list-checks', label: 'Soundcheck', title: 'Soundcheck', kicker: 'PRE-SERVICE', tone: 'em',
    desc: 'Step-by-step pre-service verification from power-up sequencing and line check to multitrack arming.' },
  { id: 'patch', icon: 'cable', label: 'Rig & Patch', title: 'Rig & Patch', kicker: 'RIG, SNAKE & PATCH', tone: 'cyan',
    desc: 'Switch or customize the rig (channels, ports, buses, DCAs, faults), map healthy stagebox inputs, and export printable patch sheets.' },
  { id: 'mastering', icon: 'sliders-vertical', label: 'Mixing & Mastering', title: 'Mixing & Mastering', kicker: 'PRO AUDIO LAB', tone: 'ind',
    desc: 'Core live Front-of-House mixing layers with an interactive broadcast loudness simulator.' },
  { id: 'recording', icon: 'mic', label: 'Recording & Editing', title: 'Recording & Editing', kicker: 'CAPTURE & DAW', tone: 'em',
    desc: 'PreSonus Capture 32-track USB stem recording, Adobe Audition surgical cleanup, and Dunamis Pod export.' },
  { id: 'matrix', icon: 'audio-waveform', label: 'Frequency Masking', title: 'Frequency Masking', kicker: 'UNMASKING', tone: 'rose',
    desc: '20 Hz–20 kHz octave allocation and complementary EQ rules to unmask Kick vs. Bass, Keys, and Vocals.' },
  { id: 'forensics', icon: 'chart-column', label: 'Audio Reference', title: 'Audio Reference Lab', kicker: 'BENCHMARKS', tone: 'blue',
    desc: 'Measured multitrack stem benchmarks showing active RMS, peak headroom, phase polarity, and spectral fixes.' },
  { id: 'calculators', icon: 'ruler', label: 'Venue Calculators', title: 'Venue Acoustic Calculators', kicker: 'ACOUSTIC TOOLS', tone: 'amb',
    desc: 'Delay speaker timing, subwoofer crossover wavelength alignment, and BPM reverb/delay calculators.' },
  { id: 'sop', icon: 'mic-vocal', label: 'Gear', title: 'Gear', kicker: 'STANDARD & GEAR', tone: 'em',
    desc: 'Wireless mic color-tape standard, rapid console swap procedure, handbooks, and equipment log.' }
].map(m => Object.freeze(m)));

export const PORTAL_MODULE_IDS = Object.freeze(PORTAL_MODULES.map(m => m.id));
export const portalModule = id => PORTAL_MODULES.find(m => m.id === id) || null;
export const PORTAL_PATH = '/tools/foh-portal.html';
