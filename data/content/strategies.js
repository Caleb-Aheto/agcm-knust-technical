/* =========================================================
   AGCM - KNUST Audio Portal content — mix strategies and Adobe Audition rack presets
   Written as templates: every rig number or name is a {token} (js/rig/tokens.js) resolved against the
   rig, never a literal. TEMPLATES holds the raw text; the named exports are resolved for the built-in
   rig (data/hardware.js → DEFAULT_RIG), which is what the portal reads today. buildContent(rig)
   resolves them for any rig.
   ========================================================= */
import { DEFAULT_RIG } from '../hardware.js';
import { resolveContent } from '../../js/rig/tokens.js';

const DEFAULT_STRATEGIES_TEMPLATE = [
  { id: 's1', cat: 'VOCALS', title: 'Vocal Mic Swap Prevention & 5-Sec Console Recovery', body: 'Patch Pastor on Port {port:pastor} (Ch {ch:pastor}), Lead Vocal on Port {port:lead-vocal} (Ch {ch:lead-vocal}), and BVs 1–6 on Ports {port:bv1..bv6} (Ch {ch:bv1..bv6}). If singers ever swap mics mid-service, open Console Digital Patching and swap Ch {ch:lead-vocal} to the Analog Port in the Lead Singer’s hand.' },
  { id: 's2', cat: 'LOWEND', title: 'Kick 96.9 Hz Knock vs. Bass 107.7 Hz Phase Alignment', body: 'Flip Polarity (Ø) on Bass Guitar (Ch {ch:bass}), Rack Tom 1 (Ch {ch:tom1}), Snare Bottom (Ch {ch:snare-bottom}), and Floor Tom (Ch {ch:floor-tom}). Cut Kick -7.5 dB @ 98 Hz, boost Kick +5.5 dB @ 56 Hz, and enable Kick Gate Key Filter @ 145 Hz.' },
  { id: 's3', cat: 'VOCALS', title: 'Rescuing a Thin/Budget Handheld Capsule Live', body: 'Lower HPF to 80 Hz, boost +4.5 dB @ 240 Hz (warmth), notch -4.5 dB @ 786 Hz (Q 3.0), cut -3.5 dB @ 1.15 kHz, and add +3.5 dB shelf @ 8 kHz.' },
  { id: 's4', cat: 'LOWEND', title: 'Floor Tom Snare Bleed Elimination (Ch {ch:floor-tom})', body: 'Turn ON the Console Gate Key Filter tuned to 95 Hz (Q 3.0) and notch -6.5 dB @ 205 Hz so Snare hits cannot open the Floor Tom mic.' },
  { id: 's5', cat: 'ROUTING', title: 'Main Keys (Ch {ch:keys-main}) vs. Aux Keys (Ch {ch:keys-aux}) & Guitar 2.51 kHz Spike (Ch {ch:guitar})', body: 'Gain-match Main Keys & Aux Keys. Cut Main Keys @ 315 Hz (-6 dB) and Aux Keys @ 465 Hz (-5.5 dB). On Electric Guitar (Ch {ch:guitar}), notch -7.5 dB @ 2,510 Hz (Q 3.5).' },
  { id: 's6', cat: 'ROUTING', title: 'Master Output Bus Architecture ({bus:all} → {rig:stagebox.brand} {out:all})', body: 'Route {bus:subs} → Out {out:subs} (Subs), {bus:open} → Open, {bus:band-mon} → Out {out:band-mon} (Band Monitor), {bus:bv-mon} → Out {out:bv-mon} (BV Monitor), {bus:main-l} → Out {out:main-l} (Main L), {bus:main-r} → Out {out:main-r} (Main R), {bus:delay-l} → Out {out:delay-l} (Delay L), {bus:delay-r} → Out {out:delay-r} (Delay R), and Out {out:fills} → Front Fills / IEMs.' }
];

const AUDITION_RACK_PRESETS_TEMPLATE = {
  sermon: {
    title: 'Dunamis Pod Sermon Broadcast Chain (-16 LUFS • Ch {ch:pastor} Pastor)',
    subtitle: 'Optimized in Adobe Audition for Pastor wireless/pulpit speech clarity, room de-reverb, and consistent mobile playback.',
    targetLufs: '-16.0 LUFS',
    truePeak: '-1.5 dBTP',
    exportFmt: '320 kbps MP3 (Spotify) + 96 kbps Mono MP3 (Telegram)',
    slots: [
      { slot: 'Slot 1 • FFT Filter / HPF', setting: 'High-Pass @ 85 Hz (24 dB/oct Lin-Phase)', purpose: 'Strips podium thumps, HVAC rumble, and plosive sub energy.' },
      { slot: 'Slot 2 • Adaptive Noise Reduction & DeReverb', setting: 'Noise Reduction 40% (6–8 dB) • DeReverb 25%', purpose: 'Removes wireless RF hiss and {rig:venues.primary} tail slapback.' },
      { slot: 'Slot 3 • Parametric Equalizer', setting: '-4.0 dB @ 315 Hz (Q 2.5) • -2.5 dB @ 786 Hz • +2.0 dB @ 5.8 kHz', purpose: 'Cuts hall boom and nasal honk while restoring crisp consonant diction.' },
      { slot: 'Slot 4 • Single-Band / Tube Compressor + DeEsser', setting: 'Thresh -20 dB • Ratio 3.2:1 • Atk 12 ms • Rel 100 ms • DeEsser @ 6.5 kHz', purpose: 'Levels quiet teaching moments with passionate preaching peaks.' },
      { slot: 'Slot 5 • Hard Limiter (True Peak)', setting: 'Max Amplitude -1.5 dBTP • Input Boost +3.5 dB • Lookahead 7 ms', purpose: 'Locks integrated loudness at -16 LUFS with zero AAC/MP3 clipping.' }
    ]
  },
  worship: {
    title: 'Full Band Live Worship Multitrack Master (-14 LUFS • Stereo)',
    subtitle: 'Adobe Audition Multitrack mixbus chain for 24-stem live worship recordings from {rig:recording.app}.',
    targetLufs: '-14.0 LUFS',
    truePeak: '-1.0 dBTP',
    exportFmt: '{rig:recording.bitDepth}-Bit / {rig:recording.sampleRateKhz} kHz WAV Master + 320 kbps CBR MP3',
    slots: [
      { slot: 'Slot 1 • Phase & Polarity Alignment', setting: 'Invert Ø on Snare Btm (Ch {ch:snare-bottom}), Rack Tom 1 (Ch {ch:tom1}), Floor Tom (Ch {ch:floor-tom}) & Bass (Ch {ch:bass})', purpose: 'Restores tight low-end punch between Kick Drum and Bass Guitar.' },
      { slot: 'Slot 2 • Parametric Equalizer (Mixbus)', setting: 'HPF 30 Hz (24 dB/oct) • -2.0 dB @ 320 Hz (Q 1.8) • +1.5 dB Shelf @ 10 kHz', purpose: 'Clears cumulative low-mid mud and adds open top-end air.' },
      { slot: 'Slot 3 • Multiband Compressor', setting: 'Low (<120Hz) 3:1 • Low-Mid (120–800Hz) 2.5:1 • High-Mid (800–5kHz) 2:1', purpose: 'Pins sub-bass weight and controls vocal/keys midrange build-up.' },
      { slot: 'Slot 4 • Stereo Imagery / Mid-Side', setting: '100% Mono below 140 Hz • +112% Stereo Width above 1.5 kHz', purpose: 'Centers Kick/Bass/LV while widening choir harmonies (Ch {ch:bv1..bv6}) and keys.' },
      { slot: 'Slot 5 • Hard Limiter (Broadcast Master)', setting: 'Max Amplitude -1.0 dBTP • Target -14.0 LUFS Integrated', purpose: 'Meets Spotify, Apple Music, and YouTube normalization standards.' }
    ]
  },
  debleed: {
    title: 'Idle Backing Vocal (Ch {ch:bv1..bv6}) & Tom Gate De-Bleed Workflow',
    subtitle: 'Eliminates 312 Hz stage wash from open BV mics and 204 Hz snare bleed from Floor/Rack Tom stems in Adobe Audition.',
    targetLufs: '-18.0 dBFS Stem',
    truePeak: '-6.0 dBFS Stem',
    exportFmt: 'Cleaned 24-Bit WAV Stems (Pre-Mixbus)',
    slots: [
      { slot: 'Step 1 • Diagnostics → Delete Silence', setting: 'Signal Below -38 dB for >180 ms • Mute/Strip with 15 ms Crossfades', purpose: 'Silences BV 1–6 stems (Ch {ch:bv1..bv6}) during spoken prayer, announcements, and solos.' },
      { slot: 'Step 2 • Spectral Frequency Display (Shift+D)', setting: 'Lasso & Attenuate 786 Hz / 2.51 kHz feedback rings by -8 dB', purpose: 'Surgically removes localized mic squeals or stage clicks without dulling vocals.' },
      { slot: 'Step 3 • Dynamics Processing (Expander)', setting: '3:1 Expander below -36 dB • Release 250 ms', purpose: 'Smoothly tapers room decay between vocal harmony lines.' },
      { slot: 'Step 4 • Drum Stem Key-Filter Gate', setting: 'Bandpass Key 90–150 Hz on Floor Tom (Ch {ch:floor-tom}) • Notch -6.5 dB @ 205 Hz', purpose: 'Prevents snare drum bleed from opening tom tracks.' },
      { slot: 'Step 5 • Manual Clip Gain Envelope', setting: 'Boost Tenors (Ch {ch:bv5..bv6}) +6 dB • Trim Aux Keys (Ch {ch:keys-aux}) brass spikes -8 dB', purpose: 'Balances raw stem levels before hitting any compressor.' }
    ]
  },
  declip: {
    title: 'Clipped Preamp & Swapped Capsule Rescue Protocol',
    subtitle: 'Restores 0.00 dBFS flat-topped drum/keys stems and thin swapped vocal capsules in Adobe Audition.',
    targetLufs: '-15.0 LUFS',
    truePeak: '-1.0 dBTP',
    exportFmt: 'Restored 24-Bit WAV Stem',
    slots: [
      { slot: 'Step 1 • Pre-Process Clip Gain', setting: 'Pull Clip Gain down -6.0 dB before running DeClipper', purpose: 'Creates headroom for reconstructed waveform peaks above 0.00 dBFS.' },
      { slot: 'Step 2 • Diagnostics → DeClipper', setting: 'Cubic Spline Interpolation • Tolerance 1% • Auto-Gain ON', purpose: 'Rebuilds clipped Kick In (Ch {ch:kick-in}) and hot Aux Keys (Ch {ch:keys-aux}) transient peaks.' },
      { slot: 'Step 3 • Capsule Restoration EQ', setting: '+4.5 dB @ 240 Hz (Q 1.0) • -4.5 dB @ 786 Hz (Q 3.0) • -3.5 dB @ 1.15 kHz', purpose: 'Restores chest warmth and removes nasal honk if LV sang on a BV capsule.' },
      { slot: 'Step 4 • Dynamic Harmonic Exciter / Air', setting: 'High-Shelf +3.5 dB @ 8.0 kHz + Tube Saturation 8%', purpose: 'Restores top-end sheen lost on budget handheld capsules.' },
      { slot: 'Step 5 • True-Peak Safety Catch', setting: 'Hard Limiter Ceiling -1.0 dBTP', purpose: 'Guarantees zero reconstructed peaks exceed digital full scale.' }
    ]
  }
};

export const TEMPLATES = { DEFAULT_STRATEGIES: DEFAULT_STRATEGIES_TEMPLATE, AUDITION_RACK_PRESETS: AUDITION_RACK_PRESETS_TEMPLATE };

export function buildContent(rig) {
  return {
    DEFAULT_STRATEGIES: resolveContent('data/content/strategies.js', DEFAULT_STRATEGIES_TEMPLATE, rig),
    AUDITION_RACK_PRESETS: resolveContent('data/content/strategies.js', AUDITION_RACK_PRESETS_TEMPLATE, rig)
  };
}

export const { DEFAULT_STRATEGIES, AUDITION_RACK_PRESETS } = buildContent(DEFAULT_RIG);
