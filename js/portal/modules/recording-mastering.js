/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/recording-mastering.js  — tool 5: Recording & Mastering
   Merged from the v1.14 "Recording & Editing" and "Mixing & Mastering" modules.
   • Recording & Editing (#rec-capture): multitrack disk / bitrate planner (recCalcState), Adobe Audition
     effects-rack inspector (pref auditionPreset) and the recording session checklist (recCheckedItems).
   • Mixing & Mastering (#rec-mastering): master-bus loudness simulator and presets (masteringState).
   ========================================================= */
import { html, rawHTML } from '../../core.js';
import { byId, confirmAction, keepFocus } from '../helpers.js';

const MASTER_PRESETS = {
  streaming: { drive: 4.2, comp: 2.0, width: 112, ceil: -1.0 },
  sermon: { drive: 2.0, comp: 1.5, width: 100, ceil: -1.5 },
  live_dynamic: { drive: 6.5, comp: 3.0, width: 118, ceil: -0.8 }
};

export function createRecordingMastering(ctx) {
  const { portalState, toast } = ctx;
  let recCheckedItems = {};
  let activeAuditionPreset = portalState.getPref('auditionPreset', 'sermon');

  function readState() { recCheckedItems = portalState.get('recCheckedItems', {}); }
  function readPrefs() { activeAuditionPreset = portalState.getPref('auditionPreset', activeAuditionPreset); }

  // ── Recording: disk & bitrate planner ──
  function updateRecordingCalc(persist = true) {
    const { rig } = ctx;
    const trEl = byId('rec-tracks'), minEl = byId('rec-mins'), srEl = byId('rec-sr'), bitEl = byId('rec-bits');
    if (!trEl || !minEl || !srEl || !bitEl) return;

    const tracks = Math.max(1, Math.min(rig.console.channelCount, parseInt(trEl.value || '24', 10) || 1));
    const mins = Math.max(1, Math.min(600, parseFloat(minEl.value || '120')));
    const sr = parseInt(srEl.value, 10) || rig.recording.sampleRateHz;
    const bits = parseInt(bitEl.value || '24', 10);

    const totalBytesPerSec = sr * (bits / 8) * tracks;
    const totalSecs = mins * 60;
    const MB = 1024 * 1024;
    const out = {
      'rec-out-wav-gb': ((totalBytesPerSec * totalSecs) / (MB * 1024)).toFixed(2) + ' GB',
      'rec-out-rate': (totalBytesPerSec / MB).toFixed(2) + ' MB/s',
      'rec-out-mp3-hi': (((320000 / 8) * totalSecs) / MB).toFixed(1) + ' MB',
      'rec-out-mp3-tg': (((96000 / 8) * totalSecs) / MB).toFixed(1) + ' MB'
    };
    Object.entries(out).forEach(([id, v]) => { const el = byId(id); if (el) el.textContent = v; });
    const shown = { tracks, mins, sr, bits };
    if (persist) portalState.set('recCalcState', shown);
    else portalState.get('recCalcState', shown); // nothing saved yet: the defaults on screen are the merge base
  }

  /* Sample-rate choices: the rig's rate (the default) and its alternate rate, plus 48 / 44.1 kHz. */
  function fillSampleRateSelect(sel) {
    const { rig } = ctx;
    const rates = [...new Set([rig.recording.sampleRateHz, rig.recording.altSampleRateHz, 48000, 44100].filter(Boolean))].sort((a, b) => b - a);
    const label = hz => `${(hz / 1000).toFixed(1)} kHz${hz === rig.recording.sampleRateHz ? ' (Rig Default)' : ''}`;
    sel.innerHTML = html`${rates.map(hz => html`<option value="${hz}">${label(hz)}</option>`)}`;
  }

  function restoreRecordingCalc() {
    const { rig } = ctx;
    const saved = portalState.get('recCalcState', null) || {};
    const trEl = byId('rec-tracks'), srEl = byId('rec-sr'), minEl = byId('rec-mins'), bitEl = byId('rec-bits');
    if (trEl) trEl.max = String(rig.console.channelCount);
    if (srEl) fillSampleRateSelect(srEl);
    if (saved.tracks && trEl) trEl.value = saved.tracks;
    if (saved.mins && minEl) minEl.value = saved.mins;
    if (srEl) srEl.value = String(saved.sr && [...srEl.options].some(o => o.value === String(saved.sr)) ? saved.sr : rig.recording.sampleRateHz);
    if (saved.bits && bitEl) bitEl.value = saved.bits;
    updateRecordingCalc(false);
  }

  // ── Recording: Adobe Audition rack inspector ──
  function renderAuditionRackPreset(presetKey) {
    const presets = ctx.content.AUDITION_RACK_PRESETS;
    const key = presets[presetKey] ? presetKey : Object.keys(presets)[0];
    activeAuditionPreset = key;
    portalState.setPref('auditionPreset', key);
    const p = presets[key];
    if (!p) return;

    document.querySelectorAll('[data-aud-btn]').forEach(btn => {
      btn.className = btn.getAttribute('data-aud-btn') === key ? 'seg-btn is-on' : 'seg-btn btn-subtle';
    });

    const container = byId('audition-rack-container');
    if (!container) return;
    container.innerHTML = html`
      <div class="dept-subtle-box bar">
        <div>
          <div class="heading-xs text-main">${p.title}</div>
          <div class="caption-kicked text-sec">${p.subtitle}</div>
        </div>
        <div class="cluster tabular">
          <span class="blueprint-pill chip-blue">Target: ${p.targetLufs}</span>
          <span class="blueprint-pill chip-ok">Ceiling: ${p.truePeak}</span>
        </div>
      </div>
      <div class="stack-2">
        ${p.slots.map(s => html`
          <div class="dept-subtle-box resp-bar-sm">
            <div>
              <div class="caption-heavy tone-blue">${s.slot}</div>
              <div class="caption-bold-kicked text-main">${s.setting}</div>
            </div>
            <div class="caption-narrow text-sec slot-purpose">${s.purpose}</div>
          </div>
        `)}
      </div>
    `;
  }

  // ── Recording: session checklist ──
  function renderRecordingChecklist() {
    const container = byId('rec-checklist-container');
    if (!container) return;
    const list = ctx.content.RECORDING_CHECKLIST;
    const done = list.filter(it => recCheckedItems[it.id]).length;
    const pct = list.length ? Math.round((done / list.length) * 100) : 0;
    const txtEl = byId('rec-checklist-progress-text'), barEl = byId('rec-checklist-progress-bar');
    if (txtEl) txtEl.textContent = `${done} / ${list.length} Recording & Editing Steps Completed (${pct}%)`;
    if (barEl) barEl.style.setProperty('--pct', pct + '%');

    keepFocus(container, () => { container.innerHTML = html`${list.map(it => {
      const isDone = !!recCheckedItems[it.id];
      return html`
        <label class="check-item ${isDone ? 'check-item--done' : 'check-item--todo'}">
          <input type="checkbox" ${isDone ? rawHTML('checked') : ''} data-change-action="toggle-rec-check" data-arg="${it.id}" class="check-box" />
          <div class="body-fluid-relaxed ${isDone ? 'is-done-text text-mut' : 'text-main'}">
            <span class="step-label tone-blue">${it.phase}</span>
            ${it.text}
          </div>
        </label>
      `;
    })}`; });
  }

  function askResetRecordingChecklist() {
    const n = Object.values(recCheckedItems).filter(Boolean).length;
    if (!n) { toast('Nothing to reset: no recording steps are ticked.'); return; }
    confirmAction({
      title: 'Reset the recording checklist?',
      body: `${n} ticked step${n === 1 ? '' : 's'} will be cleared. This cannot be undone.`,
      label: 'Reset Recording Checks',
      onConfirm: () => { recCheckedItems = {}; portalState.set('recCheckedItems', recCheckedItems); renderRecordingChecklist(); toast('Recording & Editing checklist reset'); }
    });
  }

  // ── Mastering: master-bus loudness simulator ──
  const masterEls = () => ({ drive: byId('slider-mast-drive'), comp: byId('slider-mast-comp'), width: byId('slider-mast-width'), ceil: byId('slider-mast-ceiling') });

  function updateMasteringSim(persist = true) {
    const els = masterEls();
    if (!els.drive || !els.comp || !els.width || !els.ceil) return;
    const drive = parseFloat(els.drive.value);
    const comp = parseFloat(els.comp.value);
    const width = parseInt(els.width.value, 10);
    const ceil = parseFloat(els.ceil.value);

    byId('lbl-mast-drive').textContent = (drive >= 0 ? '+' : '') + drive.toFixed(1) + ' dB';
    byId('lbl-mast-comp').textContent = comp.toFixed(1) + ':1 ' + (comp <= 2.5 ? '(Glue)' : '(Dense)');
    byId('lbl-mast-width').textContent = width + '%';
    byId('lbl-mast-ceiling').textContent = ceil.toFixed(1) + ' dBTP';

    const gr = -Math.min(6.5, Math.max(0.5, (drive + 6) * 0.18 * (comp / 2)));
    const lufs = Math.min(-6.5, Math.max(-22.0, -17.5 + drive + (gr * 0.35)));
    byId('mast-lufs-readout').textContent = lufs.toFixed(1) + ' LUFS';
    byId('mast-gr-readout').textContent = gr.toFixed(1) + ' dB';
    byId('mast-tp-readout').textContent = ceil.toFixed(1) + ' dBTP';

    const pct = Math.min(98, Math.max(18, Math.round(((lufs + 24) / 18) * 100)));
    byId('mast-meter-fill')?.style.setProperty('--pct', pct + '%');

    const shown = { drive, comp, width, ceil };
    if (persist) portalState.set('masteringState', shown);
    else portalState.get('masteringState', shown); // nothing saved yet: the defaults on screen are the merge base
    const verdict = byId('mast-profile-verdict');
    if (verdict) {
      if (lufs > -10.5) {
        verdict.textContent = 'Hot / Competitive Loudness — watch for transient squashing on drums.';
        verdict.className = 'emph tone-warn';
      } else if (lufs >= -15.0) {
        verdict.textContent = 'Optimal Streaming & Broadcast Sweet Spot (-14 to -12 LUFS) with clean punch.';
        verdict.className = 'emph tone-ok';
      } else {
        verdict.textContent = 'Wide Dynamic / Sermon Broadcast Headroom (-16 LUFS range).';
        verdict.className = 'emph tone-blue';
      }
    }
  }

  function restoreMasteringSim() {
    const saved = portalState.get('masteringState', null);
    if (saved) {
      const els = masterEls();
      Object.entries(els).forEach(([k, el]) => { if (el && typeof saved[k] === 'number') el.value = saved[k]; });
    }
    updateMasteringSim(false);
  }

  function applyMasteringPreset(mode) {
    const p = MASTER_PRESETS[mode] || MASTER_PRESETS.live_dynamic;
    const els = masterEls();
    if (!els.drive) return;
    Object.entries(els).forEach(([k, el]) => { if (el) el.value = p[k]; });
    updateMasteringSim();
    toast('Loaded ' + String(mode).replaceAll('_', ' ') + ' mastering chain preset');
  }

  return {
    id: 'recording',
    readState, readPrefs,
    renderRig: restoreRecordingCalc, // track limit and sample rates follow the rig
    render() {
      renderAuditionRackPreset(activeAuditionPreset);
      renderRecordingChecklist();
      restoreMasteringSim();
      restoreRecordingCalc();
    },
    exportState: () => ({ recCheckedItems }),
    actions: {
      'audition-preset': renderAuditionRackPreset,
      'reset-rec-checklist': askResetRecordingChecklist,
      'mastering-preset': applyMasteringPreset
    },
    inputActions: {
      'update-mastering-sim': () => updateMasteringSim(),
      'update-rec-calc': () => updateRecordingCalc()
    },
    changeActions: {
      'toggle-rec-check': id => { recCheckedItems[id] = !recCheckedItems[id]; portalState.set('recCheckedItems', recCheckedItems); renderRecordingChecklist(); },
      'update-rec-calc': () => updateRecordingCalc()
    }
  };
}
