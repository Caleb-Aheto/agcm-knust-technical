/* =========================================================
   AGCM - KNUST Audio Portal module registry — SINGLE SOURCE OF TRUTH
   Drives the portal's desktop rail (tablist), the mobile module bar ("Module X / 7" + label), the
   mobile module grid, each module's in-page section jump bar, and URL-hash routing (including the
   legacy hashes of the v1.14 ten-module layout).
   • id       — must match the portal's <section id="view-{id}"> and the URL hash.
   • icon     — a symbol name from assets/icons/ui-v1.svg (without the "i-" prefix).
   • label    — short name: rail, mobile bar and mobile grid.
   • title    — long name.
   • kicker   — short category caption; tone — accent (blue = indigo, amber in Booth | gold). Status colours
                (green/red) are reserved for live state, never for navigation.
   • sections — optional in-page sections ({ id, label }); each id is an element inside view-{id}.
                The module renders a jump bar from them, and #<section id> deep-links to it.
   • js       — the module's controller in js/portal/modules/.
   Order here is the tab order everywhere.
   ========================================================= */
export const PORTAL_MODULES = Object.freeze([
  { id: 'planner', icon: 'calendar', label: 'Planner', title: 'Service Planner', kicker: 'PLAN & RUN', tone: 'blue', js: 'planner.js',
    desc: 'Coordinate service setups, assign crew leads, run Order of Service cues, and share duty rosters to WhatsApp.' },
  { id: 'patch', icon: 'cable', label: 'Rig & Patch', title: 'Rig & Patch', kicker: 'RIG, SNAKE & PATCH', tone: 'blue', js: 'rig-patch.js',
    desc: 'Switch or customize the rig (channels, ports, buses, DCAs, faults), map healthy stagebox inputs, and export printable patch sheets.' },
  { id: 'channels', icon: 'sliders-horizontal', label: 'Channels', title: 'Channels', kicker: 'CONSOLE VAULT', tone: 'blue', js: 'channels.js',
    desc: 'Interactive parametric EQ, high-pass filters, gate key filters and dynamics presets for every rig channel, with measured reference levels.' },
  { id: 'checklist', icon: 'list-checks', label: 'Soundcheck', title: 'Soundcheck', kicker: 'PRE-SERVICE', tone: 'blue', js: 'soundcheck.js',
    desc: 'Step-by-step pre-service verification from power-up sequencing and line check to multitrack arming.' },
  { id: 'recording', icon: 'mic', label: 'Recording & Mastering', title: 'Recording & Mastering', kicker: 'CAPTURE, DAW & MASTER', tone: 'gold', js: 'recording-mastering.js',
    desc: 'Multitrack stem capture, Adobe Audition cleanup and export, live FOH mixing layers and a broadcast loudness simulator.',
    sections: [
      { id: 'rec-capture', label: 'Recording & Editing' },
      { id: 'rec-mastering', label: 'Mixing & Mastering' }
    ] },
  { id: 'reference', icon: 'chart-column', label: 'Reference', title: 'Reference', kicker: 'BENCHMARKS & TOOLS', tone: 'blue', js: 'reference.js',
    desc: 'Measured stem benchmarks, frequency masking guide, venue acoustic calculators and the department strategy vault.',
    sections: [
      { id: 'ref-audio', label: 'Audio Reference' },
      { id: 'ref-masking', label: 'Frequency Masking' },
      { id: 'ref-calculators', label: 'Calculators' },
      { id: 'ref-strategies', label: 'Strategies' }
    ] },
  { id: 'gear', icon: 'mic-vocal', label: 'Gear', title: 'Gear', kicker: 'STANDARD & GEAR', tone: 'blue', js: 'gear.js',
    desc: 'Wireless mic color-tape standard, rapid console swap procedure, handbooks, and equipment log.' }
].map(m => Object.freeze({ ...m, sections: Object.freeze((m.sections || []).map(s => Object.freeze(s))) })));

export const PORTAL_MODULE_IDS = Object.freeze(PORTAL_MODULES.map(m => m.id));
export const portalModule = id => PORTAL_MODULES.find(m => m.id === id) || null;
export const PORTAL_PATH = '/tools/foh-portal.html';

/* Hashes (and saved "view" preferences) of earlier layouts → where that content lives now. Old bookmarks,
   shared links and saved preferences therefore always open a real panel, scrolled to the right section. */
export const LEGACY_PORTAL_ROUTES = Object.freeze({
  mastering: { view: 'recording', section: 'rec-mastering' },
  mixing: { view: 'recording', section: 'rec-mastering' },
  editing: { view: 'recording', section: 'rec-capture' },
  forensics: { view: 'reference', section: 'ref-audio' },
  'audio-reference': { view: 'reference', section: 'ref-audio' },
  matrix: { view: 'reference', section: 'ref-masking' },
  masking: { view: 'reference', section: 'ref-masking' },
  calculators: { view: 'reference', section: 'ref-calculators' },
  strategies: { view: 'reference', section: 'ref-strategies' },
  sop: { view: 'gear', section: null },
  soundcheck: { view: 'checklist', section: null },
  rig: { view: 'patch', section: null },
  eq: { view: 'channels', section: null }
});

/* A hash or saved view id → { view, section } (section is null for the top of the module), or null when
   it names nothing. Accepts current module ids, in-page section ids and legacy ids. */
export function resolvePortalRoute(id) {
  const key = String(id || '').replace(/^#/, '').trim().toLowerCase();
  if (!key) return null;
  if (PORTAL_MODULE_IDS.includes(key)) return { view: key, section: null };
  const owner = PORTAL_MODULES.find(m => m.sections.some(s => s.id === key));
  if (owner) return { view: owner.id, section: key };
  return Object.prototype.hasOwnProperty.call(LEGACY_PORTAL_ROUTES, key) ? { ...LEGACY_PORTAL_ROUTES[key] } : null;
}
