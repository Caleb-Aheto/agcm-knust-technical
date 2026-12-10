/* =========================================================
   AGCM - KNUST Audio Portal content — department SOP documents (downloadable .md)
   Written as templates: every rig number or name is a {token} (js/rig/tokens.js) resolved against the
   rig, never a literal. TEMPLATES holds the raw text; buildContent(rig) resolves it for any rig and
   DEPT_DOCS is built for the built-in rig (data/hardware.js → DEFAULT_RIG), which is what the portal
   reads today. Site identity (the department name) is not rig data and still comes from data/site.js.
   ========================================================= */
import { DEFAULT_RIG } from '../hardware.js';
import { SITE } from '../site.js';
import { resolveContent } from '../../js/rig/tokens.js';

const DEPT_DOCS_TEMPLATE = {
  recording_sop: {
    fname: 'AGCM_PreSonus_Capture_and_Adobe_Audition_SOP.md',
    content: `# ${SITE.departmentName}: Multitrack Recording & Adobe Audition Post-Production SOP\n\n## 1. {rig:recording.app} Live Recording Setup\n- Interface: Digital FOH Console (32x32 USB 2.0)\n- Format: {rig:recording.bitDepth}-Bit / {rig:recording.sampleRateKhz} kHz (or {rig:recording.altSampleRateKhz} kHz), {rig:recording.tapPoint} Digital Send\n- Active Stems: Ch {ch:kick-in..lead-vocal} (Drums, Band, Horns, Loops, Pastor, Lead Vocal), Ch {ch:bv1..bv6} (BVs 1–6), Ch {ch:playback} (Playback via Port {port:playback})\n- Headroom: {rig:recording.targetRmsDbfs} dBFS average RMS, {rig:recording.maxPeakDbfs} dBFS max peak\n- Markers: Press M at Prayer, Worship, Choir, Sermon, and Altar Call\n\n## 2. Adobe Audition Sermon & Worship Editing Workflow\n1. Run Diagnostics -> DeClipper (if any stem hit 0.00 dBFS) after pulling clip gain down -6 dB.\n2. Run Adaptive Noise Reduction + DeHummer (50 Hz) on Ch {ch:pastor} Pastor / spoken-word channels.\n3. Run Diagnostics -> Delete Silence (-38 dB threshold) on Ch {ch:bv1..bv6} Backing Vocal stems.\n4. Apply Sermon Rack (-16 LUFS / -1.5 dBTP) or Worship Mixbus Rack (-14 LUFS / -1.0 dBTP).\n5. Export 320 kbps CBR MP3 for Dunamis Pod (Spotify) and 96 kbps MP3 for Telegram.`
  },
  conveyance_sop: {
    fname: 'AGCM_7_Venue_Conveyance_and_Setup_SOP.md',
    content: `# ${SITE.departmentName}: Equipment Conveyance & Venue Setup SOP\n\n## 1. Approved KNUST Campus Venues\n- {rig:venues.primary} (48.1m x 28.0m Main Auditorium)\n- {rig:venues.others|bullets}\n\n## 2. Pre-Transport Conveyance Protocol\n1. Coil all XLR and power looms using the Over-Under method; never wrap cables tightly around elbows.\n2. Secure the FOH Console inside its padded flight case before loading into the conveyance vehicle.\n3. Load heavy {rig:pa.tops.model} cabinets and subwoofers on the truck floor first; place mic cases and console on top.\n\n## 3. Power-Up & Power-Down Sequence\n- **Power-Up**: Console -> DSP ({rig:pa.dsp.full}) -> Power Amplifiers ({rig:pa.amp.model} LAST).\n- **Power-Down**: Power Amplifiers FIRST -> DSP -> Console LAST.`
  },
  training_manual: {
    fname: 'AGCM_Audio_Recruit_Training_Manual.md',
    content: `# ${SITE.departmentName}: Audio Engineering Training Curriculum\n\n## Module 1: Signal Flow & Digital Gain Staging (-18 dBFS)\n- Analog Microphone -> {rig:stagebox.brand} 32x8 Snake -> Console Preamp -> A/D Converter (-18 dBFS target) -> Fat Channel (HPF, Gate, Comp, EQ) -> Subgroups/Main L/R -> {rig:pa.dsp.full} Crossover -> {rig:pa.amp.model} Amplifiers -> Loudspeakers.\n\n## Module 2: Subtractive EQ & Frequency Unmasking\n- Always cut mud (200-400 Hz) and nasal boxiness (500-800 Hz) before applying additive boosts.\n- Engage High-Pass Filters on every non-sub channel.\n\n## Module 3: Official Master Patch & 5-Sec Swap Recovery\n- Direct patch: {fault:directPatch}.\n- Ports {fault:deadPorts} -> BROKEN (Leave Console Ch {fault:openChannels} Open).\n- Soft patch: {fault:softPatch}.\n- Faulty: Console Fader {fault:brokenFader}; {fault:faultyBus} left unassigned.`
  },
  rig_spec: {
    fname: 'AGCM_Console_and_{rig:pa.dsp.short}_Master_Config.md',
    content: '# AGCM - KNUST Master Hardware, Patch & DSP Specification\n\n## 1. {rig:pa.dsp.full} Crossover & Limiter Guardrails\n- Subwoofers: HPF {rig:pa.dsp.subHpfHz} Hz ({rig:pa.dsp.slope}) to LPF {rig:pa.dsp.crossoverHz} Hz ({rig:pa.dsp.slope}) fed via {bus:subs} -> {rig:stagebox.brand} Out {out:subs} (Subs).\n- Stacked Line Arrays & {rig:pa.tops.model} Tops: HPF {rig:pa.dsp.crossoverHz} Hz ({rig:pa.dsp.slope}) fed via {bus:main-l}/{bus:main-r|num} -> {rig:stagebox.brand} Out {out:main-l}/{out:main-r}.\n- {rig:pa.amp.model} Amplifier ({rig:pa.amp.channels}x{rig:pa.amp.wattsPerChannel}W): Attenuate input {rig:pa.amp.inputTrimDb} dB to protect {rig:pa.tops.aesWatts}W AES {rig:pa.tops.model} drivers.\n\n## 2. Physical {rig:stagebox.brand} 32x8 Snake & Console Master Patch\n- Working Input Ports: {fault:healthyPorts} (Ports {fault:deadPorts} are BROKEN).\n- {rig:stagebox.brand} Outputs: {out:main-l}=Main L ({bus:main-l}), {out:main-r}=Main R ({bus:main-r}), {out:subs}=Subs ({bus:subs}), {out:delay-l}=Delay L ({bus:delay-l}), {out:delay-r}=Delay R ({bus:delay-r}), {out:bv-mon}=BV Monitors ({bus:bv-mon}), {out:fills}=Front Fills/IEMs, {out:band-mon}=Band Monitor ({bus:band-mon}).'
  }
};

export const TEMPLATES = { DEPT_DOCS: DEPT_DOCS_TEMPLATE };

export function buildContent(rig) {
  return { DEPT_DOCS: resolveContent('data/content/sops.js', DEPT_DOCS_TEMPLATE, rig) };
}

export const { DEPT_DOCS } = buildContent(DEFAULT_RIG);
