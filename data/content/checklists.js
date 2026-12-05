/* =========================================================
   AGCM - KNUST Audio Portal content — soundcheck and recording checklists
   Rig values (console, DSP, faults) come from data/hardware.js; never hard-code port numbers here.
   ========================================================= */
import { RIG, FAULTS as F } from '../hardware.js';
import { SITE } from '../site.js';

const C = { ...SITE, ...RIG };

// Soundcheck phases. "critical" items show the CRITICAL badge and the "Critical Rig Checks" filter.
export const CHECKLIST_PHASES = [
  {
    phase: `Power, ${C.dspShort} & Amplifier Protection`,
    items: [
      { id: 'p1_1', text: `Verify ${C.dspFull} Sub HPF @ 38 Hz (LR24) & Sub/Top Crossover @ 90 Hz (LR24) before powering ${C.ampModel}.`, critical: true },
      { id: 'p1_2', text: `Confirm ${C.ampModel} (2×1300W) input attenuators are matched at -3 dB (~1000W ceiling) to protect ${C.topSpeaker} tops.`, critical: false },
      { id: 'p1_3', text: `Confirm ${C.snakeBrand} 32×8 broken ports (${F.deadPortRanges}) are taped over with red X marks on stage.`, critical: true }
    ]
  },
  {
    phase: 'Stage Mic Color-Tape & 15-Sec Scratch Check',
    items: [
      { id: 'p2_1', text: 'Verify vocal patch on AudioLink & Console: Pastor = Port 16 (Ch 16), Lead Vocal = Port 17 (Ch 17), BVs 1–6 = Ports 22–27 (Ch 22–27).', critical: true },
      { id: 'p2_2', text: 'Run 15-Second Individual Scratch Test: Have Pastor, LV, and each BV scratch their grille one by one while verifying unique Console meters.', critical: true },
      { id: 'p2_3', text: `Verify Console Digital Patching maps ${F.directPatchText}, and ${F.softPatchText}.`, critical: true }
    ]
  },
  {
    phase: 'Drum Kit Gain, Polarity (Ø) & Key-Filtered Gates',
    items: [
      { id: 'p3_1', text: 'Pad Kick In (Ch 1) preamp by -6 dB so hardest double-stomp peaks at -6 dBFS (prevents digital clipping).', critical: true },
      { id: 'p3_2', text: 'Engage Polarity Invert (Ø = ON) on Snare Bottom (Ch 4), Rack Tom 1 (Ch 5), Floor Tom (Ch 8), and Bass Guitar (Ch 9).', critical: true },
      { id: 'p3_3', text: 'Turn ON Gate Key Filters: Kick In (Ch 1) @ 145 Hz, Rack Tom 1 (Ch 5) @ 170 Hz, Floor Tom (Ch 8) @ 95 Hz (blocks 204 Hz Snare bleed).', critical: true }
    ]
  },
  {
    phase: 'Melodic Band Gain Matching & Spectral Pocket Carving',
    items: [
      { id: 'p4_1', text: 'Gain-match Main Keys (Ch 11) and Aux Keys (Ch 12) so brass/bell patches do not jump +10 dB over piano/pad.', critical: true },
      { id: 'p4_2', text: 'Cut Main Keys (Ch 11) @ 315 Hz (-6 dB) and Aux Keys (Ch 12) @ 465 Hz (-5.5 dB) to unmask Backing & Lead Vocal warmth.', critical: true },
      { id: 'p4_3', text: 'Notch Electric Guitar (Ch 10) @ 2,510 Hz (-7.5 dB, Q 3.5) and boost 320 Hz (+4.5 dB) to keep lyric presence clear.', critical: true }
    ]
  },
  {
    phase: 'Lead & Backing Vocal EQ, Expander & DCA Setup',
    items: [
      { id: 'p5_1', text: 'Set Lead Vocal (Ch 17) HPF to 80 Hz, +4.5 dB @ 240 Hz, -4.5 dB @ 786 Hz, and 2:1 soft Expander (never hard-gate LV).', critical: true },
      { id: 'p5_2', text: 'Add +6 dB preamp gain to Tenors (Ch 26–27) to match Soprano BVs (Ch 22–23), and cut 700 Hz (-5.5 dB) on Tenor throat resonance.', critical: true },
      { id: 'p5_3', text: 'Set 3:1 Expanders (-36 dB) on all BVs (Ch 22–27) and assign BVs to DCA Group so open mics do not bleed during prayer/word.', critical: true }
    ]
  },
  {
    phase: 'Output Bus Routing & Monitor Wedges (Outputs A–H / MIX 1–8)',
    items: [
      { id: 'p6_1', text: 'Verify Console Outputs: MIX 1 = SUBS (Out C), MIX 2 = Open, MIX 3 = BAND MONITOR (Out H), MIX 4 = BV MONITOR (Out F).', critical: true },
      { id: 'p6_2', text: 'Verify FOH & Delay Matrix: MIX 5 = MAIN L (Out A), MIX 6 = MAIN R (Out B), MIX 7 = DELAY L (Out D), MIX 8 = DELAY R (Out E).', critical: true },
      { id: 'p6_3', text: 'Ring out vocal wedges (MIX 4 / Out F) at 315 Hz, 786 Hz, and 2.5 kHz before worship team steps on stage.', critical: true }
    ]
  },
  {
    phase: 'FOH Scene Memory & Mid-Service Emergency Drill',
    items: [
      { id: 'p7_1', text: `Verify Ch ${F.openConsoleChRanges} are muted/open and ${F.softPatchText} routes cleanly.`, critical: true },
      { id: 'p7_2', text: 'Brief stage manager: if LV (Ch 17) grabs a BV mic mid-song, signal FOH to run the 5-second Console Digital Input Source Swap.', critical: true },
      { id: 'p7_3', text: `Save calibrated soundcheck scene to Console Memory Slot "${C.sceneSlot}" before doors open.`, critical: false }
    ]
  }
];

export const RECORDING_CHECKLIST = [
  { id: 'rec_1', phase: 'PreSonus Capture Setup (Pre-Service)', text: `Launch ${C.captureApp}, select Console USB 32×32 interface, and set sample rate to 48 kHz / 24-bit (or 44.1 kHz / 24-bit) with at least 25 GB free SSD space.`, critical: true },
  { id: 'rec_2', phase: 'PreSonus Capture Setup (Pre-Service)', text: 'Verify Digital Send tap point is Pre-EQ / Pre-Fader on all active stems (Ch 1–17, Ch 22–27, Ch 32) and confirm average input RMS sits at -18 dBFS (-6 dBFS max peak headroom).', critical: true },
  { id: 'rec_3', phase: 'PreSonus Capture Setup (Pre-Service)', text: 'Check Ch 16 (Pastor), Ch 17 (Lead Vocal), and Ch 22–27 (BVs 1–6) waveforms separately during scratch check to guarantee zero duplicate analog input patching.', critical: true },
  { id: 'rec_4', phase: 'Live Service Recording & Markers', text: `Engage Record Lock in ${C.captureApp} and drop Session Markers (M key) at Opening Prayer, Praise & Worship, Choir Ministration, Sermon Start, and Altar Call.`, critical: false },
  { id: 'rec_5', phase: 'Post-Service Stem Export & Backup', text: 'Save .capture session, export individual WAV stems + stereo board mix (YYYY-MM-DD_Service_Venue), and back up raw files before opening DAW.', critical: true },
  { id: 'rec_6', phase: 'Adobe Audition Surgical Cleanup', text: 'Open stems in Adobe Audition, run Adaptive Noise Reduction + DeHummer (50 Hz mains), and apply Diagnostics → Delete Silence / Auto-Gate (-38 dB) on idle BV stems (Ch 22–27).', critical: true },
  { id: 'rec_7', phase: 'Adobe Audition Phase & Clip-Gain Prep', text: 'Time-align lagging drum/bass stems (+2.93 ms Rack Tom 1, +4.04 ms Floor Tom, +1.79 ms Bass Guitar) and level uneven sermon/vocal phrases with manual Clip Gain.', critical: false },
  { id: 'rec_8', phase: 'Dunamis Pod Broadcast Export', text: 'Master sermon to -16 LUFS (-1.5 dBTP) and worship mixdown to -14 LUFS (-1.0 dBTP); export 320 kbps MP3 for Spotify (Dunamis Pod) and 96 kbps MP3/M4A for Telegram.', critical: true }
];
