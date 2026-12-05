/* =========================================================
   AGCM - KNUST Audio Portal content — EQ guides: channel strip presets, before/after benchmarks, frequency masking
   Rig values (console, DSP, faults) come from data/hardware.js; never hard-code port numbers here.
   ========================================================= */
import { RIG, FAULTS as F } from '../hardware.js';
import { SITE } from '../site.js';

const C = { ...SITE, ...RIG };

// Channel Strip & Parametric EQ Presets (aligned with the 1-32 Master Patch)
export const CHANNELS = {
  lv: {
    id: 'lv',
    name: 'Lead Vocal (LV) — Ch 17',
    shortName: 'Lead Vocal (Ch 17)',
    snakeCh: 'Port 17 → Console Ch 17 (1:1 Direct)',
    peak: '-6.32 dBFS', peakNum: -6.32, rms: '-19.20 dBFS', rmsNum: -19.20,
    gatePct: '13.2%', domFreq: '786.0 Hz', phase: '0° Reference',
    severity: 'CRITICAL', isVocal: true,
    bands7: 'Sub 0.0% | Low 0.0% | Low-Mid 0.2% | Box 26.8% | Mid 57.1% | Upper 15.0% | Air 0.9%',
    forensicSummary: 'Reference benchmark when singing on an unmatched/thin capsule: 57.1% energy piled in 800Hz–2kHz (786Hz honk) with only 0.2% warmth below 350Hz. Always reserve the RED-taped SM58/Beta 58A for Ch 17 Lead Vocal.',
    preamp: 'Trim: +0 dB (Peak -6.32 dBFS) • Polarity: Normal (0°) • Port 17 → Console Ch 17',
    gate: 'Expander 2:1 (NEVER hard gate LV) • Threshold: -46 dB • Attack: 5 ms • Release: 350 ms',
    comp: 'Stage 1 Standard: -22 dB Thresh, 3.2:1 Ratio, 15 ms Atk, 120 ms Rel • Peak Limiter catch for belt surges',
    stageTip: 'Patch Lead Vocal into Port 17 → Console Ch 17. If a singer ever grabs a BV mic live, open Console Digital Patching and soft-swap Ch 17 to that Port in 5 seconds.',
    hpf: 80, problemFreq: 786, problemGain: 9.5,
    eq: [
      { freq: 240, q: 1.0, gain: 4.5, desc: 'Restore chest warmth (200–300 Hz body)' },
      { freq: 786, q: 3.0, gain: -4.5, desc: 'Cut nasal capsule resonance @ 786 Hz' },
      { freq: 1150, q: 2.2, gain: -3.5, desc: 'Tame 800Hz–2kHz belt harshness' },
      { freq: 8000, q: 0.7, gain: 3.5, desc: 'High-shelf air & vocal presence' }
    ]
  },
  kick: {
    id: 'kick', name: 'Kick In — Ch 01', shortName: 'Kick In (Ch 01)',
    snakeCh: 'Port 1 → Console Ch 1 → MIX 1 Subs + Main L/R',
    peak: '0.00 dBFS (Clip)', peakNum: 0.00, rms: '-23.31 dBFS', rmsNum: -23.31,
    gatePct: '60.4%', domFreq: '96.9 Hz', phase: '0° Reference', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 43.5% | Low 45.2% | Low-Mid 5.6% | Box 0.7% | Mid 0.5% | Upper 1.7% | Air 0.8%',
    forensicSummary: 'Reference Kick showed 0.00 dBFS preamp clipping, 96.9 Hz upper-bass knock (45.2%), and Bass guitar bleed false-triggering the gate.',
    preamp: 'Pad Preamp Gain by -6 dB (target -6 dBFS peak headroom) • Polarity: 0° (Master Drum Reference)',
    gate: 'Gate Threshold: -26 dB • Key Filter: ON @ 145 Hz (Q 2.5) so 102 Hz Bass bleed stops chattering the gate • Hold: 40 ms, Rel: 160 ms',
    comp: 'Threshold: -18 dB • Ratio: 4.5:1 • Attack: 28 ms • Release: 80 ms • Makeup: +3.0 dB',
    stageTip: 'Place pillow/towel touching front & batter heads; position Kick In mic 5–8 cm inside port angled 30° toward plastic beater on Port 1.',
    hpf: 35, problemFreq: 97, problemGain: 8.5,
    eq: [
      { freq: 56, q: 1.4, gain: 5.5, desc: 'Deep sub-bass chest thump boost' },
      { freq: 98, q: 2.8, gain: -7.5, desc: 'Cut hollow 96.9 Hz knock & Bass collision' },
      { freq: 210, q: 1.6, gain: -7.0, desc: 'Clear shell cardboard boxiness (160–350 Hz)' },
      { freq: 3800, q: 1.4, gain: 6.5, desc: 'Beater click & transient snap' }
    ]
  },
  ch02: {
    id: 'ch02', chNum: 2, defaultSnakePort: 2, category: 'DRUMS',
    name: 'Kick Out — Ch 02', shortName: 'Kick Out (Ch 02)',
    snakeCh: 'Port 2 → Console Ch 2 → MIX 1 Subs + Main L/R',
    peak: '-8.20 dBFS', peakNum: -8.20, rms: '-24.10 dBFS', rmsNum: -24.10,
    gatePct: '65.0%', domFreq: '54.0 Hz', phase: '0° Aligned with Kick In', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 68.0% | Low 25.0% | Low-Mid 4.0% | Box 1.0% | Mid 1.0% | Upper 0.5% | Air 0.5%',
    forensicSummary: 'Outer kick resonant head mic on Port 2 → Ch 2 adds deep 50–60 Hz sub weight while Ch 1 Kick In provides beater attack.',
    preamp: 'Trim: -4 dB • Port 2 → Console Ch 2 (1:1 Direct) • Polarity: 0°',
    gate: 'Gate Threshold: -28 dB • Key Filter: 60 Hz • Release: 140 ms',
    comp: 'FET Compressor • Ratio: 4:1 • Attack: 20 ms • Release: 70 ms',
    stageTip: 'Position outer dynamic/sub-kick mic at the resonant head port rim and patch directly into Port 2.',
    hpf: 30, problemFreq: 180, problemGain: 6.0,
    eq: [
      { freq: 52, q: 1.5, gain: 4.5, desc: 'Deep 52 Hz sub weight' },
      { freq: 160, q: 2.2, gain: -6.0, desc: 'Remove resonant head boom' },
      { freq: 400, q: 1.8, gain: -4.5, desc: 'Scoop outer shell boxiness' },
      { freq: 2500, q: 1.2, gain: -3.0, desc: 'Let Ch 1 Kick In own beater click' }
    ]
  },
  ch11: {
    id: 'ch11', chNum: 3, defaultSnakePort: 3, category: 'DRUMS',
    name: 'Snare Top — Ch 03', shortName: 'Snare Top (Ch 03)',
    snakeCh: 'Port 3 → Console Ch 3 → Drums Bus + Plate Reverb',
    peak: '-4.20 dBFS', peakNum: -4.20, rms: '-21.50 dBFS', rmsNum: -21.50,
    gatePct: '52.0%', domFreq: '185.0 Hz', phase: '0° Reference', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.2% | Low 18.0% | Low-Mid 34.0% | Box 16.0% | Mid 12.0% | Upper 14.0% | Air 5.8%',
    forensicSummary: 'Snare Top Blueprint on Port 3 → Ch 3: HPF at 100 Hz, Standard Compressor (20ms attack), and Plate Reverb.',
    preamp: 'Trim: 0 dB (Target -6 dBFS peak on rimshots) • Polarity: Normal (0°)',
    gate: 'Expander 2:1 • Threshold: -34 dB • Key Filter: 190 Hz • Range: -8 dB (preserves ghost notes)',
    comp: 'Standard Compressor • Ratio: 3.5:1 • Attack: 20 ms (lets transient crack through) • Release: 80 ms',
    stageTip: 'Patch Snare Top into Port 3 → Ch 3. Angle SM57 toward center dot with null aimed at Hi-Hat.',
    hpf: 100, problemFreq: 520, problemGain: 5.5,
    eq: [
      { freq: 185, q: 1.4, gain: 3.0, desc: 'Fat snare body & chest weight' },
      { freq: 520, q: 2.4, gain: -4.0, desc: 'Cut boxy ring overhang' },
      { freq: 1100, q: 2.0, gain: -2.0, desc: 'Clear vocal pocket' },
      { freq: 4500, q: 1.2, gain: 3.5, desc: 'Crisp rimshot crack & wire snap' }
    ]
  },
  ch28: {
    id: 'ch28', chNum: 4, defaultSnakePort: 4, category: 'DRUMS',
    name: 'Snare Bottom — Ch 04', shortName: 'Snare Btm (Ch 04)',
    snakeCh: 'Port 4 → Console Ch 4 (Ø INVERTED)',
    peak: '-8.10 dBFS', peakNum: -8.10, rms: '-26.40 dBFS', rmsNum: -26.40,
    gatePct: '60.0%', domFreq: '3,800 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 0.0% | Low 4.0% | Low-Mid 14.0% | Box 18.0% | Mid 22.0% | Upper 30.0% | Air 12.0%',
    forensicSummary: 'Snare Bottom on Port 4 → Ch 4 faces opposite Snare Top (Ch 3)—MUST have Polarity Invert (Ø = ON) engaged.',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch 4 • Trim: -4 dB',
    gate: 'Fast Gate • Threshold: -28 dB • Key Filter: 200 Hz • Release: 100 ms',
    comp: 'FET Compressor • Ratio: 4:1 • Attack: 10 ms • Release: 70 ms',
    stageTip: 'Always flip Polarity (Ø) on Ch 4 Snare Bottom so it sums with Ch 3 Snare Top instead of canceling 185 Hz body.',
    hpf: 160, problemFreq: 450, problemGain: 5.0,
    eq: [
      { freq: 185, q: 1.8, gain: -4.0, desc: 'Let Snare Top own fundamental weight' },
      { freq: 450, q: 2.2, gain: -4.5, desc: 'Cut snare buzz ring' },
      { freq: 3800, q: 1.4, gain: 3.5, desc: 'Crisp snare wire snap' },
      { freq: 9500, q: 0.8, gain: 3.0, desc: 'Sizzle air' }
    ]
  },
  tom1: {
    id: 'tom1', name: 'Rack Tom 1 — Ch 05', shortName: 'Rack Tom 1 (Ch 05)',
    snakeCh: 'Port 5 → Console Ch 5 (1:1 Direct)',
    peak: '-4.64 dBFS', peakNum: -4.64, rms: '-33.73 dBFS', rmsNum: -33.73,
    gatePct: '27.0%', domFreq: '172.3 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 0.1% | Low 9.6% | Low-Mid 40.6% | Box 17.5% | Mid 3.8% | Upper 11.1% | Air 17.2%',
    forensicSummary: 'Gate stayed open 73.0% of the time leaking cymbal/snare bleed, and polarity was inverted (-1) vs. Kick (+2.93 ms).',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch 5 • Preamp Trim: 0 dB',
    gate: 'Gate Threshold: -24 dB • Key Filter: 170 Hz (Q 3.0) • Range: -40 dB',
    comp: 'Threshold: -18 dB • Ratio: 4:1 • Attack: 20 ms • Release: 110 ms',
    stageTip: 'Patch Rack Tom 1 into Port 5 → Ch 5. Angle mic 45° downward toward tom center, pointing null at crash cymbals.',
    hpf: 95, problemFreq: 420, problemGain: 6.0,
    eq: [
      { freq: 165, q: 1.6, gain: 3.5, desc: 'Reinforce 172 Hz fundamental rack tom body' },
      { freq: 420, q: 2.2, gain: -6.5, desc: 'Scoop cardboard boxiness & snare wash' },
      { freq: 850, q: 2.0, gain: -3.0, desc: 'Reduce mid-range ring overhang' },
      { freq: 4800, q: 1.5, gain: 4.0, desc: 'Stick attack definition' }
    ]
  },
  tom2: {
    id: 'tom2', name: 'Rack Tom 2 — Ch 06', shortName: 'Rack Tom 2 (Ch 06)',
    snakeCh: 'Port 6 → Console Ch 6 (1:1 Direct)',
    peak: '-11.06 dBFS', peakNum: -11.06, rms: '-34.49 dBFS', rmsNum: -34.49,
    gatePct: '80.6%', domFreq: '140.0 Hz', phase: '+0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.4% | Low 30.1% | Low-Mid 31.7% | Box 9.5% | Mid 5.8% | Upper 8.2% | Air 14.1%',
    forensicSummary: 'Cleanest tom gate (closed 80.6%), positive polarity (+1), and solid 140.0 Hz fundamental; needs +4 dB trim to match Rack Tom 1.',
    preamp: 'Add +4 dB Digital Trim to match Rack Tom 1 level • Polarity: Normal (0°)',
    gate: 'Gate Threshold: -28 dB • Key Filter: 140 Hz (Q 2.8) • Hold: 35 ms • Release: 180 ms',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 22 ms • Release: 120 ms',
    stageTip: 'Patch Rack Tom 2 into Port 6 → Ch 6 and keep clip height consistent with Rack Tom 1.',
    hpf: 80, problemFreq: 360, problemGain: 5.0,
    eq: [
      { freq: 138, q: 1.5, gain: 4.0, desc: 'Boost 140 Hz mid-tom fundamental punch' },
      { freq: 360, q: 2.2, gain: -6.0, desc: 'Clean papery boxiness' },
      { freq: 900, q: 1.8, gain: -2.5, desc: 'Tighten sustain tail' },
      { freq: 4500, q: 1.4, gain: 4.5, desc: 'Stick attack snap' }
    ]
  },
  ch05: {
    id: 'ch05', chNum: 7, defaultSnakePort: 7, category: 'DRUMS',
    name: 'Rack Tom 3 — Ch 07', shortName: 'Rack Tom 3 (Ch 07)',
    snakeCh: 'Port 7 → Console Ch 7 (1:1 Direct)',
    peak: '-9.40 dBFS', peakNum: -9.40, rms: '-33.90 dBFS', rmsNum: -33.90,
    gatePct: '78.0%', domFreq: '118.0 Hz', phase: '+0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 1.2% | Low 38.0% | Low-Mid 32.0% | Box 10.0% | Mid 5.0% | Upper 8.0% | Air 5.8%',
    forensicSummary: 'Low rack tom on Port 7 → Console Ch 7; tune Gate Key Filter to 120 Hz for tight low-mid decay.',
    preamp: 'Port 7 → Console Ch 7 (1:1 Direct) • Polarity: 0°',
    gate: 'Gate Threshold: -26 dB • Key Filter: 120 Hz (Q 2.8) • Range: -40 dB',
    comp: 'Standard Comp • Ratio: 4:1 • Attack: 22 ms • Release: 130 ms',
    stageTip: 'Patch Rack Tom 3 directly into Port 7 → Console Ch 7.',
    hpf: 70, problemFreq: 340, problemGain: 5.5,
    eq: [
      { freq: 118, q: 1.5, gain: 4.0, desc: 'Low rack tom fundamental punch' },
      { freq: 340, q: 2.4, gain: -6.0, desc: 'Cut tubby mid-ring' },
      { freq: 800, q: 1.8, gain: -2.5, desc: 'Clean sustain overhang' },
      { freq: 4400, q: 1.4, gain: 4.0, desc: 'Stick attack snap' }
    ]
  },
  floortom: {
    id: 'floortom', name: 'Floor Tom — Ch 08', shortName: 'Floor Tom (Ch 08)',
    snakeCh: 'Port 8 → Console Ch 8 → MIX 1 Subs + Main L/R',
    peak: '-7.09 dBFS', peakNum: -7.09, rms: '-35.37 dBFS', rmsNum: -35.37,
    gatePct: '46.8%', domFreq: '204.6 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 1.9% | Low 15.1% | Low-Mid 45.8% | Box 14.3% | Mid 1.8% | Upper 12.1% | Air 8.7%',
    forensicSummary: 'Snare bleed (204.6 Hz) false-triggered the gate 53.2% of the time, and polarity was inverted (-1) against Kick.',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch 8 • Port 8 → Ch 8 (1:1 Direct)',
    gate: 'Gate Threshold: -25 dB • Key Filter: 95 Hz (Q 3.0) so 204 Hz Snare hits cannot open it!',
    comp: 'Threshold: -19 dB • Ratio: 4:1 • Attack: 25 ms • Release: 150 ms',
    stageTip: 'Patch Floor Tom into Port 8 → Ch 8 and tune Gate Key Filter to 95 Hz to block Snare bleed.',
    hpf: 55, problemFreq: 205, problemGain: 7.5,
    eq: [
      { freq: 88, q: 1.5, gain: 5.0, desc: 'Deep Floor Tom thunder fundamental' },
      { freq: 205, q: 2.8, gain: -6.5, desc: 'Notch 204.6 Hz Snare bleed & tubby resonance' },
      { freq: 380, q: 2.0, gain: -5.0, desc: 'Remove hollow barrel ring' },
      { freq: 4200, q: 1.5, gain: 4.5, desc: 'Beater/stick articulation' }
    ]
  },
  bass: {
    id: 'bass', name: 'Bass Guitar — Ch 09', shortName: 'Bass Guitar (Ch 09)',
    snakeCh: 'Port 9 → Console Ch 9 → MIX 1 Subs + Main L/R',
    peak: '-5.17 dBFS', peakNum: -5.17, rms: '-29.35 dBFS', rmsNum: -29.35,
    gatePct: '27.2%', domFreq: '107.7 Hz', phase: '-180° INVERTED', severity: 'PHASE', isVocal: false,
    bands7: 'Sub 17.9% | Low 59.9% | Low-Mid 20.9% | Box 0.6% | Mid 0.1% | Upper 0.0% | Air 0.0%',
    forensicSummary: '97.2% of energy sat below 250 Hz (colliding with Kick @ 96.9 Hz) with only 0.1% above 800 Hz, plus inverted polarity (-1) vs. Kick.',
    preamp: 'ENGAGE POLARITY INVERT (Ø = ON) on Console Ch 9 • Trim: 0 dB',
    gate: 'Expander Threshold: -52 dB',
    comp: 'Tube/FET Model • Threshold: -20 dB • Ratio: 5:1 • Key Input: Ch 1 Kick (ducks 2.5 dB on Kick hits)',
    stageTip: 'Patch Bass DI into Port 9 → Ch 9 and ask bassist to open their active preamp mids slightly on stage.',
    hpf: 38, problemFreq: 108, problemGain: 8.0,
    eq: [
      { freq: 62, q: 1.5, gain: -2.5, desc: 'Leave 50–65 Hz sub pocket priority to Kick Drum' },
      { freq: 115, q: 1.8, gain: 2.5, desc: 'Controlled upper-bass note sustain pocket' },
      { freq: 230, q: 2.2, gain: -4.5, desc: 'Clean low-mid mud buildup' },
      { freq: 1100, q: 1.4, gain: 6.5, desc: 'Bring out finger/fret harmonic definition' }
    ]
  },
  guitar: {
    id: 'guitar', name: 'Electric Guitar — Ch 10', shortName: 'Electric Guitar (Ch 10)',
    snakeCh: 'Port 10 → Console Ch 10 (Pan R35)',
    peak: '-16.93 dBFS', peakNum: -16.93, rms: '-28.10 dBFS', rmsNum: -28.10,
    gatePct: '9.5%', domFreq: '2,508.6 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 0.0% | Low 0.0% | Low-Mid 1.1% | Box 1.2% | Mid 2.5% | Upper 94.9% | Air 0.3%',
    forensicSummary: '94.9% of energy concentrated inside 2–5 kHz (2,508.6 Hz spike), fighting Lead Vocal consonant intelligibility.',
    preamp: 'Add +4 dB Preamp Trim (Peak -16.93 dBFS) • Polarity: Normal (0°)',
    gate: 'Expander Threshold: -48 dB',
    comp: 'Threshold: -21 dB • Ratio: 3:1 • Attack: 18 ms • Release: 100 ms',
    stageTip: 'Patch Electric Guitar into Port 10 → Ch 10. Move amp mic 3 cm off-center from speaker dust cap toward cone edge.',
    hpf: 110, problemFreq: 2509, problemGain: 11.0,
    eq: [
      { freq: 320, q: 1.4, gain: 4.5, desc: 'Restore missing lower-mid guitar body' },
      { freq: 1100, q: 1.6, gain: 2.0, desc: 'Support musical midrange note weight' },
      { freq: 2510, q: 3.5, gain: -7.5, desc: 'Surgical notch on 2,508.6 Hz ice-pick spike' },
      { freq: 6500, q: 1.2, gain: -4.0, desc: 'Smooth harsh digital fizz above 6 kHz' }
    ]
  },
  keys1: {
    id: 'keys1', name: 'Main Keys — Ch 11', shortName: 'Main Keys (Ch 11)',
    snakeCh: 'Port 11 → Console Ch 11 (Pan L45)',
    peak: '-16.05 dBFS', peakNum: -16.05, rms: '-29.89 dBFS', rmsNum: -29.89,
    gatePct: '0.0%', domFreq: '312.2 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 0.2% | Low 7.0% | Low-Mid 35.4% | Box 45.9% | Mid 9.8% | Upper 1.6% | Air 0.1%',
    forensicSummary: '10.01 dB quieter than Aux Keys, with 81.3% of energy concentrated in 160–800 Hz (312.2 Hz mud colliding with Backing Vocals).',
    preamp: 'Add +6 dB Preamp/Digital Trim so Main Keys (Ch 11) matches Aux Keys (Ch 12) gain structure',
    gate: 'Gate OFF',
    comp: 'Threshold: -22 dB • Ratio: 2.5:1 • Attack: 25 ms • Release: 150 ms',
    stageTip: 'Patch Main Keys into Port 11 → Ch 11. Remind player to ease off heavy left-hand C2–C3 doubling when Bass Guitar is playing.',
    hpf: 120, problemFreq: 312, problemGain: 8.0,
    eq: [
      { freq: 180, q: 1.8, gain: -3.5, desc: 'Clear left-hand low-mid chord thickness' },
      { freq: 315, q: 2.2, gain: -6.0, desc: 'Carve 312 Hz pad mud colliding with BVs' },
      { freq: 580, q: 2.0, gain: -3.5, desc: 'Open pocket for Lead Vocal chest & warmth' },
      { freq: 4500, q: 1.0, gain: 3.5, desc: 'Restore piano hammer clarity & air' }
    ]
  },
  keys2: {
    id: 'keys2', name: 'Aux Keys — Ch 12', shortName: 'Aux Keys (Ch 12)',
    snakeCh: 'Port 12 → Console Ch 12 (Pan R45)',
    peak: '-0.14 dBFS', peakNum: -0.14, rms: '-19.88 dBFS', rmsNum: -19.88,
    gatePct: '0.0%', domFreq: '463.0 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: false,
    bands7: 'Sub 1.0% | Low 3.5% | Low-Mid 14.6% | Box 47.4% | Mid 24.6% | Upper 8.7% | Air 0.2%',
    forensicSummary: 'Peaked at -0.14 dBFS (+10.01 dB hotter than Main Keys), with 72.0% of energy in 350–2,000 Hz stepping on vocals.',
    preamp: 'Pad/Reduce Preamp Gain by -8 dB immediately (engage -20 dB switch on DI box on Port 12)',
    gate: 'Gate OFF',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 10 ms • Release: 120 ms',
    stageTip: 'Patch Aux Keys into Port 12 → Ch 12 and normalize synth/brass patch volumes during line check.',
    hpf: 140, problemFreq: 463, problemGain: 7.5,
    eq: [
      { freq: 280, q: 1.8, gain: -3.0, desc: 'Trim lower synth body' },
      { freq: 465, q: 2.4, gain: -5.5, desc: 'Cut dominant 463 Hz boxy synth horn buildup' },
      { freq: 1250, q: 2.0, gain: -4.0, desc: 'Carve vocal presence pocket for LV & Tenors' },
      { freq: 7500, q: 0.8, gain: 2.0, desc: 'Smooth top shimmer' }
    ]
  },
  ch22: {
    id: 'ch22', chNum: 13, defaultSnakePort: 13, category: 'BAND',
    name: 'Saxophone — Ch 13', shortName: 'Saxophone (Ch 13)',
    snakeCh: 'Port 13 → Console Ch 13 (Pan L30)',
    peak: '-7.50 dBFS', peakNum: -7.50, rms: '-20.90 dBFS', rmsNum: -20.90,
    gatePct: '35.0%', domFreq: '2,250 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.0% | Low 1.0% | Low-Mid 16.0% | Box 28.0% | Mid 36.0% | Upper 17.0% | Air 2.0%',
    forensicSummary: 'Dedicated Saxophone strip on Port 13 → Console Ch 13; tame 2.25 kHz reed bite so solos sit smoothly.',
    preamp: 'Trim: -2 dB on fortissimo horn blasts • Pan: L30 (opposite Trumpet R30)',
    gate: 'Expander 2:1 • Threshold: -40 dB (reduces drum bleed into bell mic)',
    comp: 'Tube Compressor • Ratio: 4:1 • GR: 4–6 dB on high register solos',
    stageTip: 'Patch Saxophone into Port 13 → Ch 13 and cut 2.25 kHz reed bite.',
    hpf: 130, problemFreq: 2250, problemGain: 7.0,
    eq: [
      { freq: 220, q: 1.4, gain: 2.0, desc: 'Warm brass body' },
      { freq: 560, q: 2.2, gain: -3.0, desc: 'Reduce horn honk' },
      { freq: 2250, q: 2.8, gain: -4.5, desc: 'Tame piercing reed bite' },
      { freq: 9000, q: 0.8, gain: 1.5, desc: 'Breath air' }
    ]
  },
  ch14: {
    id: 'ch14', chNum: 14, defaultSnakePort: 14, category: 'BAND',
    name: 'Trumpet — Ch 14', shortName: 'Trumpet (Ch 14)',
    snakeCh: 'Port 14 → Console Ch 14 (Pan R30)',
    peak: '-6.90 dBFS', peakNum: -6.90, rms: '-20.40 dBFS', rmsNum: -20.40,
    gatePct: '38.0%', domFreq: '1,850 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 0.0% | Low 0.5% | Low-Mid 12.0% | Box 26.0% | Mid 40.0% | Upper 19.5% | Air 2.0%',
    forensicSummary: 'Dedicated Trumpet strip on Port 14 → Console Ch 14; control 1.8–2.8 kHz brass projection to protect vocal clarity.',
    preamp: 'Trim: -4 dB (high SPL brass transients) • Pan: R30 (mirrors Saxophone L30)',
    gate: 'Expander 2:1 • Threshold: -38 dB',
    comp: 'Tube Compressor • Ratio: 4.5:1 • Attack: 10 ms • Release: 90 ms',
    stageTip: 'Patch Trumpet into Port 14 → Ch 14 and position bell 15–20 cm off-axis from dynamic mic.',
    hpf: 140, problemFreq: 1850, problemGain: 6.5,
    eq: [
      { freq: 260, q: 1.4, gain: 2.0, desc: 'Add lower brass warmth' },
      { freq: 680, q: 2.0, gain: -3.0, desc: 'Clear midrange horn boxiness' },
      { freq: 1850, q: 2.6, gain: -4.5, desc: 'Tame aggressive upper-mid brass bite' },
      { freq: 8500, q: 1.0, gain: -2.0, desc: 'Smooth harsh high harmonics' }
    ]
  },
  ch30: {
    id: 'ch30', chNum: 15, defaultSnakePort: 15, category: 'BAND',
    name: 'Loops / Stems — Ch 15', shortName: 'Loops / Stems (Ch 15)',
    snakeCh: 'Port 15 → Console Ch 15 → MIX 1 Subs + Main L/R',
    peak: '-9.00 dBFS', peakNum: -9.00, rms: '-20.50 dBFS', rmsNum: -20.50,
    gatePct: '10.0%', domFreq: '68.0 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Sub 35.0% | Low 42.0% | Low-Mid 14.0% | Box 4.0% | Mid 3.0% | Upper 1.5% | Air 0.5%',
    forensicSummary: 'Backing loops, shaker/percussion stems, and synth sub tracks patched via Port 15 → Console Ch 15.',
    preamp: 'Port 15 → Console Ch 15 (1:1 Direct) • Trim: -3 dB',
    gate: 'Gate OFF',
    comp: 'Standard Compressor • Ratio: 3:1 • Glues loop transients evenly',
    stageTip: 'Patch Loops / Stems DI into Port 15 → Ch 15 and carve 300 Hz so loops never clutter live drums.',
    hpf: 40, problemFreq: 280, problemGain: 5.0,
    eq: [
      { freq: 65, q: 1.4, gain: 2.0, desc: 'Controlled sub-loop warmth' },
      { freq: 280, q: 2.2, gain: -4.0, desc: 'Cut loop low-mid mud' },
      { freq: 1200, q: 1.8, gain: -2.5, desc: 'Keep vocal pocket open' },
      { freq: 8000, q: 0.8, gain: 2.0, desc: 'Crisp shaker/percussion top air' }
    ]
  },
  ch19: {
    id: 'ch19', chNum: 16, defaultSnakePort: 16, category: 'SPEECH',
    name: 'Pastor — Ch 16', shortName: 'Pastor (Ch 16)',
    snakeCh: 'Port 16 → Console Ch 16 (1:1 Direct • 100% Dry)',
    peak: '-8.50 dBFS', peakNum: -8.50, rms: '-20.10 dBFS', rmsNum: -20.10,
    gatePct: '22.0%', domFreq: '260.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.0% | Low 0.5% | Low-Mid 22.0% | Box 31.0% | Mid 32.0% | Upper 13.0% | Air 1.5%',
    forensicSummary: 'Primary Pastor channel on Port 16 → Console Ch 16; ring out 315 Hz room node and keep 100% dry for sermon clarity.',
    preamp: 'Port 16 → Console Ch 16 (1:1 Direct) • Dedicated Speech DCA',
    gate: 'Expander 2:1 • Threshold: -45 dB • Gentle release 300 ms (never chop sermon breath)',
    comp: 'Standard Comp • Ratio: 3:1 • Threshold: -22 dB • Attack: 10 ms • Release: 90 ms',
    stageTip: 'Patch Pastor receiver into Port 16 → Ch 16 and keep zero reverb/delay sends during preaching.',
    hpf: 125, problemFreq: 315, problemGain: 6.0,
    eq: [
      { freq: 190, q: 1.6, gain: -2.5, desc: 'Control chest proximity boom' },
      { freq: 315, q: 2.8, gain: -4.5, desc: 'Ring out primary hall feedback node' },
      { freq: 2500, q: 2.2, gain: -2.0, desc: 'Prevent PA horn harshness on loud preaching' },
      { freq: 6500, q: 1.0, gain: 2.0, desc: 'Crisp consonant diction' }
    ]
  },
  ch18: {
    id: 'ch18', chNum: 18, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 18 • Port 18 Broken)', shortName: 'Ch 18 [Open]',
    snakeCh: 'Port 18 BROKEN → Leave Console Ch 18 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 18 is BROKEN on the AudioLink snake; Console Ch 18 is left Open.',
    forensicSummary: 'Port 18 on the AudioLink snake is broken. Leave Console Ch 18 Open and start BV 1 (Soprano) at Port 22 → Ch 22.',
    preamp: 'Channel Open / Unassigned (Port 18 BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Do not plug mics into broken AudioLink Ports 18–21; patch BV 1–6 into Ports 22–27.',
    hpf: 120, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 18 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 18 Broken' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Start BVs at Ch 22' }
    ]
  },
  ch20: {
    id: 'ch20', chNum: 19, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 19 • Port 19 Broken)', shortName: 'Ch 19 [Open]',
    snakeCh: 'Port 19 BROKEN → Leave Console Ch 19 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 19 is BROKEN on the AudioLink snake; Console Ch 19 is left Open.',
    forensicSummary: 'Port 19 on the AudioLink snake is broken. Leave Console Ch 19 Open.',
    preamp: 'Channel Open / Unassigned (Port 19 BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Keep Port 19 taped over on the AudioLink snake and leave Console Ch 19 Open.',
    hpf: 120, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 19 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 19 Broken' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Start BVs at Ch 22' }
    ]
  },
  ch21: {
    id: 'ch21', chNum: 20, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 20 • Port 20 Broken)', shortName: 'Ch 20 [Open]',
    snakeCh: 'Port 20 BROKEN → Leave Console Ch 20 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 20 is BROKEN on the AudioLink snake; Console Ch 20 is left Open.',
    forensicSummary: 'Port 20 on the AudioLink snake is broken. Leave Console Ch 20 Open.',
    preamp: 'Channel Open / Unassigned (Port 20 BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Keep Port 20 taped over on the AudioLink snake and leave Console Ch 20 Open.',
    hpf: 120, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 20 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 20 Broken' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Start BVs at Ch 22' }
    ]
  },
  ch23: {
    id: 'ch23', chNum: 21, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 21 • Port 21 Broken)', shortName: 'Ch 21 [Open]',
    snakeCh: 'Port 21 BROKEN → Leave Console Ch 21 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 21 is BROKEN on the AudioLink snake; Console Ch 21 is left Open.',
    forensicSummary: 'Port 21 on the AudioLink snake is broken. Leave Console Ch 21 Open.',
    preamp: 'Channel Open / Unassigned (Port 21 BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Keep Port 21 taped over on the AudioLink snake and leave Console Ch 21 Open.',
    hpf: 120, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 21 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 21 Broken' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Start BVs at Ch 22' }
    ]
  },
  bv1: {
    id: 'bv1', name: 'BV 1 (Soprano) — Ch 22', shortName: 'BV 1 Soprano (Ch 22)',
    snakeCh: 'Port 22 → Console Ch 22 → BV DCA + MIX 4',
    peak: '-4.43 dBFS', peakNum: -4.43, rms: '-20.08 dBFS', rmsNum: -20.08,
    gatePct: '4.0%', domFreq: '312.2 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: true,
    bands7: 'Sub 0.6% | Low 1.6% | Low-Mid 38.3% | Box 28.9% | Mid 17.7% | Upper 12.6% | Air 0.2%',
    forensicSummary: 'Gate was closed only 4.0% of the time—standing wide open 96.0% of the service flooding the mix with 312.2 Hz stage wash.',
    preamp: 'Port 22 → Console Ch 22 (1:1 Direct) • Trim: -2 dB (Peak -4.43 dBFS) • Pan: L25',
    gate: 'Expander 3:1 • Threshold: -36 dB • Key Filter: 250 Hz – 4 kHz • Release: 250 ms',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 10 ms • Release: 100 ms',
    stageTip: 'Patch BV 1 (Soprano) into Port 22 → Ch 22 and assign Ch 22–27 to the BV DCA fader.',
    hpf: 135, problemFreq: 312, problemGain: 7.5,
    eq: [
      { freq: 312, q: 2.5, gain: -5.5, desc: 'Cut 312.2 Hz stage wash & proximity mud' },
      { freq: 620, q: 2.2, gain: -3.5, desc: 'Clean boxy honk' },
      { freq: 2800, q: 1.8, gain: -2.0, desc: 'Tuck slightly behind Lead Vocal presence pocket' },
      { freq: 7500, q: 0.8, gain: 2.5, desc: 'Soft harmonic blend air' }
    ]
  },
  ch24: {
    id: 'ch24', chNum: 23, defaultSnakePort: 23, category: 'VOCALS',
    name: 'BV 2 (Soprano) — Ch 23', shortName: 'BV 2 Soprano (Ch 23)',
    snakeCh: 'Port 23 → Console Ch 23 → BV DCA + MIX 4',
    peak: '-8.40 dBFS', peakNum: -8.40, rms: '-23.10 dBFS', rmsNum: -23.10,
    gatePct: '20.0%', domFreq: '330.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.1% | Low 1.0% | Low-Mid 26.0% | Box 33.0% | Mid 25.0% | Upper 13.0% | Air 1.9%',
    forensicSummary: 'Second Soprano harmony channel on Port 23 → Console Ch 23; panned R25 opposite BV 1 (L25).',
    preamp: 'Port 23 → Console Ch 23 (1:1 Direct) • Trim: 0 dB • Pan: R25',
    gate: 'Expander 3:1 • Threshold: -36 dB • Release: 250 ms',
    comp: 'Tube Compressor • Ratio: 3.5:1 • GR: 3 dB',
    stageTip: 'Patch BV 2 (Soprano) into Port 23 → Ch 23 and route to BV DCA & MIX 4 (BV Monitor).',
    hpf: 140, problemFreq: 330, problemGain: 6.0,
    eq: [
      { freq: 220, q: 1.5, gain: -2.0, desc: 'Keep choir low end lean' },
      { freq: 330, q: 2.4, gain: -4.5, desc: 'Cut cumulative mud' },
      { freq: 3000, q: 1.8, gain: -2.5, desc: 'Carve center Lead Vocal space' },
      { freq: 10500, q: 0.8, gain: 2.5, desc: 'Soprano air halo' }
    ]
  },
  ch15: {
    id: 'ch15', chNum: 24, defaultSnakePort: 24, category: 'VOCALS',
    name: 'BV 3 (Alto) — Ch 24', shortName: 'BV 3 Alto (Ch 24)',
    snakeCh: 'Port 24 → Console Ch 24 → BV DCA + MIX 4',
    peak: '-7.80 dBFS', peakNum: -7.80, rms: '-22.40 dBFS', rmsNum: -22.40,
    gatePct: '18.5%', domFreq: '340.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.2% | Low 1.1% | Low-Mid 28.0% | Box 34.0% | Mid 24.0% | Upper 11.5% | Air 1.2%',
    forensicSummary: 'Primary Alto harmony channel on Port 24 → Console Ch 24; cut 340 Hz lower-mid wooliness.',
    preamp: 'Port 24 → Console Ch 24 (1:1 Direct) • Trim: 0 dB • Pan: L35',
    gate: 'Expander 3:1 • Threshold: -36 dB • Release: 250 ms',
    comp: 'Tube Compressor • Threshold: -20 dB • Ratio: 3.5:1 • GR: 3–4 dB',
    stageTip: 'Patch BV 3 (Alto) into Port 24 → Ch 24.',
    hpf: 130, problemFreq: 340, problemGain: 6.5,
    eq: [
      { freq: 210, q: 1.4, gain: -1.5, desc: 'Keep alto chest lean' },
      { freq: 340, q: 2.4, gain: -4.5, desc: 'Cut lower-mid ensemble mud' },
      { freq: 2900, q: 1.8, gain: -2.0, desc: 'Sit behind Lead Vocal pocket' },
      { freq: 9500, q: 0.8, gain: 2.0, desc: 'Smooth choir air blend' }
    ]
  },
  ch25: {
    id: 'ch25', chNum: 25, defaultSnakePort: 25, category: 'VOCALS',
    name: 'BV 4 (Alto) — Ch 25', shortName: 'BV 4 Alto (Ch 25)',
    snakeCh: 'Port 25 → Console Ch 25 → BV DCA + MIX 4',
    peak: '-8.90 dBFS', peakNum: -8.90, rms: '-23.80 dBFS', rmsNum: -23.80,
    gatePct: '21.0%', domFreq: '350.0 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.1% | Low 1.2% | Low-Mid 28.0% | Box 35.0% | Mid 23.0% | Upper 11.5% | Air 1.2%',
    forensicSummary: 'Second Alto harmony channel on Port 25 → Console Ch 25; panned R35 opposite BV 3 (L35).',
    preamp: 'Port 25 → Console Ch 25 (1:1 Direct) • Trim: 0 dB • Pan: R35',
    gate: 'Expander 3:1 • Threshold: -36 dB • Release: 250 ms',
    comp: 'Tube Compressor • Ratio: 3.5:1 • GR: 3 dB',
    stageTip: 'Patch BV 4 (Alto) into Port 25 → Ch 25 for balanced stereo alto imaging.',
    hpf: 135, problemFreq: 350, problemGain: 6.0,
    eq: [
      { freq: 210, q: 1.5, gain: -2.0, desc: 'Control chest buildup' },
      { freq: 350, q: 2.4, gain: -4.5, desc: 'Clean lower-mid wooliness' },
      { freq: 2800, q: 1.8, gain: -2.0, desc: 'Blend behind Lead Vocal' },
      { freq: 9500, q: 0.8, gain: 2.0, desc: 'Top sheen' }
    ]
  },
  bv3: {
    id: 'bv3', name: 'BV 5 (Tenor) — Ch 26', shortName: 'BV 5 Tenor (Ch 26)',
    snakeCh: 'Port 26 → Console Ch 26 → BV DCA + MIX 4',
    peak: '-11.92 dBFS', peakNum: -11.92, rms: '-28.33 dBFS', rmsNum: -28.33,
    gatePct: '9.1%', domFreq: '699.8 Hz', phase: '0° Normal', severity: 'VOCAL', isVocal: true,
    bands7: 'Sub 0.5% | Low 1.2% | Low-Mid 8.2% | Box 45.6% | Mid 36.2% | Upper 7.0% | Air 1.2%',
    forensicSummary: '8.25 dB quieter than Soprano BVs (-28.33 dBFS Active RMS), with 81.8% of energy in 350–2,000 Hz (699.8 Hz throat resonance).',
    preamp: 'Port 26 → Console Ch 26 (1:1 Direct) • Add +6 dB Preamp Gain to match BV 1 • Pan: L15',
    gate: 'Expander 3:1 • Threshold: -38 dB • Release: 250 ms',
    comp: 'Threshold: -22 dB • Ratio: 4:1 • Attack: 12 ms • Release: 110 ms • Makeup: +3.5 dB',
    stageTip: 'Patch BV 5 (Tenor) into Port 26 → Ch 26 and coach Tenor to stay within 2–3 fingers of the grille.',
    hpf: 130, problemFreq: 700, problemGain: 7.0,
    eq: [
      { freq: 240, q: 1.5, gain: 2.0, desc: 'Support Tenor lower chest note weight' },
      { freq: 700, q: 2.6, gain: -5.5, desc: 'Cut dominant 699.8 Hz boxy/nasal throat resonance' },
      { freq: 1400, q: 2.0, gain: -3.0, desc: 'Prevent Tenor from masking Lead Vocal @ 1–2 kHz' },
      { freq: 7000, q: 0.8, gain: 2.5, desc: 'Blend top air with BV group' }
    ]
  },
  bv4: {
    id: 'bv4', name: 'BV 6 (Tenor) — Ch 27', shortName: 'BV 6 Tenor (Ch 27)',
    snakeCh: 'Port 27 → Console Ch 27 → BV DCA + MIX 4',
    peak: '-6.32 dBFS', peakNum: -6.32, rms: '-19.20 dBFS', rmsNum: -19.20,
    gatePct: '13.2%', domFreq: '786.0 Hz', phase: '0° Normal', severity: 'CRITICAL', isVocal: true,
    bands7: 'Sub 0.0% | Low 0.0% | Low-Mid 0.2% | Box 26.8% | Mid 57.1% | Upper 15.0% | Air 0.9%',
    forensicSummary: 'Second Tenor harmony channel on Port 27 → Console Ch 27; verify unique analog input source (no duplicate tap with Ch 17 LV).',
    preamp: 'Port 27 → Console Ch 27 (1:1 Direct) • Pan: R15',
    gate: 'Expander 3:1 • Threshold: -38 dB • Release: 250 ms',
    comp: 'Threshold: -20 dB • Ratio: 4:1 • Attack: 12 ms • Release: 110 ms',
    stageTip: 'Patch BV 6 (Tenor) into Port 27 → Ch 27; if LV ever swaps mics with BV 6, soft-swap Ch 17 and Ch 27 input sources on the Console.',
    hpf: 135, problemFreq: 786, problemGain: 9.0,
    eq: [
      { freq: 240, q: 1.2, gain: 3.0, desc: 'Compensate weak low-mid capsule output' },
      { freq: 786, q: 3.0, gain: -5.5, desc: 'Tame 786.0 Hz capsule resonance spike' },
      { freq: 1300, q: 2.2, gain: -3.5, desc: 'Carve nasal upper-mids' },
      { freq: 7500, q: 0.8, gain: 2.5, desc: 'Add top-end air' }
    ]
  },
  ch26: {
    id: 'ch26', chNum: 28, defaultSnakePort: 28, category: 'SPEECH',
    name: 'Open Spare — Ch 28 (Port 28)', shortName: 'Ch 28 [Open Spare]',
    snakeCh: 'Port 28 (Healthy Open Spare) → Console Ch 28',
    peak: '-12.00 dBFS', peakNum: -12.00, rms: '-26.00 dBFS', rmsNum: -26.00,
    gatePct: '25.0%', domFreq: '300.0 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: true,
    bands7: 'Healthy open spare channel (Port 28 → Ch 28) ready for guest solo, acoustic guitar, or MC mic.',
    forensicSummary: 'Port 28 is the healthy open spare on the AudioLink snake; keep Ch 28 pre-configured with a safe vocal/DI starting curve.',
    preamp: 'Port 28 → Console Ch 28 (1:1 Direct Spare)',
    gate: 'Expander 2:1 • Threshold: -42 dB',
    comp: 'Standard Comp • Ratio: 3.2:1',
    stageTip: 'Use Port 28 → Ch 28 whenever an extra guest mic or instrument is added on stage.',
    hpf: 100, problemFreq: 320, problemGain: 4.0,
    eq: [
      { freq: 200, q: 1.5, gain: -2.0, desc: 'Control proximity boom' },
      { freq: 320, q: 2.2, gain: -3.5, desc: 'Clean low-mid mud' },
      { freq: 2800, q: 1.6, gain: 1.5, desc: 'Clear articulation' },
      { freq: 8000, q: 0.8, gain: 2.0, desc: 'Natural air' }
    ]
  },
  ch27: {
    id: 'ch27', chNum: 29, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 29 • Port 29 Routed to Ch 32)', shortName: 'Ch 29 [Open]',
    snakeCh: 'Port 29 Soft-Patched to Ch 32 (Playback) → Leave Ch 29 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 29 feeds Console Ch 32 (Playback); Console Ch 29 is left Open.',
    forensicSummary: 'Because Ports 30–32 are broken on the AudioLink snake, Port 29 is used for Playback and soft-patched to Console Ch 32, leaving Ch 29 Open.',
    preamp: 'Channel Open / Unassigned',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Control Port 29 Playback on Console Ch 32.',
    hpf: 100, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 29 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 29 → Ch 32' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Use Ch 32 for Playback' }
    ]
  },
  ch29: {
    id: 'ch29', chNum: 30, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 30 • Port 30 Broken)', shortName: 'Ch 30 [Open]',
    snakeCh: 'Port 30 BROKEN → Leave Console Ch 30 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 30 is BROKEN on the AudioLink snake; Console Ch 30 is left Open.',
    forensicSummary: 'Port 30 on the AudioLink snake is broken. Leave Console Ch 30 Open.',
    preamp: 'Channel Open / Unassigned (Port 30 BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Do not plug into broken Port 30 on the AudioLink snake.',
    hpf: 100, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 30 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 30 Broken' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Leave Open' }
    ]
  },
  ch12: {
    id: 'ch12', chNum: 31, defaultSnakePort: null, category: 'SPEECH',
    name: 'Open (Ch 31 • Port 31 Broken)', shortName: 'Ch 31 [Open]',
    snakeCh: 'Port 31 BROKEN → Leave Console Ch 31 Open',
    peak: '-99.0 dBFS', peakNum: -45.0, rms: '-45.0 dBFS', rmsNum: -45.0,
    gatePct: '100.0%', domFreq: 'N/A (Open)', phase: 'Open', severity: 'NORMAL', isVocal: false,
    bands7: 'Port 31 is BROKEN on the AudioLink snake; Console Ch 31 is left Open.',
    forensicSummary: 'Port 31 on the AudioLink snake is broken. Leave Console Ch 31 Open.',
    preamp: 'Channel Open / Unassigned (Port 31 BROKEN)',
    gate: 'Channel Muted / Open',
    comp: 'Bypassed',
    stageTip: 'Do not plug into broken Port 31 on the AudioLink snake.',
    hpf: 100, problemFreq: 500, problemGain: 0.0,
    eq: [
      { freq: 120, q: 1.0, gain: 0.0, desc: 'Channel 31 Open' },
      { freq: 500, q: 1.0, gain: 0.0, desc: 'Port 31 Broken' },
      { freq: 2000, q: 1.0, gain: 0.0, desc: 'Leave Unassigned' },
      { freq: 8000, q: 1.0, gain: 0.0, desc: 'Leave Open' }
    ]
  },
  ch31: {
    id: 'ch31', chNum: 32, defaultSnakePort: 29, category: 'SPEECH',
    name: 'Playback — Ch 32 (Via Port 29)', shortName: 'Playback (Ch 32)',
    snakeCh: 'Port 29 → Soft-Patch to Console Ch 32 (Port 32 BROKEN)',
    peak: '-6.00 dBFS', peakNum: -6.00, rms: '-16.50 dBFS', rmsNum: -16.50,
    gatePct: '0.0%', domFreq: '1,000 Hz', phase: '0° Normal', severity: 'NORMAL', isVocal: false,
    bands7: 'Pre-mastered commercial playback track profile on Port 29 → Console Ch 32.',
    forensicSummary: 'Because Port 32 is broken on the AudioLink snake, plug Playback into Port 29 and soft-patch Analog 29 → Console Ch 32.',
    preamp: 'Digital Patching: Input Source = Analog 29 (Port 29 → Ch 32) • Trim: -6 dB',
    gate: 'Gate OFF',
    comp: 'Limiter Only (-3 dB threshold catch for sudden loud MP3s)',
    stageTip: 'Plug Playback DI into Port 29 on the AudioLink snake and route it to Console Ch 32.',
    hpf: 45, problemFreq: 2500, problemGain: 3.5,
    eq: [
      { freq: 65, q: 1.2, gain: 1.0, desc: 'Warm walk-in sub presence' },
      { freq: 300, q: 1.8, gain: -2.0, desc: 'Reduce hall boom' },
      { freq: 2500, q: 1.8, gain: -2.5, desc: 'Reduce ear fatigue on loud masters' },
      { freq: 10000, q: 0.8, gain: 1.0, desc: 'Smooth top end' }
    ]
  }
};

export const BEFORE_AFTER_DATA = {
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

export const MATRIX_ZONES = [
  { zone: 'Sub-Bass (30 – 80 Hz)', group: 'LOW', owner: 'Kick In/Out Fundamental (50–65 Hz • Ch 1 & Ch 2)', conflict: 'Kick vs. Bass Guitar (Ch 9) + Stage Rumble', fix: `Boost Kick +5.5 dB @ 56 Hz; shelf Bass Guitar -2.5 dB @ 62 Hz; engage 38 Hz LR24 HPF on ${C.dspShort} Sub output (MIX 1 → Out C).` },
  { zone: 'Upper-Bass & Knock (80 – 160 Hz)', group: 'LOW', owner: 'Bass Guitar Fundamental (105–125 Hz • Ch 9) & Floor Tom (88 Hz • Ch 8)', conflict: 'Kick 96.9 Hz knock colliding with Bass 107.7 Hz + inverted phase (-1)', fix: 'Flip Polarity (Ø) on Bass Guitar (Ch 9), Rack Tom 1 (Ch 5), and Floor Tom (Ch 8); cut Kick -7.5 dB @ 98 Hz; set Kick Gate Key Filter to 145 Hz.' },
  { zone: 'Low-Mid Warmth vs. Mud (160 – 350 Hz)', group: 'MID', owner: 'Lead Vocal Chest Warmth (220–260 Hz • Ch 17) & Snare/Tom Body (Ch 3)', conflict: 'Main Keys (Ch 11 @ 312.2 Hz) + BV 1 stage wash (Ch 22) + Floor Tom 204.6 Hz snare bleed', fix: 'Cut Main Keys -6.0 dB @ 315 Hz and BV 1 -5.5 dB @ 312 Hz; boost LV +4.5 dB @ 240 Hz; set Floor Tom Key Filter to 95 Hz.' },
  { zone: 'Boxy Lower-Midrange (350 – 800 Hz)', group: 'MID', owner: 'Snare Crack & Natural Piano/Vocal Transition', conflict: 'Aux Keys (Ch 12 @ 463 Hz), Main Keys, Tenor BVs (Ch 26–27 @ 699.8 Hz), and thin vocal capsules (786 Hz)', fix: 'Cut Aux Keys -5.5 dB @ 465 Hz; cut Tenor BVs -5.5 dB @ 700 Hz; cut LV -4.5 dB @ 786 Hz (Q 3.0).' },
  { zone: 'Core Vocal Midrange (800 – 2,000 Hz)', group: 'HIGH', owner: 'Lead Vocal Note Pitch (Ch 17) & Bass Fret Definition (1.1 kHz • Ch 9)', conflict: 'Nasal vocal belt surges + Trumpet (Ch 14) + Aux Keys brass patches (Ch 12)', fix: 'Cut LV -3.5 dB @ 1.15 kHz; cut Aux Keys -4.0 dB @ 1.25 kHz; cut Trumpet -4.5 dB @ 1.85 kHz; boost Bass +6.5 dB @ 1.1 kHz.' },
  { zone: 'Presence & Intelligibility (2,000 – 5,000 Hz)', group: 'HIGH', owner: 'Lead Vocal Consonants (3–4.5 kHz • Ch 17) & Kick Beater (3.8 kHz • Ch 1)', conflict: 'Electric Guitar (Ch 10 @ 2,508.6 Hz spike) & Saxophone (Ch 13 @ 2.25 kHz) masking lyrics', fix: 'Notch Electric Guitar -7.5 dB @ 2,510 Hz (Q 3.5); cut Saxophone -4.5 dB @ 2.25 kHz; boost Kick Beater +6.5 dB @ 3.8 kHz.' },
  { zone: 'Harmonic Air & Brilliance (5,000 – 15,000 Hz)', group: 'HIGH', owner: 'Lead Vocal Air Shelf (8 kHz+ • Ch 17) & Soprano BV Shimmer (Ch 22–23)', conflict: 'Rack Tom gates leaking harsh cymbal wash while LV lacks air', fix: 'Tighten Tom gates with Key Filters (170 Hz / 140 Hz / 120 Hz); add +3.5 dB high-shelf @ 8 kHz on Lead Vocal (Ch 17).' }
];
