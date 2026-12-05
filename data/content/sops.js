/* =========================================================
   AGCM - KNUST Audio Portal content — department SOP documents (downloadable .md)
   Rig values (console, DSP, faults) come from data/hardware.js; never hard-code port numbers here.
   ========================================================= */
import { RIG, FAULTS as F } from '../hardware.js';
import { SITE } from '../site.js';

const C = { ...SITE, ...RIG };

export const DEPT_DOCS = {
  recording_sop: {
    fname: 'AGCM_PreSonus_Capture_and_Adobe_Audition_SOP.md',
    content: `# ${C.departmentName}: Multitrack Recording & Adobe Audition Post-Production SOP\n\n## 1. PreSonus Capture Live Recording Setup\n- Interface: Digital FOH Console (32x32 USB 2.0)\n- Format: 24-Bit / 48 kHz (or 44.1 kHz), Pre-EQ / Pre-Fader Digital Send\n- Active Stems: Ch 1–17 (Drums, Band, Horns, Loops, Pastor, Lead Vocal), Ch 22–27 (BVs 1–6), Ch 32 (Playback via Port 29)\n- Headroom: -18 dBFS average RMS, -6 dBFS max peak\n- Markers: Press M at Prayer, Worship, Choir, Sermon, and Altar Call\n\n## 2. Adobe Audition Sermon & Worship Editing Workflow\n1. Run Diagnostics -> DeClipper (if any stem hit 0.00 dBFS) after pulling clip gain down -6 dB.\n2. Run Adaptive Noise Reduction + DeHummer (50 Hz) on Ch 16 Pastor / spoken-word channels.\n3. Run Diagnostics -> Delete Silence (-38 dB threshold) on Ch 22–27 Backing Vocal stems.\n4. Apply Sermon Rack (-16 LUFS / -1.5 dBTP) or Worship Mixbus Rack (-14 LUFS / -1.0 dBTP).\n5. Export 320 kbps CBR MP3 for Dunamis Pod (Spotify) and 96 kbps MP3 for Telegram.`
  },
  conveyance_sop: {
    fname: 'AGCM_7_Venue_Conveyance_and_Setup_SOP.md',
    content: `# ${C.departmentName}: Equipment Conveyance & Venue Setup SOP\n\n## 1. Approved KNUST Campus Venues\n- ${C.primaryVenue} (48.1m x 28.0m Main Auditorium)\n- ${C.venues.slice(1).join('\n- ')}\n\n## 2. Pre-Transport Conveyance Protocol\n1. Coil all XLR and power looms using the Over-Under method; never wrap cables tightly around elbows.\n2. Secure the FOH Console inside its padded flight case before loading into the conveyance vehicle.\n3. Load heavy ${C.topSpeaker} cabinets and subwoofers on the truck floor first; place mic cases and console on top.\n\n## 3. Power-Up & Power-Down Sequence\n- **Power-Up**: Console -> DSP (${C.dspFull}) -> Power Amplifiers (${C.ampModel} LAST).\n- **Power-Down**: Power Amplifiers FIRST -> DSP -> Console LAST.`
  },
  training_manual: {
    fname: 'AGCM_Audio_Recruit_Training_Manual.md',
    content: `# ${C.departmentName}: Audio Engineering Training Curriculum\n\n## Module 1: Signal Flow & Digital Gain Staging (-18 dBFS)\n- Analog Microphone -> ${C.snakeBrand} 32x8 Snake -> Console Preamp -> A/D Converter (-18 dBFS target) -> Fat Channel (HPF, Gate, Comp, EQ) -> Subgroups/Main L/R -> ${C.dspFull} Crossover -> ${C.ampModel} Amplifiers -> Loudspeakers.\n\n## Module 2: Subtractive EQ & Frequency Unmasking\n- Always cut mud (200-400 Hz) and nasal boxiness (500-800 Hz) before applying additive boosts.\n- Engage High-Pass Filters on every non-sub channel.\n\n## Module 3: Official Master Patch & 5-Sec Swap Recovery\n- Direct patch: ${F.directPatchText}.\n- Ports ${F.deadPortRanges} -> BROKEN (Leave Console Ch ${F.openConsoleChRanges} Open).\n- Soft patch: ${F.softPatchText}.\n- Faulty: Console Fader ${F.brokenFaderCh}; ${F.brokenMix} left unassigned.`
  },
  rig_spec: {
    fname: `AGCM_Console_and_${C.dspShort}_Master_Config.md`,
    content: `# AGCM - KNUST Master Hardware, Patch & DSP Specification\n\n## 1. ${C.dspFull} Crossover & Limiter Guardrails\n- Subwoofers: HPF 38 Hz (LR24) to LPF 90 Hz (LR24) fed via MIX 1 -> AudioLink Out C (Subs).\n- Stacked Line Arrays & ${C.topSpeaker} Tops: HPF 90 Hz (LR24) fed via MIX 5/6 -> AudioLink Out A/B.\n- ${C.ampModel} Amplifier (2x1300W): Attenuate input -3 dB to protect 1000W AES ${C.topSpeaker} drivers.\n\n## 2. Physical AudioLink 32x8 Snake & Console Master Patch\n- Working Input Ports: ${C.formatRanges(F.healthyPorts)} (Ports ${F.deadPortRanges} are BROKEN).\n- AudioLink Outputs: A=Main L (MIX 5), B=Main R (MIX 6), C=Subs (MIX 1), D=Delay L (MIX 7), E=Delay R (MIX 8), F=BV Monitors (MIX 4), G=Front Fills/IEMs, H=Band Monitor (MIX 3).`
  }
};
