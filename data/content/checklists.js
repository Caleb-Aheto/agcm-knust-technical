/* =========================================================
   AGCM - KNUST Audio Portal content — soundcheck and recording checklists
   Written as templates: every rig number or name is a {token} (js/rig/tokens.js) resolved against the
   rig, never a literal. TEMPLATES holds the raw text; the named exports are resolved for the built-in
   rig (data/hardware.js → DEFAULT_RIG), which is what the portal reads today. buildContent(rig)
   resolves them for any rig.
   ========================================================= */
import { DEFAULT_RIG } from '../hardware.js';
import { resolveContent } from '../../js/rig/tokens.js';

// Soundcheck phases. "critical" items show the CRITICAL badge and the "Critical Rig Checks" filter.
const CHECKLIST_PHASES_TEMPLATE = [
  {
    phase: 'Power, {rig:pa.dsp.short} & Amplifier Protection',
    items: [
      { id: 'p1_1', text: 'Verify {rig:pa.dsp.full} Sub HPF @ {rig:pa.dsp.subHpfHz} Hz ({rig:pa.dsp.slope}) & Sub/Top Crossover @ {rig:pa.dsp.crossoverHz} Hz ({rig:pa.dsp.slope}) before powering {rig:pa.amp.model}.', critical: true },
      { id: 'p1_2', text: 'Confirm {rig:pa.amp.model} ({rig:pa.amp.channels}×{rig:pa.amp.wattsPerChannel}W) input attenuators are matched at {rig:pa.amp.inputTrimDb} dB (~{rig:pa.tops.aesWatts}W ceiling) to protect {rig:pa.tops.model} tops.', critical: false },
      { id: 'p1_3', text: 'Confirm {rig:stagebox.brand} {rig:stagebox.spec} broken ports ({fault:deadPorts}) are taped over with red X marks on stage.', critical: true }
    ]
  },
  {
    phase: 'Stage Mic Color-Tape & 15-Sec Scratch Check',
    items: [
      { id: 'p2_1', text: 'Verify vocal patch on {rig:stagebox.brand} & Console: Pastor = Port {port:pastor} (Ch {ch:pastor}), Lead Vocal = Port {port:lead-vocal} (Ch {ch:lead-vocal}), BVs 1–6 = Ports {port:bv1..bv6} (Ch {ch:bv1..bv6}).', critical: true },
      { id: 'p2_2', text: 'Run 15-Second Individual Scratch Test: Have Pastor, LV, and each BV scratch their grille one by one while verifying unique Console meters.', critical: true },
      { id: 'p2_3', text: 'Verify Console Digital Patching maps {fault:directPatch}, and {fault:softPatch}.', critical: true }
    ]
  },
  {
    phase: 'Drum Kit Gain, Polarity (Ø) & Key-Filtered Gates',
    items: [
      { id: 'p3_1', text: 'Pad Kick In (Ch {ch:kick-in}) preamp by -6 dB so hardest double-stomp peaks at -6 dBFS (prevents digital clipping).', critical: true },
      { id: 'p3_2', text: 'Engage Polarity Invert (Ø = ON) on Snare Bottom (Ch {ch:snare-bottom}), Rack Tom 1 (Ch {ch:tom1}), Floor Tom (Ch {ch:floor-tom}), and Bass Guitar (Ch {ch:bass}).', critical: true },
      { id: 'p3_3', text: 'Turn ON Gate Key Filters: Kick In (Ch {ch:kick-in}) @ 145 Hz, Rack Tom 1 (Ch {ch:tom1}) @ 170 Hz, Floor Tom (Ch {ch:floor-tom}) @ 95 Hz (blocks 204 Hz Snare bleed).', critical: true }
    ]
  },
  {
    phase: 'Melodic Band Gain Matching & Spectral Pocket Carving',
    items: [
      { id: 'p4_1', text: 'Gain-match Main Keys (Ch {ch:keys-main}) and Aux Keys (Ch {ch:keys-aux}) so brass/bell patches do not jump +10 dB over piano/pad.', critical: true },
      { id: 'p4_2', text: 'Cut Main Keys (Ch {ch:keys-main}) @ 315 Hz (-6 dB) and Aux Keys (Ch {ch:keys-aux}) @ 465 Hz (-5.5 dB) to unmask Backing & Lead Vocal warmth.', critical: true },
      { id: 'p4_3', text: 'Notch Electric Guitar (Ch {ch:guitar}) @ 2,510 Hz (-7.5 dB, Q 3.5) and boost 320 Hz (+4.5 dB) to keep lyric presence clear.', critical: true }
    ]
  },
  {
    phase: 'Lead & Backing Vocal EQ, Expander & DCA Setup',
    items: [
      { id: 'p5_1', text: 'Set Lead Vocal (Ch {ch:lead-vocal}) HPF to 80 Hz, +4.5 dB @ 240 Hz, -4.5 dB @ 786 Hz, and 2:1 soft Expander (never hard-gate LV).', critical: true },
      { id: 'p5_2', text: 'Add +6 dB preamp gain to Tenors (Ch {ch:bv5..bv6}) to match Soprano BVs (Ch {ch:bv1..bv2}), and cut 700 Hz (-5.5 dB) on Tenor throat resonance.', critical: true },
      { id: 'p5_3', text: 'Set 3:1 Expanders (-36 dB) on all BVs (Ch {ch:bv1..bv6}) and assign BVs to DCA Group so open mics do not bleed during prayer/word.', critical: true }
    ]
  },
  {
    phase: 'Output Bus Routing & Monitor Wedges (Outputs {out:all} / {bus:all})',
    items: [
      { id: 'p6_1', text: 'Verify Console Outputs: {bus:subs} = {bus:subs|name} (Out {out:subs}), {bus:open} = {bus:open|name}, {bus:band-mon} = {bus:band-mon|name} (Out {out:band-mon}), {bus:bv-mon} = {bus:bv-mon|name} (Out {out:bv-mon}).', critical: true },
      { id: 'p6_2', text: 'Verify FOH & Delay Matrix: {bus:main-l} = {bus:main-l|name} (Out {out:main-l}), {bus:main-r} = {bus:main-r|name} (Out {out:main-r}), {bus:delay-l} = {bus:delay-l|name} (Out {out:delay-l}), {bus:delay-r} = {bus:delay-r|name} (Out {out:delay-r}).', critical: true },
      { id: 'p6_3', text: 'Ring out vocal wedges ({bus:bv-mon} / Out {out:bv-mon}) at 315 Hz, 786 Hz, and 2.5 kHz before worship team steps on stage.', critical: true }
    ]
  },
  {
    phase: 'FOH Scene Memory & Mid-Service Emergency Drill',
    items: [
      { id: 'p7_1', text: 'Verify Ch {fault:openChannels} are muted/open and {fault:softPatch} routes cleanly.', critical: true },
      { id: 'p7_2', text: 'Brief stage manager: if LV (Ch {ch:lead-vocal}) grabs a BV mic mid-song, signal FOH to run the 5-second Console Digital Input Source Swap.', critical: true },
      { id: 'p7_3', text: 'Save calibrated soundcheck scene to Console Memory Slot "{rig:console.sceneSlot}" before doors open.', critical: false }
    ]
  }
];

const RECORDING_CHECKLIST_TEMPLATE = [
  { id: 'rec_1', phase: '{rig:recording.app} Setup (Pre-Service)', text: 'Launch {rig:recording.app}, select {rig:recording.interface} interface, and set sample rate to {rig:recording.format} (or {rig:recording.altSampleRateKhz} kHz / {rig:recording.bitDepth}-bit) with at least {rig:recording.minFreeDiskGb} GB free SSD space.', critical: true },
  { id: 'rec_2', phase: '{rig:recording.app} Setup (Pre-Service)', text: 'Verify Digital Send tap point is {rig:recording.tapPoint} on all active stems (Ch {ch:kick-in..lead-vocal}, Ch {ch:bv1..bv6}, Ch {ch:playback}) and confirm average input RMS sits at {rig:recording.targetRmsDbfs} dBFS ({rig:recording.maxPeakDbfs} dBFS max peak headroom).', critical: true },
  { id: 'rec_3', phase: '{rig:recording.app} Setup (Pre-Service)', text: 'Check Ch {ch:pastor} (Pastor), Ch {ch:lead-vocal} (Lead Vocal), and Ch {ch:bv1..bv6} (BVs 1–6) waveforms separately during scratch check to guarantee zero duplicate analog input patching.', critical: true },
  { id: 'rec_4', phase: 'Live Service Recording & Markers', text: 'Engage Record Lock in {rig:recording.app} and drop Session Markers (M key) at Opening Prayer, Praise & Worship, Choir Ministration, Sermon Start, and Altar Call.', critical: false },
  { id: 'rec_5', phase: 'Post-Service Stem Export & Backup', text: 'Save .capture session, export individual WAV stems + stereo board mix (YYYY-MM-DD_Service_Venue), and back up raw files before opening DAW.', critical: true },
  { id: 'rec_6', phase: 'Adobe Audition Surgical Cleanup', text: 'Open stems in Adobe Audition, run Adaptive Noise Reduction + DeHummer (50 Hz mains), and apply Diagnostics → Delete Silence / Auto-Gate (-38 dB) on idle BV stems (Ch {ch:bv1..bv6}).', critical: true },
  { id: 'rec_7', phase: 'Adobe Audition Phase & Clip-Gain Prep', text: 'Time-align lagging drum/bass stems (+2.93 ms Rack Tom 1, +4.04 ms Floor Tom, +1.79 ms Bass Guitar) and level uneven sermon/vocal phrases with manual Clip Gain.', critical: false },
  { id: 'rec_8', phase: 'Dunamis Pod Broadcast Export', text: 'Master sermon to -16 LUFS (-1.5 dBTP) and worship mixdown to -14 LUFS (-1.0 dBTP); export 320 kbps MP3 for Spotify (Dunamis Pod) and 96 kbps MP3/M4A for Telegram.', critical: true }
];

export const TEMPLATES = { CHECKLIST_PHASES: CHECKLIST_PHASES_TEMPLATE, RECORDING_CHECKLIST: RECORDING_CHECKLIST_TEMPLATE };

export function buildContent(rig) {
  return {
    // A custom rig can leave a phase with no items (every item named a channel the rig does not have).
    CHECKLIST_PHASES: resolveContent('data/content/checklists.js', CHECKLIST_PHASES_TEMPLATE, rig).filter(p => p.items.length),
    RECORDING_CHECKLIST: resolveContent('data/content/checklists.js', RECORDING_CHECKLIST_TEMPLATE, rig)
  };
}

export const { CHECKLIST_PHASES, RECORDING_CHECKLIST } = buildContent(DEFAULT_RIG);
