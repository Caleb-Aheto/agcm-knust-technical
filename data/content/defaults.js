/* =========================================================
   AGCM - KNUST Crew Portal content — seed data for new devices (plans, crew roles, gear log) and the
   stage mic color-tape standard
   Written as templates: every rig number or name is a {token} (js/rig/tokens.js) resolved against the
   rig, never a literal. TEMPLATES holds the raw text; buildContent(rig) resolves it for any rig, and
   the named exports are built for the built-in rig (data/hardware.js → DEFAULT_RIG), which is what
   the portal reads today. Event, cue and gear ids and crew roleIds are saved-state keys: keep them
   stable even where they mention a channel number. Each plan's rigId is the rig it was built for.
   ========================================================= */
import { DEFAULT_RIG } from '../hardware.js';
import { resolveContent } from '../../js/rig/tokens.js';

const SOURCE = 'data/content/defaults.js';

const DEFAULT_EVENTS_TEMPLATE = [
  {
    id: 'ev_sunday',
    name: 'Sunday Main Service',
    type: 'Sunday Service',
    venue: '{rig:venues.primary}',
    time: 'Call: 06:30 AM • Start: 08:30 AM',
    notes: 'Verify Physical {rig:stagebox.brand} Patch ({fault:directPatch}; {fault:softPatch}; Ports {fault:deadPorts} BROKEN) and 15-sec vocal scratch check.',
    crew: [
      { roleId: 'foh-engineer', role: 'FOH Console Engineer', person: 'Assigned FOH Console Lead' },
      { roleId: 'monitor-engineer', role: 'Monitor / Stage Engineer', person: 'Assign Tech' },
      { roleId: 'mic-runner', role: 'Stage / Mic Runner', person: 'Assign Runner' },
      { roleId: 'recording-lead', role: 'Recording & Mastering Lead', person: 'Assign Tech' },
      { roleId: 'setup-lead', role: 'Setup & Conveyance Lead', person: 'Assign Crew' },
      { roleId: 'power-tech', role: 'Power / Amp Rack', person: 'Assign Power Tech' }
    ],
    cues: [
      { id: 'cue-1', time: '06:30 AM', seg: 'Rig Power-Up & Line Check', lead: 'Technical Crew', audio: '{rig:pa.dsp.short} {rig:pa.dsp.crossoverHz}Hz check, 15s vocal scratch test, Ø on Snare Btm / Tom 1 / Floor Tom / Bass', media: 'Verify Capture multitrack & truck unload', status: 'Done' },
      { id: 'cue-2', time: '08:30 AM', seg: 'Opening Prayer & Intercession', lead: 'Prayer Lead', audio: 'Unmute Pastor (Ch {ch:pastor}) / Lead Vocal (Ch {ch:lead-vocal}); keep {dca:bv} muted', media: 'Record clean speech stem; check stage handoffs', status: 'Upcoming' },
      { id: 'cue-3', time: '08:50 AM', seg: 'Praise & Worship', lead: 'Worship Team', audio: 'Unmute Full Band (Ch {ch:kick-in..loops}) + LV (Ch {ch:lead-vocal}) + BVs (Ch {ch:bv1..bv6}); balance Main/Aux Keys', media: 'Monitor multitrack peaks; prep post-service mix', status: 'Upcoming' },
      { id: 'cue-4', time: '09:35 AM', seg: 'Word / Sermon', lead: 'Speaker', audio: 'Mute {dca:bv} & Band; focus Pastor (Ch {ch:pastor}) EQ + Comp', media: 'Mark sermon track split for editing/mastering', status: 'Upcoming' },
      { id: 'cue-5', time: '10:30 AM', seg: 'Altar Call & Ministry', lead: 'Pastor + Main Keys', audio: 'Main Keys (Ch {ch:keys-main}) Soft Pad + Pastor (Ch {ch:pastor}) / LV (Ch {ch:lead-vocal})', media: 'Stop Capture safely; prep cable coiling & conveyance', status: 'Upcoming' }
    ]
  },
  {
    id: 'ev_midweek',
    name: 'Midweek Word & Worship',
    type: 'Midweek Service',
    venue: '{rig:venues.midweek}',
    time: 'Call: 05:00 PM • Start: 06:30 PM',
    notes: 'Compact band setup (Kick In, Snare Top, Rack Tom 1, Floor Tom, Bass, Electric Guitar, Main/Aux Keys, Pastor, LV + BVs).',
    crew: [
      { roleId: 'foh-engineer', role: 'FOH Console Engineer', person: 'Assigned FOH Console Lead' },
      { roleId: 'mic-runner', role: 'Stage / Mic Runner', person: 'Assign Runner' },
      { roleId: 'recording-lead', role: 'Recording & Mastering Lead', person: 'Assign Tech' },
      { roleId: 'setup-lead', role: 'Setup & Conveyance Lead', person: 'Assign Crew' }
    ],
    cues: [
      { id: 'cue-1', time: '05:00 PM', seg: 'Soundcheck & Color-Tape Check', lead: 'Technical Crew', audio: 'Verify LV (Ch {ch:lead-vocal}) & BVs (Ch {ch:bv1..bv4}) + Main Keys (Ch {ch:keys-main}) gain', media: 'Confirm Capture armed & mic cases accounted for', status: 'Upcoming' },
      { id: 'cue-2', time: '06:30 PM', seg: 'Worship Session', lead: 'Worship Team', audio: 'LV (Ch {ch:lead-vocal}) + BVs (Ch {ch:bv1..bv4}) + Main Keys (Ch {ch:keys-main}) + Bass (Ch {ch:bass})', media: 'Record stereo + multitrack stems for mastering', status: 'Upcoming' },
      { id: 'cue-3', time: '07:10 PM', seg: 'Bible Study / Word', lead: 'Minister', audio: 'Pastor Mic (Ch {ch:pastor}) + Main Keys muted', media: 'Split sermon track; pack spare mics after service', status: 'Upcoming' }
    ]
  }
];

// status: 'auto' is replaced by buildContent() from the rig's fault list.
const DEFAULT_GEAR_TEMPLATE = [
  { id: 'MIC-LV-17', name: 'Lead Vocal Dynamic Mic (RED Tape)', role: 'Port {port:lead-vocal} → Ch {ch:lead-vocal} • Center Stage Lead', note: 'Primary SM58 / Beta 58A capsule. Keep strictly on Lead Stand.', status: 'Healthy' },
  { id: 'MIC-PAS-16', name: 'Pastor Wireless Mic', role: 'Port {port:pastor} → Ch {ch:pastor} • Pulpit / Wireless', note: 'Keep 100% dry (no FX sends); notch 315 Hz hall ring.', status: 'Healthy' },
  { id: 'MIC-BV-22', name: 'BV 1–2 Soprano Mics (BLUE Tape)', role: 'Ports {port:bv1..bv2} → Ch {ch:bv1..bv2} • Soprano BVs', note: 'Clean signal; engage 3:1 Expander (-36dB) to stop stage bleed.', status: 'Healthy' },
  { id: 'MIC-BV-24', name: 'BV 3–4 Alto Mics (GREEN Tape)', role: 'Ports {port:bv3..bv4} → Ch {ch:bv3..bv4} • Alto BVs', note: 'Matched cardioid dynamics routed to {dca:bv} & {bus:bv-mon} (Out {out:bv-mon}).', status: 'Healthy' },
  { id: 'MIC-BV-26', name: 'BV 5–6 Tenor Mics (YELLOW/PURPLE)', role: 'Ports {port:bv5..bv6} → Ch {ch:bv5..bv6} • Tenor BVs', note: 'Add +6 dB preamp trim on Tenor and cut -5.5 dB @ 700–786 Hz.', status: 'Healthy' },
  { id: 'SNK-32X8', name: '{rig:stagebox.brand} {rig:stagebox.spec} Analog Snake', role: 'Stage → FOH Console (Inputs 1–{rig:stagebox.inputCount}, Outputs {out:all})', note: '{fault:healthyCount} working inputs; Ports {fault:deadPorts} BROKEN.', status: 'auto' },
  { id: 'CON-FOH', name: '{rig:console.full} ({rig:console.channelCount}-Ch)', role: 'FOH Primary Console', note: 'Ch {fault:openChannels} Open; {fault:softPatch}; Fader {fault:brokenFader} faulty; {fault:faultyBus} Open.', status: 'Healthy' },
  { id: 'AMP-IDOL13', name: '{rig:pa.amp.model} Power Amplifier ({rig:pa.amp.channels}×{rig:pa.amp.wattsPerChannel}W)', role: 'Amp Rack → {rig:pa.tops.model} Tops', note: 'Keep attenuators at {rig:pa.amp.inputTrimDb}dB to match {rig:pa.tops.model} {rig:pa.tops.aesWatts}W AES rating.', status: 'Healthy' }
];

// Stage mic color-tape standard (the SOP module's cards). tone picks the card accent: danger, blue, ok, warn, purple.
const MIC_COLOR_CODES_TEMPLATE = [
  { id: 'lv', tape: 'RED TAPE', tone: 'danger', where: 'Port {port:lead-vocal} • Ch {ch:lead-vocal}', title: 'Lead Vocal (LV)', body: 'Primary capsule (SM58 / Beta 58A). Center stage stand on Port {port:lead-vocal} → Console Ch {ch:lead-vocal}.' },
  { id: 'pastor', tape: 'PASTOR MIC', tone: 'blue', where: 'Port {port:pastor} • Ch {ch:pastor}', title: 'Pastor Wireless / Pulpit', body: 'Dedicated speech channel on Port {port:pastor} → Console Ch {ch:pastor}. Keep 100% dry with HPF at 125 Hz.' },
  { id: 'bv-soprano', tape: 'BLUE TAPE', tone: 'blue', where: 'Ports {port:bv1..bv2} • Ch {ch:bv1..bv2}', title: 'BV 1 & BV 2 (Soprano)', body: 'Matched cardioid dynamics on Ports {port:bv1..bv2} → Ch {ch:bv1..bv2}. HPF at 135 Hz + Expander at -36 dB.' },
  { id: 'bv-alto', tape: 'GREEN TAPE', tone: 'ok', where: 'Ports {port:bv3..bv4} • Ch {ch:bv3..bv4}', title: 'BV 3 & BV 4 (Alto)', body: 'Matched cardioid dynamics on Ports {port:bv3..bv4} → Ch {ch:bv3..bv4}. Assigned to {dca:bv} & {bus:bv-mon} (Out {out:bv-mon}).' },
  { id: 'bv5', tape: 'YELLOW TAPE', tone: 'warn', where: 'Port {port:bv5} • Ch {ch:bv5}', title: 'BV 5 (Tenor)', body: 'Port {port:bv5} → Console Ch {ch:bv5}. Add +6 dB preamp boost to balance Tenor output + -5.5 dB cut at 700 Hz.' },
  { id: 'bv6', tape: 'PURPLE TAPE', tone: 'purple', where: 'Port {port:bv6} • Ch {ch:bv6}', title: 'BV 6 (Tenor)', body: 'Port {port:bv6} → Console Ch {ch:bv6}. Keep strictly on Tenor stand; if LV swaps mics, run Console Soft-Swap below.' }
];

export const TEMPLATES = { DEFAULT_EVENTS: DEFAULT_EVENTS_TEMPLATE, DEFAULT_GEAR: DEFAULT_GEAR_TEMPLATE, MIC_COLOR_CODES: MIC_COLOR_CODES_TEMPLATE };

// Card accent for a channel's tape colour (channels[].tape, js/rig/schema.js TAPE_COLORS).
const TAPE_TONE = { red: 'danger', blue: 'blue', green: 'ok', yellow: 'warn', orange: 'warn', purple: 'purple', white: 'blue', black: 'blue' };
// Channel ids each standard card is about ("{port:bv1..bv2}" → bv1, bv2 and the run between).
function cardChannelIds(card, rig) {
  const ids = new Set();
  const order = rig.channels.map(c => c.id);
  for (const [, ref] of `${card.where} ${card.body}`.matchAll(/\{(?:ch|port):([^{}|\s]+)(?:\|[^{}\s]+)?\}/g)) {
    if (ref.includes('..')) {
      const [a, b] = ref.split('..').map(id => order.indexOf(id));
      if (a !== -1 && b >= a) order.slice(a, b + 1).forEach(id => ids.add(id));
    } else ref.split(',').forEach(id => ids.add(id));
  }
  return ids;
}

/* Colour-tape cards: the department standard (cards for channels this rig lacks are omitted), plus one
   card per channel with a tape colour set in the rig that no standard card already covers. */
function micColorCodes(rig) {
  const covered = new Set();
  const standard = resolveContent(SOURCE, MIC_COLOR_CODES_TEMPLATE, rig);
  MIC_COLOR_CODES_TEMPLATE.forEach(card => { if (standard.some(s => s.id === card.id)) cardChannelIds(card, rig).forEach(id => covered.add(id)); });
  const extra = rig.channels.filter(c => c.tape && !covered.has(c.id)).map(c => ({
    id: `tape-${c.id}`,
    tape: `${c.tape.toUpperCase()} TAPE`,
    tone: TAPE_TONE[c.tape] || 'blue',
    where: c.port != null ? `Port ${c.port} • Ch ${c.ch}` : `Ch ${c.ch}`,
    title: c.name,
    body: `${c.mic}${c.port != null ? ` on Port ${c.port}` : ''} → Console Ch ${c.ch}.${c.phantom ? ' +48V phantom ON.' : ''}`
  }));
  return [...standard, ...extra];
}

export function buildContent(rig) {
  const gear = resolveContent(SOURCE, DEFAULT_GEAR_TEMPLATE, rig);
  const snakeStatus = rig.faults.deadPorts.length ? 'Needs Attention' : 'Healthy';
  gear.forEach(g => { if (g.status === 'auto') g.status = snakeStatus; });
  return {
    DEFAULT_CREW_ROLES: rig.crewRoles.map(r => ({ roleId: r.id, role: r.role, person: r.person })),
    DEFAULT_EVENTS: resolveContent(SOURCE, DEFAULT_EVENTS_TEMPLATE, rig).map(e => ({ ...e, rigId: rig.id })),
    DEFAULT_GEAR: gear,
    MIC_COLOR_CODES: micColorCodes(rig)
  };
}

export const { DEFAULT_CREW_ROLES, DEFAULT_EVENTS, DEFAULT_GEAR, MIC_COLOR_CODES } = buildContent(DEFAULT_RIG);
