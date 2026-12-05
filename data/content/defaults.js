/* =========================================================
   AGCM - KNUST Audio Portal content — seed data for new devices (plans, crew roles, gear log)
   Rig values (console, DSP, faults) come from data/hardware.js; never hard-code port numbers here.
   ========================================================= */
import { RIG, FAULTS as F } from '../hardware.js';
import { SITE } from '../site.js';

const C = { ...SITE, ...RIG };

export const DEFAULT_CREW_ROLES = [
  { role: "FOH Console Engineer", person: "Assigned FOH Console Lead" },
  { role: "Monitor / Stage Engineer", person: "Assign Tech" },
  { role: "Stage / Mic Runner", person: "Assign Runner" },
  { role: "Recording & Mastering Lead", person: "Assign Tech" },
  { role: "Setup & Conveyance Lead", person: "Assign Crew" }
];

export const DEFAULT_EVENTS = [
  {
    id: 'ev_sunday',
    name: 'Sunday Main Service',
    type: 'Sunday Service',
    venue: C.primaryVenue,
    time: 'Call: 06:30 AM • Start: 08:30 AM',
    notes: '', // set from the live fault list below
    crew: [
      { role: 'FOH Console Engineer', person: 'Assigned FOH Console Lead' },
      { role: 'Monitor / Stage Engineer', person: 'Assign Tech' },
      { role: 'Stage / Mic Runner', person: 'Assign Runner' },
      { role: 'Recording & Mastering Lead', person: 'Assign Tech' },
      { role: 'Setup & Conveyance Lead', person: 'Assign Crew' },
      { role: 'Power / Amp Rack', person: 'Assign Power Tech' }
    ],
    cues: [
      { time: '06:30 AM', seg: 'Rig Power-Up & Line Check', lead: 'Technical Crew', audio: `${C.dspShort} 90Hz check, 15s vocal scratch test, Ø on Snare Btm / Tom 1 / Floor Tom / Bass`, media: 'Verify Capture multitrack & truck unload', status: 'Done' },
      { time: '08:30 AM', seg: 'Opening Prayer & Intercession', lead: 'Prayer Lead', audio: 'Unmute Pastor (Ch 16) / Lead Vocal (Ch 17); keep BV DCA muted', media: 'Record clean speech stem; check stage handoffs', status: 'Upcoming' },
      { time: '08:50 AM', seg: 'Praise & Worship', lead: 'Worship Team', audio: 'Unmute Full Band (Ch 1–15) + LV (Ch 17) + BVs (Ch 22–27); balance Main/Aux Keys', media: 'Monitor multitrack peaks; prep post-service mix', status: 'Upcoming' },
      { time: '09:35 AM', seg: 'Word / Sermon', lead: 'Speaker', audio: 'Mute BV DCA & Band; focus Pastor (Ch 16) EQ + Comp', media: 'Mark sermon track split for editing/mastering', status: 'Upcoming' },
      { time: '10:30 AM', seg: 'Altar Call & Ministry', lead: 'Pastor + Main Keys', audio: 'Main Keys (Ch 11) Soft Pad + Pastor (Ch 16) / LV (Ch 17)', media: 'Stop Capture safely; prep cable coiling & conveyance', status: 'Upcoming' }
    ]
  },
  {
    id: 'ev_midweek',
    name: 'Midweek Word & Worship',
    type: 'Midweek Service',
    venue: C.midweekVenue,
    time: 'Call: 05:00 PM • Start: 06:30 PM',
    notes: 'Compact band setup (Kick In, Snare Top, Rack Tom 1, Floor Tom, Bass, Electric Guitar, Main/Aux Keys, Pastor, LV + BVs).',
    crew: [
      { role: 'FOH Console Engineer', person: 'Assigned FOH Console Lead' },
      { role: 'Stage / Mic Runner', person: 'Assign Runner' },
      { role: 'Recording & Mastering Lead', person: 'Assign Tech' },
      { role: 'Setup & Conveyance Lead', person: 'Assign Crew' }
    ],
    cues: [
      { time: '05:00 PM', seg: 'Soundcheck & Color-Tape Check', lead: 'Technical Crew', audio: 'Verify LV (Ch 17) & BVs (Ch 22–25) + Main Keys (Ch 11) gain', media: 'Confirm Capture armed & mic cases accounted for', status: 'Upcoming' },
      { time: '06:30 PM', seg: 'Worship Session', lead: 'Worship Team', audio: 'LV (Ch 17) + BVs (Ch 22–25) + Main Keys (Ch 11) + Bass (Ch 9)', media: 'Record stereo + multitrack stems for mastering', status: 'Upcoming' },
      { time: '07:10 PM', seg: 'Bible Study / Word', lead: 'Minister', audio: 'Pastor Mic (Ch 16) + Main Keys muted', media: 'Split sermon track; pack spare mics after service', status: 'Upcoming' }
    ]
  }
];

// Default plan notes reference the live fault list.
DEFAULT_EVENTS[0].notes = `Verify Physical AudioLink Patch (${F.directPatchText}; ${F.softPatchText}; Ports ${F.deadPortRanges} BROKEN) and 15-sec vocal scratch check.`;

export const DEFAULT_GEAR = [
  { id: 'MIC-LV-17', name: 'Lead Vocal Dynamic Mic (RED Tape)', role: 'Port 17 → Ch 17 • Center Stage Lead', note: 'Primary SM58 / Beta 58A capsule. Keep strictly on Lead Stand.', status: 'Healthy' },
  { id: 'MIC-PAS-16', name: 'Pastor Wireless Mic', role: 'Port 16 → Ch 16 • Pulpit / Wireless', note: 'Keep 100% dry (no FX sends); notch 315 Hz hall ring.', status: 'Healthy' },
  { id: 'MIC-BV-22', name: 'BV 1–2 Soprano Mics (BLUE Tape)', role: 'Ports 22–23 → Ch 22–23 • Soprano BVs', note: 'Clean signal; engage 3:1 Expander (-36dB) to stop stage bleed.', status: 'Healthy' },
  { id: 'MIC-BV-24', name: 'BV 3–4 Alto Mics (GREEN Tape)', role: 'Ports 24–25 → Ch 24–25 • Alto BVs', note: 'Matched cardioid dynamics routed to BV DCA & MIX 4 (Out F).', status: 'Healthy' },
  { id: 'MIC-BV-26', name: 'BV 5–6 Tenor Mics (YELLOW/PURPLE)', role: 'Ports 26–27 → Ch 26–27 • Tenor BVs', note: 'Add +6 dB preamp trim on Tenor and cut -5.5 dB @ 700–786 Hz.', status: 'Healthy' },
  { id: 'SNK-32X8', name: 'AudioLink 32×8 Analog Snake', role: 'Stage → FOH Console (Inputs 1–32, Outputs A–H)', note: `${F.healthyPorts.length} working inputs; Ports ${F.deadPortRanges} BROKEN.`, status: F.deadPorts.length ? 'Needs Attention' : 'Healthy' },
  { id: 'CON-FOH', name: 'Digital FOH Mixing Console (32-Ch)', role: 'FOH Primary Console', note: `Ch ${F.openConsoleChRanges} Open; ${F.softPatchText}; Fader ${F.brokenFaderCh} faulty; ${F.brokenMix} Open.`, status: 'Healthy' },
  { id: 'AMP-IDOL13', name: 'Vatasa IDOL 13 Power Amplifier (2×1300W)', role: 'Amp Rack → VS-215P Tops', note: 'Keep attenuators at -3dB to match VS-215P 1000W AES rating.', status: 'Healthy' }
];
