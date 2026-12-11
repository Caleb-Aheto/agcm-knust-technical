/* =========================================================
   AGCM - KNUST Audio Portal content — EQ guides: channel strip presets, before/after benchmarks, frequency masking
   Written as templates: every rig number or name is a {token} (js/rig/tokens.js) resolved against the
   rig, never a literal. TEMPLATES holds the raw text; buildContent(rig) resolves it for any rig and
   the named exports are built for the built-in rig (data/hardware.js → DEFAULT_RIG), which is what
   the portal reads today.
   Each CHANNELS entry is keyed by the rig channel's key. Its EQ curve (hpf, problemFreq, problemGain,
   eq bands) is the rig's eqPresets[key], merged in by buildContent(); chNum / defaultSnakePort are
   tokens too, so they always match the rig's patch.
   ========================================================= */
import { DEFAULT_RIG } from '../hardware.js';
import { resolveContent } from '../../js/rig/tokens.js';

const SOURCE = 'data/content/eq-guides.js';

// Channel Strip & Parametric EQ Presets (aligned with the rig's Master Patch)
const CHANNELS_TEMPLATE = {
  lv: {
    id: 'lv',
    name: 'Lead Vocal (LV) — Ch {ch:lead-vocal}',
    shortName: 'Lead Vocal (Ch {ch:lead-vocal})',
    snakeCh: 'Port {port:lead-vocal} → Console Ch {ch:lead-vocal} (1:1 Direct)',
    peak: '-6.32 dBFS', peakNum: -6.32, rms: '-19.20 dBFS', rmsNum: -19.20,
    gatePct: '13.2%', domFreq: '786.0 Hz', phase: '0° Reference',
    severity: 'CRITICAL', isVocal: true,
    bands7: 'Sub 0.0% | Low 0.0% | Low-Mid 0.2% | Box 26.8% | Mid 57.1% | Upper 15.0% | Air 0.9%',
    forensicSummary: 'Reference benchmark when singing on an unmatched/thin capsule: 57.1% energy piled in 800Hz–2kHz (786Hz honk) with only 0.2% warmth below 350Hz. Always reserve the RED-taped SM58/Beta 58A for Ch {ch:lead-vocal} Lead Vocal.',
    preamp: 'Trim: +0 dB (Peak -6.32 dBFS) • Polarity: Normal (0°) • Port {port:lead-vocal} → Console Ch {ch:lead-vocal}',
    gate: 'Expander 2:1 (NEVER hard gate LV) • Threshold: -46 dB • Attack: 5 ms • Release: 350 ms',
    comp: 'Stage 1 Standard: -22 dB Thresh, 3.2:1 Ratio, 15 ms Atk, 120 ms Rel • Peak Limiter catch for belt surges',
    stageTip: 'Patch Lead Vocal into Port {port:lead-vocal} → Console Ch {ch:lead-vocal}. If a singer ever grabs a BV mic live, open Console Digital Patching and soft-swap Ch {ch:lead-vocal} to that Port in 5 seconds.'
  },
  kick: {
    id: 'kick', name: 'Kick In — Ch {ch:kick-in|pad}', shortName: 'Kick In (Ch {ch:kick-in|pad})',
    snakeCh: 'Port {port:kick-in} → Console Ch {ch:kick-in} → {bus:subs} Subs + Main L/R',
    peak: '0.00 dBFS (Clip)', peakNum: 0.00, rms: '-23.31 dBFS', rmsNum: -23.31,
    gatePct: '60.4%', domFreq: '96.9 Hz', phase: '0° Reference', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 43.5% | Low 45.2% | Low-Mid 5.6% | Box 0.7% | Mid 0.5% | Upper 1.7% | Air 0.8%',
    forensicSummary: 'Reference Kick showed 0.00 dBFS preamp clipping, 96.9 Hz upper-bass knock (45.2%), and Bass guitar bleed false-triggering the gate.',
    preamp: 'Pad Preamp Gain by -6 dB (target -6 dBFS peak headroom) • Polarity: 0° (Master Drum Reference)',
    gate: 'Gate Threshold: -26 dB • Key Filter: ON @ 145 Hz (Q 2.5) so 102 Hz Bass bleed stops chattering the gate • Hold: 40 ms, Rel: 160 ms',
    comp: 'Threshold: -18 dB • Ratio: 4.5:1 • Attack: 28 ms • Release: 80 ms • Makeup: +3.0 dB',
    stageTip: 'Place pillow/towel touching front & batter heads; position Kick In mic 5–8 cm inside port angled 30° toward plastic beater on Port {port:kick-in}.'
  },
  ch02: {
    id: 'ch02', chNum: '{ch:kick-out}', defaultSnakePort: '{port:kick-out}', category: 'DRUMS',
    name: 'Kick Out — Ch {ch:kick-out|pad}', shortName: 'Kick Out (Ch {ch:kick-out|pad})',
    snakeCh: 'Port {port:kick-out} → Console Ch {ch:kick-out} → {bus:subs} Subs + Main L/R',
    peak: '-8.20 dBFS', peakNum: -8.20, rms: '-24.10 dBFS', rmsNum: -24.10,
    gatePct: '65.0%', domFreq: '54.0 Hz', phase: '0° Aligned with Kick In', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 68.0% | Low 25.0% | Low-Mid 4.0% | Box 1.0% | Mid 1.0% | Upper 0.5% | Air 0.5%',
    forensicSummary: 'Outer kick resonant head mic on Port {port:kick-out} → Ch {ch:kick-out} adds deep 50–60 Hz sub weight while Ch {ch:kick-in} Kick In provides beater attack.',
    preamp: 'Trim: -4 dB • Port {port:kick-out} → Console Ch {ch:kick-out} (1:1 Direct) • Polarity: 0°',
    gate: 'Gate Threshold: -28 dB • Key Filter: 60 Hz • Release: 140 ms',
    comp: 'FET Compressor • Ratio: 4:1 • Attack: 20 ms • Release: 70 ms',
    stageTip: 'Position outer dynamic/sub-kick mic at the resonant head port rim and patch directly into Port {port:kick-out}.'
  },
  ch11: {
    id: 'ch11', chNum: '{ch:snare-top}', defaultSnakePort: '{port:snare-top}', category: 'DRUMS',
    name: 'Snare Top — Ch {ch:snare-top|pad}', shortName: 'Snare Top (Ch {ch:snare-top|pad})',
    snakeCh: 'Port {port:snare-top} → Console Ch {ch:snare-top} → Drums Bus + Plate Reverb',
    peak: '-4.20 dBFS', peakNum: -4.20, rms: '-21.50 dBFS', rmsNum: -21.50,
    gatePct: '52.0%', domFreq: '185.0 Hz', phase: '0° Reference', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.2% | Low 18.0% | Low-Mid 34.0% | Box 16.0% | Mid 12.0% | Upper 14.0% | Air 5.8%',
    forensicSummary: 'Snare Top Blueprint on Port {port:snare-top} → Ch {ch:snare-top}: HPF at 100 Hz, Standard Compressor (20ms attack), and Plate Reverb.',
    preamp: 'Trim: 0 dB (Target -6 dBFS peak on rimshots) • Polarity: Normal (0°)',
    gate: 'Expander 2:1 • Threshold: -34 dB • Key Filter: 190 Hz • Range: -8 dB (preserves ghost notes)',
    comp: 'Standard Compressor • Ratio: 3.5:1 • Attack: 20 ms (lets transient crack through) • Release: 80 ms',
    stageTip: 'Patch Snare Top into Port {port:snare-top} → Ch {ch:snare-top}. Angle SM57 toward center dot with null aimed at Hi-Hat.'
  },
  ch28: {
    id: 'ch28', chNum: '{ch:snare-bottom}', defaultSnakePort: '{port:snare-bottom}', category: 'DRUMS',
    name: 'Snare Bottom — Ch {ch:snare-bottom|pad}', shortName: 'Snare Btm (Ch {ch:snare-bottom|pad})',
    snakeCh: 'Port {port:snare-bottom} → Console Ch {ch:snare-bottom} (Ø INVERTED)',
    peak: '-8.10 dBFS', peakNum: -8.10, rms: '-26.40 dBFS', rmsNum: -26.40,
    gatePct: '60.0%', domFreq: '3,800 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 0.0% | Low 4.0% | Low-Mid 14.0% | Box 18.0% | Mid 22.0% | Upper 30.0% | Air 12.0%',
    forensicSummary: 'Snare Bottom on Port {port:snare-bottom} → Ch {ch:snare-bottom} faces opposite Snare Top (Ch {ch:snare-top})—MUST have Polarity Invert (Ø = ON) engaged.',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch {ch:snare-bottom} • Trim: -4 dB',
    gate: 'Fast Gate • Threshold: -28 dB • Key Filter: 200 Hz • Release: 100 ms',
    comp: 'FET Compressor • Ratio: 4:1 • Attack: 10 ms • Release: 70 ms',
    stageTip: 'Always flip Polarity (Ø) on Ch {ch:snare-bottom} Snare Bottom so it sums with Ch {ch:snare-top} Snare Top instead of canceling 185 Hz body.'
  },
  tom1: {
    id: 'tom1', name: 'Rack Tom 1 — Ch {ch:tom1|pad}', shortName: 'Rack Tom 1 (Ch {ch:tom1|pad})',
    snakeCh: 'Port {port:tom1} → Console Ch {ch:tom1} (1:1 Direct)',
    peak: '-4.64 dBFS', peakNum: -4.64, rms: '-33.73 dBFS', rmsNum: -33.73,
    gatePct: '27.0%', domFreq: '172.3 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 0.1% | Low 9.6% | Low-Mid 40.6% | Box 17.5% | Mid 3.8% | Upper 11.1% | Air 17.2%',
    forensicSummary: 'Gate stayed open 73.0% of the time leaking cymbal/snare bleed, and polarity was inverted (-1) vs. Kick (+2.93 ms).',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch {ch:tom1} • Preamp Trim: 0 dB',
    gate: 'Gate Threshold: -24 dB • Key Filter: 170 Hz (Q 3.0) • Range: -40 dB',
    comp: 'Threshold: -18 dB • Ratio: 4:1 • Attack: 20 ms • Release: 110 ms',
    stageTip: 'Patch Rack Tom 1 into Port {port:tom1} → Ch {ch:tom1}. Angle mic 45° downward toward tom center, pointing null at crash cymbals.'
  },
  tom2: {
    id: 'tom2', name: 'Rack Tom 2 — Ch {ch:tom2|pad}', shortName: 'Rack Tom 2 (Ch {ch:tom2|pad})',
    snakeCh: 'Port {port:tom2} → Console Ch {ch:tom2} (1:1 Direct)',
    peak: '-11.06 dBFS', peakNum: -11.06, rms: '-34.49 dBFS', rmsNum: -34.49,
    gatePct: '80.6%', domFreq: '140.0 Hz', phase: '+0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.4% | Low 30.1% | Low-Mid 31.7% | Box 9.5% | Mid 5.8% | Upper 8.2% | Air 14.1%',
    forensicSummary: 'Cleanest tom gate (closed 80.6%), positive polarity (+1), and solid 140.0 Hz fundamental; needs +4 dB trim to match Rack Tom 1.',
    preamp: 'Add +4 dB Digital Trim to match Rack Tom 1 level • Polarity: Normal (0°)',
    gate: 'Gate Threshold: -28 dB • Key Filter: 140 Hz (Q 2.8) • Hold: 35 ms • Release: 180 ms',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 22 ms • Release: 120 ms',
    stageTip: 'Patch Rack Tom 2 into Port {port:tom2} → Ch {ch:tom2} and keep clip height consistent with Rack Tom 1.'
  },
  ch05: {
    id: 'ch05', chNum: '{ch:tom3}', defaultSnakePort: '{port:tom3}', category: 'DRUMS',
    name: 'Rack Tom 3 — Ch {ch:tom3|pad}', shortName: 'Rack Tom 3 (Ch {ch:tom3|pad})',
    snakeCh: 'Port {port:tom3} → Console Ch {ch:tom3} (1:1 Direct)',
    peak: '-9.40 dBFS', peakNum: -9.40, rms: '-33.90 dBFS', rmsNum: -33.90,
    gatePct: '78.0%', domFreq: '118.0 Hz', phase: '+0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 1.2% | Low 38.0% | Low-Mid 32.0% | Box 10.0% | Mid 5.0% | Upper 8.0% | Air 5.8%',
    forensicSummary: 'Low rack tom on Port {port:tom3} → Console Ch {ch:tom3}; tune Gate Key Filter to 120 Hz for tight low-mid decay.',
    preamp: 'Port {port:tom3} → Console Ch {ch:tom3} (1:1 Direct) • Polarity: 0°',
    gate: 'Gate Threshold: -26 dB • Key Filter: 120 Hz (Q 2.8) • Range: -40 dB',
    comp: 'Standard Comp • Ratio: 4:1 • Attack: 22 ms • Release: 130 ms',
    stageTip: 'Patch Rack Tom 3 directly into Port {port:tom3} → Console Ch {ch:tom3}.'
  },
  floortom: {
    id: 'floortom', name: 'Floor Tom — Ch {ch:floor-tom|pad}', shortName: 'Floor Tom (Ch {ch:floor-tom|pad})',
    snakeCh: 'Port {port:floor-tom} → Console Ch {ch:floor-tom} → {bus:subs} Subs + Main L/R',
    peak: '-7.09 dBFS', peakNum: -7.09, rms: '-35.37 dBFS', rmsNum: -35.37,
    gatePct: '46.8%', domFreq: '204.6 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 1.9% | Low 15.1% | Low-Mid 45.8% | Box 14.3% | Mid 1.8% | Upper 12.1% | Air 8.7%',
    forensicSummary: 'Snare bleed (204.6 Hz) false-triggered the gate 53.2% of the time, and polarity was inverted (-1) against Kick.',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch {ch:floor-tom} • Port {port:floor-tom} → Ch {ch:floor-tom} (1:1 Direct)',
    gate: 'Gate Threshold: -25 dB • Key Filter: 95 Hz (Q 3.0) so 204 Hz Snare hits cannot open it!',
    comp: 'Threshold: -19 dB • Ratio: 4:1 • Attack: 25 ms • Release: 150 ms',
    stageTip: 'Patch Floor Tom into Port {port:floor-tom} → Ch {ch:floor-tom} and tune Gate Key Filter to 95 Hz to block Snare bleed.'
  },
  bass: {
    id: 'bass', name: 'Bass Guitar — Ch {ch:bass|pad}', shortName: 'Bass Guitar (Ch {ch:bass|pad})',
    snakeCh: 'Port {port:bass} → Console Ch {ch:bass} → {bus:subs} Subs + Main L/R',
    peak: '-5.17 dBFS', peakNum: -5.17, rms: '-29.35 dBFS', rmsNum: -29.35,
    gatePct: '27.2%', domFreq: '107.7 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 17.9% | Low 59.9% | Low-Mid 20.9% | Box 0.6% | Mid 0.1% | Upper 0.0% | Air 0.0%',
    forensicSummary: '97.2% of energy sat below 250 Hz (colliding with Kick @ 96.9 Hz) with only 0.1% above 800 Hz, plus inverted polarity (-1) vs. Kick.',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch {ch:bass} • Trim: 0 dB',
    gate: 'Expander Threshold: -52 dB',
    comp: 'Tube/FET Model • Threshold: -20 dB • Ratio: 5:1 • Key Input: Ch {ch:kick-in} Kick (ducks 2.5 dB on Kick hits)',
    stageTip: 'Patch Bass DI into Port {port:bass} → Ch {ch:bass} and ask bassist to open their active preamp mids slightly on stage.'
  },
  guitar: {
    id: 'guitar', name: 'Electric Guitar — Ch {ch:guitar}', shortName: 'Electric Guitar (Ch {ch:guitar})',
    snakeCh: 'Port {port:guitar} → Console Ch {ch:guitar} (Pan R35)',
    peak: '-16.93 dBFS', peakNum: -16.93, rms: '-28.10 dBFS', rmsNum: -28.10,
    gatePct: '9.5%', domFreq: '2,508.6 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 0.0% | Low 0.0% | Low-Mid 1.1% | Box 1.2% | Mid 2.5% | Upper 94.9% | Air 0.3%',
    forensicSummary: '94.9% of energy concentrated inside 2–5 kHz (2,508.6 Hz spike), fighting Lead Vocal consonant intelligibility.',
    preamp: 'Add +4 dB Preamp Trim (Peak -16.93 dBFS) • Polarity: Normal (0°)',
    gate: 'Expander Threshold: -48 dB',
    comp: 'Threshold: -21 dB • Ratio: 3:1 • Attack: 18 ms • Release: 100 ms',
    stageTip: 'Patch Electric Guitar into Port {port:guitar} → Ch {ch:guitar}. Move amp mic 3 cm off-center from speaker dust cap toward cone edge.'
  },
  keys1: {
    id: 'keys1', name: 'Main Keys — Ch {ch:keys-main}', shortName: 'Main Keys (Ch {ch:keys-main})',
    snakeCh: 'Port {port:keys-main} → Console Ch {ch:keys-main} (Pan L45)',
    peak: '-16.05 dBFS', peakNum: -16.05, rms: '-29.89 dBFS', rmsNum: -29.89,
    gatePct: '0.0%', domFreq: '312.2 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 0.2% | Low 7.0% | Low-Mid 35.4% | Box 45.9% | Mid 9.8% | Upper 1.6% | Air 0.1%',
    forensicSummary: '10.01 dB quieter than Aux Keys, with 81.3% of energy concentrated in 160–800 Hz (312.2 Hz mud colliding with Backing Vocals).',
    preamp: 'Add +6 dB Preamp/Digital Trim so Main Keys (Ch {ch:keys-main}) matches Aux Keys (Ch {ch:keys-aux}) gain structure',
    gate: 'Gate OFF',
    comp: 'Threshold: -22 dB • Ratio: 2.5:1 • Attack: 25 ms • Release: 150 ms',
    stageTip: 'Patch Main Keys into Port {port:keys-main} → Ch {ch:keys-main}. Remind player to ease off heavy left-hand C2–C3 doubling when Bass Guitar is playing.'
  },
  keys2: {
    id: 'keys2', name: 'Aux Keys — Ch {ch:keys-aux}', shortName: 'Aux Keys (Ch {ch:keys-aux})',
    snakeCh: 'Port {port:keys-aux} → Console Ch {ch:keys-aux} (Pan R45)',
    peak: '-0.14 dBFS', peakNum: -0.14, rms: '-19.88 dBFS', rmsNum: -19.88,
    gatePct: '0.0%', domFreq: '463.0 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 1.0% | Low 3.5% | Low-Mid 14.6% | Box 47.4% | Mid 24.6% | Upper 8.7% | Air 0.2%',
    forensicSummary: 'Peaked at -0.14 dBFS (+10.01 dB hotter than Main Keys), with 72.0% of energy in 350–2,000 Hz stepping on vocals.',
    preamp: 'Pad/Reduce Preamp Gain by -8 dB immediately (engage -20 dB switch on DI box on Port {port:keys-aux})',
    gate: 'Gate OFF',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 10 ms • Release: 120 ms',
    stageTip: 'Patch Aux Keys into Port {port:keys-aux} → Ch {ch:keys-aux} and normalize synth/brass patch volumes during line check.'
  },
  ch22: {
    id: 'ch22', chNum: '{ch:sax}', defaultSnakePort: '{port:sax}', category: 'BAND',
    name: 'Saxophone — Ch {ch:sax}', shortName: 'Saxophone (Ch {ch:sax})',
    snakeCh: 'Port {port:sax} → Console Ch {ch:sax} (Pan L30)',
    peak: '-7.50 dBFS', peakNum: -7.50, rms: '-20.90 dBFS', rmsNum: -20.90,
    gatePct: '35.0%', domFreq: '2,250 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.0% | Low 1.0% | Low-Mid 16.0% | Box 28.0% | Mid 36.0% | Upper 17.0% | Air 2.0%',
    forensicSummary: 'Dedicated Saxophone strip on Port {port:sax} → Console Ch {ch:sax}; tame 2.25 kHz reed bite so solos sit smoothly.',
    preamp: 'Trim: -2 dB on fortissimo horn blasts • Pan: L30 (opposite Trumpet R30)',
    gate: 'Expander 2:1 • Threshold: -40 dB (reduces drum bleed into bell mic)',
    comp: 'Tube Compressor • Ratio: 4:1 • GR: 4–6 dB on high register solos',
    stageTip: 'Patch Saxophone into Port {port:sax} → Ch {ch:sax} and cut 2.25 kHz reed bite.'
  },
  ch14: {
    id: 'ch14', chNum: '{ch:trumpet}', defaultSnakePort: '{port:trumpet}', category: 'BAND',
    name: 'Trumpet — Ch {ch:trumpet}', shortName: 'Trumpet (Ch {ch:trumpet})',
    snakeCh: 'Port {port:trumpet} → Console Ch {ch:trumpet} (Pan R30)',
    peak: '-6.90 dBFS', peakNum: -6.90, rms: '-20.40 dBFS', rmsNum: -20.40,
    gatePct: '38.0%', domFreq: '1,850 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.0% | Low 0.5% | Low-Mid 12.0% | Box 26.0% | Mid 40.0% | Upper 19.5% | Air 2.0%',
    forensicSummary: 'Dedicated Trumpet strip on Port {port:trumpet} → Console Ch {ch:trumpet}; control 1.8–2.8 kHz brass projection to protect vocal clarity.',
    preamp: 'Trim: -4 dB (high SPL brass transients) • Pan: R30 (mirrors Saxophone L30)',
    gate: 'Expander 2:1 • Threshold: -38 dB',
    comp: 'Tube Compressor • Ratio: 4.5:1 • Attack: 10 ms • Release: 90 ms',
    stageTip: 'Patch Trumpet into Port {port:trumpet} → Ch {ch:trumpet} and position bell 15–20 cm off-axis from dynamic mic.'
  },
  ch30: {
    id: 'ch30', chNum: '{ch:loops}', defaultSnakePort: '{port:loops}', category: 'BAND',
    name: 'Loops / Stems — Ch {ch:loops}', shortName: 'Loops / Stems (Ch {ch:loops})',
    snakeCh: 'Port {port:loops} → Console Ch {ch:loops} → {bus:subs} Subs + Main L/R',
    peak: '-9.00 dBFS', peakNum: -9.00, rms: '-20.50 dBFS', rmsNum: -20.50,
    gatePct: '10.0%', domFreq: '68.0 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 35.0% | Low 42.0% | Low-Mid 14.0% | Box 4.0% | Mid 3.0% | Upper 1.5% | Air 0.5%',
    forensicSummary: 'Backing loops, shaker/percussion stems, and synth sub tracks patched via Port {port:loops} → Console Ch {ch:loops}.',
    preamp: 'Port {port:loops} → Console Ch {ch:loops} (1:1 Direct) • Trim: -3 dB',
    gate: 'Gate OFF',
    comp: 'Standard Compressor • Ratio: 3:1 • Glues loop transients evenly',
    stageTip: 'Patch Loops / Stems DI into Port {port:loops} → Ch {ch:loops} and carve 300 Hz so loops never clutter live drums.'
  },
  ch19: {
    id: 'ch19', chNum: '{ch:pastor}', defaultSnakePort: '{port:pastor}', category: 'SPEECH',
    name: 'Pastor — Ch {ch:pastor}', shortName: 'Pastor (Ch {ch:pastor})',
    snakeCh: 'Port {port:pastor} → Console Ch {ch:pastor} (1:1 Direct • 100% Dry)',
    peak: '-8.50 dBFS', peakNum: -8.50, rms: '-20.10 dBFS', rmsNum: -20.10,
    gatePct: '22.0%', domFreq: '260.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.0% | Low 0.5% | Low-Mid 22.0% | Box 31.0% | Mid 32.0% | Upper 13.0% | Air 1.5%',
    forensicSummary: 'Primary Pastor channel on Port {port:pastor} → Console Ch {ch:pastor}; ring out 315 Hz room node and keep 100% dry for sermon clarity.',
    preamp: 'Port {port:pastor} → Console Ch {ch:pastor} (1:1 Direct) • Dedicated Speech DCA',
    gate: 'Expander 2:1 • Threshold: -45 dB • Gentle release 300 ms (never chop sermon breath)',
    comp: 'Standard Comp • Ratio: 3:1 • Threshold: -22 dB • Attack: 10 ms • Release: 90 ms',
    stageTip: 'Patch Pastor receiver into Port {port:pastor} → Ch {ch:pastor} and keep zero reverb/delay sends during preaching.'
  },
  ch18: {
    id: 'ch18', chNum: '{ch:open-18}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-18} • Port {port:open-18} Broken)', shortName: 'Ch {ch:open-18} [Open]',
    snakeCh: 'Port {port:open-18} BROKEN → Leave Console Ch {ch:open-18} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:open-18} is BROKEN on the {rig:stagebox.brand} snake; Console Ch {ch:open-18} is left Open.',
    forensicSummary: 'Port {port:open-18} on the {rig:stagebox.brand} snake is broken. Leave Console Ch {ch:open-18} Open and start BV 1 (Soprano) at Port {port:bv1} → Ch {ch:bv1}.',
    preamp: 'Channel Open / Unassigned (Port {port:open-18} BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Do not plug mics into broken {rig:stagebox.brand} Ports {port:open-18..open-21}; patch BV 1–6 into Ports {port:bv1..bv6}.'
  },
  ch20: {
    id: 'ch20', chNum: '{ch:open-19}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-19} • Port {port:open-19} Broken)', shortName: 'Ch {ch:open-19} [Open]',
    snakeCh: 'Port {port:open-19} BROKEN → Leave Console Ch {ch:open-19} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:open-19} is BROKEN on the {rig:stagebox.brand} snake; Console Ch {ch:open-19} is left Open.',
    forensicSummary: 'Port {port:open-19} on the {rig:stagebox.brand} snake is broken. Leave Console Ch {ch:open-19} Open.',
    preamp: 'Channel Open / Unassigned (Port {port:open-19} BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Keep Port {port:open-19} taped over on the {rig:stagebox.brand} snake and leave Console Ch {ch:open-19} Open.'
  },
  ch21: {
    id: 'ch21', chNum: '{ch:open-20}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-20} • Port {port:open-20} Broken)', shortName: 'Ch {ch:open-20} [Open]',
    snakeCh: 'Port {port:open-20} BROKEN → Leave Console Ch {ch:open-20} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:open-20} is BROKEN on the {rig:stagebox.brand} snake; Console Ch {ch:open-20} is left Open.',
    forensicSummary: 'Port {port:open-20} on the {rig:stagebox.brand} snake is broken. Leave Console Ch {ch:open-20} Open.',
    preamp: 'Channel Open / Unassigned (Port {port:open-20} BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Keep Port {port:open-20} taped over on the {rig:stagebox.brand} snake and leave Console Ch {ch:open-20} Open.'
  },
  ch23: {
    id: 'ch23', chNum: '{ch:open-21}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-21} • Port {port:open-21} Broken)', shortName: 'Ch {ch:open-21} [Open]',
    snakeCh: 'Port {port:open-21} BROKEN → Leave Console Ch {ch:open-21} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:open-21} is BROKEN on the {rig:stagebox.brand} snake; Console Ch {ch:open-21} is left Open.',
    forensicSummary: 'Port {port:open-21} on the {rig:stagebox.brand} snake is broken. Leave Console Ch {ch:open-21} Open.',
    preamp: 'Channel Open / Unassigned (Port {port:open-21} BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Keep Port {port:open-21} taped over on the {rig:stagebox.brand} snake and leave Console Ch {ch:open-21} Open.'
  },
  bv1: {
    id: 'bv1', name: 'BV 1 (Soprano) — Ch {ch:bv1}', shortName: 'BV 1 Soprano (Ch {ch:bv1})',
    snakeCh: 'Port {port:bv1} → Console Ch {ch:bv1} → BV DCA + {bus:bv-mon}',
    peak: '-4.43 dBFS', peakNum: -4.43, rms: '-20.08 dBFS', rmsNum: -20.08,
    gatePct: '4.0%', domFreq: '312.2 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: true,
    bands7: 'Sub 0.6% | Low 1.6% | Low-Mid 38.3% | Box 28.9% | Mid 17.7% | Upper 12.6% | Air 0.2%',
    forensicSummary: 'Gate was closed only 4.0% of the time—standing wide open 96.0% of the service flooding the mix with 312.2 Hz stage wash.',
    preamp: 'Port {port:bv1} → Console Ch {ch:bv1} (1:1 Direct) • Trim: -2 dB (Peak -4.43 dBFS) • Pan: L25',
    gate: 'Expander 3:1 • Threshold: -36 dB • Key Filter: 250 Hz – 4 kHz • Release: 250 ms',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 10 ms • Release: 100 ms',
    stageTip: 'Patch BV 1 (Soprano) into Port {port:bv1} → Ch {ch:bv1} and assign Ch {ch:bv1..bv6} to the BV DCA fader.'
  },
  ch24: {
    id: 'ch24', chNum: '{ch:bv2}', defaultSnakePort: '{port:bv2}', category: 'VOCALS',
    name: 'BV 2 (Soprano) — Ch {ch:bv2}', shortName: 'BV 2 Soprano (Ch {ch:bv2})',
    snakeCh: 'Port {port:bv2} → Console Ch {ch:bv2} → BV DCA + {bus:bv-mon}',
    peak: '-8.40 dBFS', peakNum: -8.40, rms: '-23.10 dBFS', rmsNum: -23.10,
    gatePct: '20.0%', domFreq: '330.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.1% | Low 1.0% | Low-Mid 26.0% | Box 33.0% | Mid 25.0% | Upper 13.0% | Air 1.9%',
    forensicSummary: 'Second Soprano harmony channel on Port {port:bv2} → Console Ch {ch:bv2}; panned R25 opposite BV 1 (L25).',
    preamp: 'Port {port:bv2} → Console Ch {ch:bv2} (1:1 Direct) • Trim: 0 dB • Pan: R25',
    gate: 'Expander 3:1 • Threshold: -36 dB • Release: 250 ms',
    comp: 'Tube Compressor • Ratio: 3.5:1 • GR: 3 dB',
    stageTip: 'Patch BV 2 (Soprano) into Port {port:bv2} → Ch {ch:bv2} and route to BV DCA & {bus:bv-mon} (BV Monitor).'
  },
  ch15: {
    id: 'ch15', chNum: '{ch:bv3}', defaultSnakePort: '{port:bv3}', category: 'VOCALS',
    name: 'BV 3 (Alto) — Ch {ch:bv3}', shortName: 'BV 3 Alto (Ch {ch:bv3})',
    snakeCh: 'Port {port:bv3} → Console Ch {ch:bv3} → BV DCA + {bus:bv-mon}',
    peak: '-7.80 dBFS', peakNum: -7.80, rms: '-22.40 dBFS', rmsNum: -22.40,
    gatePct: '18.5%', domFreq: '340.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.2% | Low 1.1% | Low-Mid 28.0% | Box 34.0% | Mid 24.0% | Upper 11.5% | Air 1.2%',
    forensicSummary: 'Primary Alto harmony channel on Port {port:bv3} → Console Ch {ch:bv3}; cut 340 Hz lower-mid wooliness.',
    preamp: 'Port {port:bv3} → Console Ch {ch:bv3} (1:1 Direct) • Trim: 0 dB • Pan: L35',
    gate: 'Expander 3:1 • Threshold: -36 dB • Release: 250 ms',
    comp: 'Tube Compressor • Threshold: -20 dB • Ratio: 3.5:1 • GR: 3–4 dB',
    stageTip: 'Patch BV 3 (Alto) into Port {port:bv3} → Ch {ch:bv3}.'
  },
  ch25: {
    id: 'ch25', chNum: '{ch:bv4}', defaultSnakePort: '{port:bv4}', category: 'VOCALS',
    name: 'BV 4 (Alto) — Ch {ch:bv4}', shortName: 'BV 4 Alto (Ch {ch:bv4})',
    snakeCh: 'Port {port:bv4} → Console Ch {ch:bv4} → BV DCA + {bus:bv-mon}',
    peak: '-8.90 dBFS', peakNum: -8.90, rms: '-23.80 dBFS', rmsNum: -23.80,
    gatePct: '21.0%', domFreq: '350.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.1% | Low 1.2% | Low-Mid 28.0% | Box 35.0% | Mid 23.0% | Upper 11.5% | Air 1.2%',
    forensicSummary: 'Second Alto harmony channel on Port {port:bv4} → Console Ch {ch:bv4}; panned R35 opposite BV 3 (L35).',
    preamp: 'Port {port:bv4} → Console Ch {ch:bv4} (1:1 Direct) • Trim: 0 dB • Pan: R35',
    gate: 'Expander 3:1 • Threshold: -36 dB • Release: 250 ms',
    comp: 'Tube Compressor • Ratio: 3.5:1 • GR: 3 dB',
    stageTip: 'Patch BV 4 (Alto) into Port {port:bv4} → Ch {ch:bv4} for balanced stereo alto imaging.'
  },
  bv3: {
    id: 'bv3', name: 'BV 5 (Tenor) — Ch {ch:bv5}', shortName: 'BV 5 Tenor (Ch {ch:bv5})',
    snakeCh: 'Port {port:bv5} → Console Ch {ch:bv5} → BV DCA + {bus:bv-mon}',
    peak: '-11.92 dBFS', peakNum: -11.92, rms: '-28.33 dBFS', rmsNum: -28.33,
    gatePct: '9.1%', domFreq: '699.8 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.5% | Low 1.2% | Low-Mid 8.2% | Box 45.6% | Mid 36.2% | Upper 7.0% | Air 1.2%',
    forensicSummary: '8.25 dB quieter than Soprano BVs (-28.33 dBFS Active RMS), with 81.8% of energy in 350–2,000 Hz (699.8 Hz throat resonance).',
    preamp: 'Port {port:bv5} → Console Ch {ch:bv5} (1:1 Direct) • Add +6 dB Preamp Gain to match BV 1 • Pan: L15',
    gate: 'Expander 3:1 • Threshold: -38 dB • Release: 250 ms',
    comp: 'Threshold: -22 dB • Ratio: 4:1 • Attack: 12 ms • Release: 110 ms • Makeup: +3.5 dB',
    stageTip: 'Patch BV 5 (Tenor) into Port {port:bv5} → Ch {ch:bv5} and coach Tenor to stay within 2–3 fingers of the grille.'
  },
  bv4: {
    id: 'bv4', name: 'BV 6 (Tenor) — Ch {ch:bv6}', shortName: 'BV 6 Tenor (Ch {ch:bv6})',
    snakeCh: 'Port {port:bv6} → Console Ch {ch:bv6} → BV DCA + {bus:bv-mon}',
    peak: '-6.32 dBFS', peakNum: -6.32, rms: '-19.20 dBFS', rmsNum: -19.20,
    gatePct: '13.2%', domFreq: '786.0 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: true,
    bands7: 'Sub 0.0% | Low 0.0% | Low-Mid 0.2% | Box 26.8% | Mid 57.1% | Upper 15.0% | Air 0.9%',
    forensicSummary: 'Second Tenor harmony channel on Port {port:bv6} → Console Ch {ch:bv6}; verify unique analog input source (no duplicate tap with Ch {ch:lead-vocal} LV).',
    preamp: 'Port {port:bv6} → Console Ch {ch:bv6} (1:1 Direct) • Pan: R15',
    gate: 'Expander 3:1 • Threshold: -38 dB • Release: 250 ms',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 12 ms • Release: 110 ms',
    stageTip: 'Patch BV 6 (Tenor) into Port {port:bv6} → Ch {ch:bv6}; if LV ever swaps mics with BV 6, soft-swap Ch {ch:lead-vocal} and Ch {ch:bv6} input sources on the Console.'
  },
  ch26: {
    id: 'ch26', chNum: '{ch:spare}', defaultSnakePort: '{port:spare}', category: 'SPEECH',
    name: 'Open Spare — Ch {ch:spare} (Port {port:spare})', shortName: 'Ch {ch:spare} [Open Spare]',
    snakeCh: 'Port {port:spare} (Healthy Open Spare) → Console Ch {ch:spare}',
    peak: '-12.00 dBFS', peakNum: -12.00, rms: '-26.00 dBFS', rmsNum: -26.00,
    gatePct: '25.0%', domFreq: '300.0 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: true,
    bands7: 'Healthy open spare channel (Port {port:spare} → Ch {ch:spare}) ready for guest solo, acoustic guitar, or MC mic.',
    forensicSummary: 'Port {port:spare} is the healthy open spare on the {rig:stagebox.brand} snake; keep Ch {ch:spare} pre-configured with a safe vocal/DI starting curve.',
    preamp: 'Port {port:spare} → Console Ch {ch:spare} (1:1 Direct Spare)',
    gate: 'Expander 2:1 • Threshold: -42 dB',
    comp: 'Standard Comp • Ratio: 3.2:1',
    stageTip: 'Use Port {port:spare} → Ch {ch:spare} whenever an extra guest mic or instrument is added on stage.'
  },
  ch27: {
    id: 'ch27', chNum: '{ch:open-29}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-29} • Port {port:playback} Routed to Ch {ch:playback})', shortName: 'Ch {ch:open-29} [Open]',
    snakeCh: 'Port {port:playback} Soft-Patched to Ch {ch:playback} (Playback) → Leave Ch {ch:open-29} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:playback} feeds Console Ch {ch:playback} (Playback); Console Ch {ch:open-29} is left Open.',
    forensicSummary: 'Because Ports {port:open-30..playback|home} are broken on the {rig:stagebox.brand} snake, Port {port:playback} is used for Playback and soft-patched to Console Ch {ch:playback}, leaving Ch {ch:open-29} Open.',
    preamp: 'Channel Open / Unassigned',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Control Port {port:playback} Playback on Console Ch {ch:playback}.'
  },
  ch29: {
    id: 'ch29', chNum: '{ch:open-30}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-30} • Port {port:open-30} Broken)', shortName: 'Ch {ch:open-30} [Open]',
    snakeCh: 'Port {port:open-30} BROKEN → Leave Console Ch {ch:open-30} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:open-30} is BROKEN on the {rig:stagebox.brand} snake; Console Ch {ch:open-30} is left Open.',
    forensicSummary: 'Port {port:open-30} on the {rig:stagebox.brand} snake is broken. Leave Console Ch {ch:open-30} Open.',
    preamp: 'Channel Open / Unassigned (Port {port:open-30} BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Do not plug into broken Port {port:open-30} on the {rig:stagebox.brand} snake.'
  },
  ch12: {
    id: 'ch12', chNum: '{ch:open-31}', defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch {ch:open-31} • Port {port:open-31} Broken)', shortName: 'Ch {ch:open-31} [Open]',
    snakeCh: 'Port {port:open-31} BROKEN → Leave Console Ch {ch:open-31} Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port {port:open-31} is BROKEN on the {rig:stagebox.brand} snake; Console Ch {ch:open-31} is left Open.',
    forensicSummary: 'Port {port:open-31} on the {rig:stagebox.brand} snake is broken. Leave Console Ch {ch:open-31} Open.',
    preamp: 'Channel Open / Unassigned (Port {port:open-31} BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Do not plug into broken Port {port:open-31} on the {rig:stagebox.brand} snake.'
  },
  ch31: {
    id: 'ch31', chNum: '{ch:playback}', defaultSnakePort: '{port:playback}', category: 'SPEECH',
    name: 'Playback — Ch {ch:playback} (Via Port {port:playback})', shortName: 'Playback (Ch {ch:playback})',
    snakeCh: 'Port {port:playback} → Soft-Patch to Console Ch {ch:playback} (Port {port:playback|home} BROKEN)',
    peak: '-6.00 dBFS', peakNum: -6.00, rms: '-16.50 dBFS', rmsNum: -16.50,
    gatePct: '0.0%', domFreq: '1,000 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Pre-mastered commercial playback track profile on Port {port:playback} → Console Ch {ch:playback}.',
    forensicSummary: 'Because Port {port:playback|home} is broken on the {rig:stagebox.brand} snake, plug Playback into Port {port:playback} and soft-patch Analog {port:playback} → Console Ch {ch:playback}.',
    preamp: 'Digital Patching: Input Source = Analog {port:playback} (Port {port:playback} → Ch {ch:playback}) • Trim: -6 dB',
    gate: 'Gate OFF',
    comp: 'Limiter Only (-3 dB threshold catch for sudden loud MP3s)',
    stageTip: 'Plug Playback DI into Port {port:playback} on the {rig:stagebox.brand} snake and route it to Console Ch {ch:playback}.'
  }
};

const BEFORE_AFTER_DATA_TEMPLATE = {
  lv: {
    title: 'Lead Vocal Restoration (Raw Capsule → Enhanced Master)',
    subtitle: 'Active Singing RMS lifted -19.20 → -14.26 dBFS | Variance tightened 3.61 → 2.40 dB | Bleed SNR +3.84 dB',
    bands: [
      { name: '80–250 Hz (Chest Warmth)', before: 0.2, after: 1.6, delta: '+9.09 dB' },
      { name: '250–500 Hz (Body & Weight)', before: 5.3, after: 31.6, delta: '+7.74 dB' },
      { name: '500–800 Hz (Boxy Honk)', before: 22.7, after: 9.4, delta: '-3.80 dB' },
      { name: '800–2,000 Hz (Nasal Spike)', before: 52.3, after: 23.7, delta: '-3.44 dB' },
      { name: '2,000–5,000 Hz (Presence)', before: 18.2, after: 27.7, delta: '+1.82 dB' },
      { name: '5,000–15,000 Hz (Silk Air)', before: 1.3, after: 5.9, delta: '+6.65 dB' }
    ]
  },
  kick: {
    title: 'Kick Drum Restoration (Clipped Raw → Enhanced Master)',
    subtitle: '64 Preamp Clips Repaired (-1.00 dBFS True Peak) | Bass Bleed Suppressed by -20.36 dB',
    bands: [
      { name: '40–75 Hz (Deep Sub Thump)', before: 31.3, after: 71.6, delta: '+3.60 dB' },
      { name: '75–125 Hz (96.9 Hz Knock)', before: 45.0, after: 9.9, delta: '-6.59 dB' },
      { name: '125–220 Hz (Upper-Bass Mud)', before: 11.8, after: 1.3, delta: '-9.72 dB' },
      { name: '220–500 Hz (Boxy Shell)', before: 1.8, after: 0.2, delta: '-8.62 dB' },
      { name: '2,000–6,000 Hz (Beater Click)', before: 2.2, after: 10.6, delta: '+6.92 dB' }
    ]
  }
};

const MATRIX_ZONES_TEMPLATE = [
  { zone: 'Sub-Bass (30 – 80 Hz)', group: 'LOW', owner: 'Kick In/Out Fundamental (50–65 Hz • Ch {ch:kick-in} & Ch {ch:kick-out})', conflict: 'Kick vs. Bass Guitar (Ch {ch:bass}) + Stage Rumble', fix: 'Boost Kick +5.5 dB @ 56 Hz; shelf Bass Guitar -2.5 dB @ 62 Hz; engage 38 Hz LR24 HPF on {rig:pa.dsp.short} Sub output ({bus:subs} → Out {out:subs}).' },
  { zone: 'Upper-Bass & Knock (80 – 160 Hz)', group: 'LOW', owner: 'Bass Guitar Fundamental (105–125 Hz • Ch {ch:bass}) & Floor Tom (88 Hz • Ch {ch:floor-tom})', conflict: 'Kick 96.9 Hz knock colliding with Bass 107.7 Hz + inverted phase (-1)', fix: 'Flip Polarity (Ø) on Bass Guitar (Ch {ch:bass}), Rack Tom 1 (Ch {ch:tom1}), and Floor Tom (Ch {ch:floor-tom}); cut Kick -7.5 dB @ 98 Hz; set Kick Gate Key Filter to 145 Hz.' },
  { zone: 'Low-Mid Warmth vs. Mud (160 – 350 Hz)', group: 'MID', owner: 'Lead Vocal Chest Warmth (220–260 Hz • Ch {ch:lead-vocal}) & Snare/Tom Body (Ch {ch:snare-top})', conflict: 'Main Keys (Ch {ch:keys-main} @ 312.2 Hz) + BV 1 stage wash (Ch {ch:bv1}) + Floor Tom 204.6 Hz snare bleed', fix: 'Cut Main Keys -6.0 dB @ 315 Hz and BV 1 -5.5 dB @ 312 Hz; boost LV +4.5 dB @ 240 Hz; set Floor Tom Key Filter to 95 Hz.' },
  { zone: 'Boxy Lower-Midrange (350 – 800 Hz)', group: 'MID', owner: 'Snare Crack & Natural Piano/Vocal Transition', conflict: 'Aux Keys (Ch {ch:keys-aux} @ 463 Hz), Main Keys, Tenor BVs (Ch {ch:bv5..bv6} @ 699.8 Hz), and thin vocal capsules (786 Hz)', fix: 'Cut Aux Keys -5.5 dB @ 465 Hz; cut Tenor BVs -5.5 dB @ 700 Hz; cut LV -4.5 dB @ 786 Hz (Q 3.0).' },
  { zone: 'Core Vocal Midrange (800 – 2,000 Hz)', group: 'HIGH', owner: 'Lead Vocal Note Pitch (Ch {ch:lead-vocal}) & Bass Fret Definition (1.1 kHz • Ch {ch:bass})', conflict: 'Nasal vocal belt surges + Trumpet (Ch {ch:trumpet}) + Aux Keys brass patches (Ch {ch:keys-aux})', fix: 'Cut LV -3.5 dB @ 1.15 kHz; cut Aux Keys -4.0 dB @ 1.25 kHz; cut Trumpet -4.5 dB @ 1.85 kHz; boost Bass +6.5 dB @ 1.1 kHz.' },
  { zone: 'Presence & Intelligibility (2,000 – 5,000 Hz)', group: 'HIGH', owner: 'Lead Vocal Consonants (3–4.5 kHz • Ch {ch:lead-vocal}) & Kick Beater (3.8 kHz • Ch {ch:kick-in})', conflict: 'Electric Guitar (Ch {ch:guitar} @ 2,508.6 Hz spike) & Saxophone (Ch {ch:sax} @ 2.25 kHz) masking lyrics', fix: 'Notch Electric Guitar -7.5 dB @ 2,510 Hz (Q 3.5); cut Saxophone -4.5 dB @ 2.25 kHz; boost Kick Beater +6.5 dB @ 3.8 kHz.' },
  { zone: 'Harmonic Air & Brilliance (5,000 – 15,000 Hz)', group: 'HIGH', owner: 'Lead Vocal Air Shelf (8 kHz+ • Ch {ch:lead-vocal}) & Soprano BV Shimmer (Ch {ch:bv1..bv2})', conflict: 'Rack Tom gates leaking harsh cymbal wash while LV lacks air', fix: 'Tighten Tom gates with Key Filters (170 Hz / 140 Hz / 120 Hz); add +3.5 dB high-shelf @ 8 kHz on Lead Vocal (Ch {ch:lead-vocal}).' }
];

export const TEMPLATES = { CHANNELS: CHANNELS_TEMPLATE, BEFORE_AFTER_DATA: BEFORE_AFTER_DATA_TEMPLATE, MATRIX_ZONES: MATRIX_ZONES_TEMPLATE };

export function buildContent(rig) {
  // A guide entry is only kept for a channel key this rig has, and only when every placeholder in it
  // resolves (a custom rig that renamed or removed that channel gets the portal's plain channel entry).
  const keys = new Set(rig.channels.map(c => c.key));
  const template = Object.fromEntries(Object.entries(CHANNELS_TEMPLATE).filter(([key]) => keys.has(key)));
  const presets = resolveContent(SOURCE, template, rig, { numericKeys: ['chNum', 'defaultSnakePort'], dropFailedEntries: true });
  const CHANNELS = {};
  for (const [key, preset] of Object.entries(presets)) {
    const eq = rig.eqPresets[key];
    if (!eq && rig.builtIn !== false) console.warn(`[AGCM tokens] ${SOURCE}: rig "${rig.id}" has no eqPresets.${key}`);
    CHANNELS[key] = eq
      ? { ...preset, hpf: eq.hpf, problemFreq: eq.problemFreq, problemGain: eq.problemGain, eq: eq.eq.map(b => ({ ...b })) }
      : preset;
  }
  return {
    CHANNELS,
    BEFORE_AFTER_DATA: resolveContent(SOURCE, BEFORE_AFTER_DATA_TEMPLATE, rig),
    MATRIX_ZONES: resolveContent(SOURCE, MATRIX_ZONES_TEMPLATE, rig)
  };
}

export const { CHANNELS, BEFORE_AFTER_DATA, MATRIX_ZONES } = buildContent(DEFAULT_RIG);
