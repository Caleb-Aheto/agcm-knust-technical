/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/reference.js  — tool 6: Reference
   Merged from the v1.14 "Audio Reference", "Frequency Masking" and "Venue Calculators" modules and the
   strategy vault that lived with the calculators:
   • #ref-audio        — diagnostic ledger (search / severity filter) and before/after spectral charts
                         (pref beforeAfterKey). "Load in editor" opens the channel in Channels.
   • #ref-masking      — frequency masking zone cards (pref matrixFilter).
   • #ref-calculators  — acoustic delay / crossover wavelength and BPM / tap-tempo calculators (calcState).
   • #ref-strategies   — built-in + custom strategy vault (customStrategies) and its dialog.
   ========================================================= */
import { html, applyStyleVars, openDialog, closeDialog } from '../../core.js';
import { LIMITS, STRATEGY_CATS, clipText } from '../schema.js';
import { byId, requireFields, resetFields, typedBpm, clampBpm } from '../helpers.js';

const CALC_DEFAULTS = { dist: 3.2, temp: 28, bpm: 76 };

export function createReference(ctx) {
  const { portalState, toast } = ctx;
  let customStrategies = [];
  let matrixFilter = portalState.getPref('matrixFilter', 'ALL');
  let activeBeforeAfterKey = portalState.getPref('beforeAfterKey', 'lv');
  let tapTimes = [];
  let bpm = CALC_DEFAULTS.bpm; // the tempo in use: the field itself may be empty or half typed

  function readState() { customStrategies = portalState.get('customStrategies', []); }
  function readPrefs() {
    matrixFilter = portalState.getPref('matrixFilter', matrixFilter);
    activeBeforeAfterKey = portalState.getPref('beforeAfterKey', activeBeforeAfterKey);
  }

  // ── Audio reference: ledger + before/after ──
  function renderForensicTable() {
    const tbody = byId('forensic-table-body');
    if (!tbody) return;
    const q = (byId('forensic-search')?.value || '').toLowerCase();
    const f = byId('forensic-band-filter')?.value || 'ALL';
    const rows = Object.values(ctx.content.CHANNELS).filter(ch => {
      if (f === 'CRITICAL' && ch.severity !== 'CRITICAL') return false;
      if (f === 'PHASE' && ch.severity !== 'PHASE') return false;
      if (f === 'VOCAL' && !ch.isVocal) return false;
      if (q && !(ch.name.toLowerCase().includes(q) || ch.forensicSummary.toLowerCase().includes(q) || ch.domFreq.toLowerCase().includes(q))) return false;
      return true;
    });
    tbody.innerHTML = html`${rows.map(ch => {
      const badge = ch.severity === 'CRITICAL'
        ? html`<span class="pill-sm soft-danger">CRITICAL</span>`
        : (ch.severity === 'PHASE' ? html`<span class="pill-sm soft-warn">PHASE Ø</span>` : html`<span class="pill-sm soft-ok">VERIFIED</span>`);
      return html`
        <tr class="tabular">
          <td><div class="emph text-main">${ch.shortName}</div><div class="caption-kicked">${badge}</div></td>
          <td class="caption"><div class="emph text-main">Peak: ${ch.peak}</div><div class="text-sec">Active: ${ch.rms}</div></td>
          <td class="caption-strong text-main">${ch.gatePct}</td>
          <td class="caption"><div class="emph tone-blue">${ch.domFreq}</div><div class="text-sec">${ch.phase}</div></td>
          <td class="caption-narrow text-sec">${ch.bands7}</td>
          <td class="cell-note text-sec">${ch.forensicSummary}</td>
          <td><button type="button" data-action="load-channel-editor" data-arg="${ch.id}" class="chip-btn btn-solid nowrap">Load in ${ctx.CFG.consoleShort} Editor →</button></td>
        </tr>
      `;
    })}`;
  }

  function renderBeforeAfterChart(key) {
    const data = ctx.content.BEFORE_AFTER_DATA;
    activeBeforeAfterKey = data[key] ? key : Object.keys(data)[0];
    portalState.setPref('beforeAfterKey', activeBeforeAfterKey);
    const d = data[activeBeforeAfterKey];
    if (!d) return;
    const btnLv = byId('btn-ba-lv'), btnKick = byId('btn-ba-kick');
    if (btnLv && btnKick) {
      btnLv.className = activeBeforeAfterKey === 'lv' ? 'seg-btn-lg is-on' : 'seg-btn-lg btn-subtle';
      btnKick.className = activeBeforeAfterKey === 'kick' ? 'seg-btn-lg is-on' : 'seg-btn-lg btn-subtle';
    }
    const container = byId('chart-before-after');
    if (!container) return;
    container.innerHTML = html`
      <div class="dept-subtle-box ba-caption"><div class="caption-bold text-main">${d.title}</div><div class="caption-kicked text-sec">${d.subtitle}</div></div>
      ${d.bands.map(b => html`
        <div class="stack-1h tabular">
          <div class="meter-caption"><span class="emph-soft text-main">${b.name}</span><span class="emph tone-blue">Raw ${b.before}% → Mastered ${b.after}% (${b.delta})</span></div>
          <div class="grid-2-sm">
            <div class="ba-track"><div class="meter-fill fill-rose-soft" data-pct="${Math.min(100, b.before * 1.3)}"></div></div>
            <div class="ba-track"><div class="meter-fill fill-ok" data-pct="${Math.min(100, b.after * 1.3)}"></div></div>
          </div>
        </div>
      `)}
    `;
    applyStyleVars(container);
  }

  // ── Frequency masking ──
  function renderMatrix() {
    const container = byId('matrix-cards-container');
    if (!container) return;
    const rows = ctx.content.MATRIX_ZONES.filter(z => matrixFilter === 'ALL' || z.group === matrixFilter);
    container.innerHTML = html`${rows.map(z => html`
      <div class="dept-card stack-3">
        <div class="row-between">
          <h3 class="card-title text-main">${z.zone}</h3>
          <span class="pill-sm chip-blue">${z.group} BAND</span>
        </div>
        <div class="dept-subtle-box"><div class="label-caps tone-ok">Dominant Band Owner (Fundamental / Formant)</div><div class="body-strong text-main">${z.owner}</div></div>
        <div class="dept-subtle-box"><div class="label-caps tone-danger">Masking Culprit &amp; Acoustic Overlap</div><div class="body-sm-kicked text-sec">${z.conflict}</div></div>
        <div class="dept-subtle-box accent-left"><div class="label-caps tone-blue">Complementary EQ &amp; Unmasking Fix (${ctx.CFG.consoleShort})</div><div class="body-sm-kicked text-sec">${z.fix}</div></div>
      </div>
    `)}`;
  }
  function filterMatrix(group) {
    matrixFilter = group;
    portalState.setPref('matrixFilter', group);
    document.querySelectorAll('#matrix-band-pills [data-matrix-grp]').forEach(btn => {
      btn.className = btn.getAttribute('data-matrix-grp') === group ? 'chip-btn is-on' : 'chip-btn btn-subtle';
    });
    renderMatrix();
  }

  // ── Calculators ──
  const calcNum = (id, fallback) => {
    const v = parseFloat(byId(id)?.value);
    return Number.isFinite(v) ? v : fallback;
  };
  function saveCalcState() {
    const state = {
      dist: calcNum('calc-dist', CALC_DEFAULTS.dist),
      temp: calcNum('calc-temp', CALC_DEFAULTS.temp),
      xover: calcNum('calc-xover', ctx.rig.pa.dsp.crossoverHz),
      bpm
    };
    portalState.set('calcState', JSON.parse(JSON.stringify(state))); // NaN → null, as in a backup
  }

  function updateAcousticCalc(persist = true) {
    const { rig } = ctx;
    const dist = calcNum('calc-dist', CALC_DEFAULTS.dist);
    const temp = calcNum('calc-temp', CALC_DEFAULTS.temp);
    const xover = calcNum('calc-xover', rig.pa.dsp.crossoverHz);
    const speed = 331.3 + 0.606 * temp;
    const delayMs = (dist / speed) * 1000;
    byId('out-delay-ms').textContent = delayMs.toFixed(2) + ' ms';
    // Samples at the rig's recording / console sample rate (48 kHz on the built-in rig).
    byId('out-delay-smp').textContent = Math.round((delayMs / 1000) * rig.recording.sampleRateHz) + ' smp';
    byId('out-speed').textContent = speed.toFixed(1) + ' m/s';
    byId('out-wavelength').textContent = (speed / Math.max(20, xover)).toFixed(2) + ' m';
    const wlLabel = byId('out-wavelength-label');
    if (wlLabel) wlLabel.textContent = `${Math.round(xover)}Hz Wavelength`;
    if (persist) saveCalcState();
  }

  /* Use a tempo (already in range). The number field is rewritten unless the crew is typing in it. */
  function setBPM(val, { persist = true, typing = false } = {}) {
    bpm = val;
    if (!typing) byId('calc-bpm').value = bpm;
    byId('slider-bpm').value = bpm;
    const q = 60000 / bpm;
    byId('bpm-quarter').textContent = Math.round(q) + ' ms';
    byId('bpm-dotted8').textContent = Math.round(q * 0.75) + ' ms';
    byId('bpm-eighth').textContent = Math.round(q * 0.5) + ' ms';
    byId('bpm-predelay').textContent = Math.round(q / 16) + ' ms';
    byId('bpm-decay').textContent = ((q * 2) / 1000).toFixed(2) + ' s';
    if (persist) saveCalcState();
  }
  function onBPMInput(el) {
    if (el.id !== 'calc-bpm') { setBPM(clampBpm(el.value, bpm)); return; } // the slider
    const typed = typedBpm(el.value);
    if (typed !== null) setBPM(typed, { typing: true });
  }
  // Leaving the field (or Enter): clamp what was typed; an empty field goes back to the tempo in use.
  const commitBPM = el => setBPM(clampBpm(el.value, bpm));

  function restoreCalcState() {
    const saved = portalState.get('calcState', { ...CALC_DEFAULTS, xover: ctx.rig.pa.dsp.crossoverHz });
    const put = (id, v) => { const el = byId(id); if (el) el.value = v; };
    put('calc-dist', typeof saved.dist === 'number' ? saved.dist : CALC_DEFAULTS.dist);
    put('calc-temp', typeof saved.temp === 'number' ? saved.temp : CALC_DEFAULTS.temp);
    put('calc-xover', typeof saved.xover === 'number' ? saved.xover : ctx.rig.pa.dsp.crossoverHz);
    updateAcousticCalc(false);
    setBPM(clampBpm(saved.bpm, CALC_DEFAULTS.bpm), { persist: false });
  }

  // A pause longer than TAP_RESET_MS starts a new count, so a tempo change is never averaged with the old one.
  const TAP_RESET_MS = 2000;
  function tapTempo() {
    const now = performance.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > TAP_RESET_MS) tapTimes = [];
    tapTimes.push(now);
    if (tapTimes.length > 5) tapTimes.shift();
    if (tapTimes.length < 2) return;
    let sum = 0;
    for (let i = 1; i < tapTimes.length; i++) sum += (tapTimes[i] - tapTimes[i - 1]);
    const tapped = Math.round(60000 / (sum / (tapTimes.length - 1)));
    if (tapped >= 45 && tapped <= 210) setBPM(tapped);
  }

  // Quick distance buttons, from the active rig's venues.
  function renderQuickDistances() {
    const qdWrap = byId('calc-quick-distances');
    if (!qdWrap) return;
    qdWrap.innerHTML = html`${ctx.CFG.quickDistances.map(d =>
      html`<button type="button" data-action="quick-distance" data-arg="${d.m}" class="seg-btn-soft btn-subtle">${d.label}</button>`
    )}`;
  }

  // ── Strategy vault ──
  function renderStrategies() {
    const grid = byId('strategy-cards-grid');
    if (!grid) return;
    const cat = byId('strategy-cat-filter')?.value || 'ALL';
    const all = [...ctx.content.DEFAULT_STRATEGIES, ...customStrategies].filter(s => cat === 'ALL' || s.cat === cat);
    grid.innerHTML = html`${all.map(s => html`<div class="dept-card stack-2h"><span class="pill-sm chip-blue">${s.cat}</span><h4 class="item-title text-main">${s.title}</h4><p class="body-sm-relaxed text-sec">${s.body}</p></div>`)}`;
  }
  const STRAT_FIELDS = ['strat-title', 'strat-body'];
  function showStrategyModal(on) {
    const m = byId('modal-strategy');
    if (!on) { closeDialog(m); return; }
    resetFields(STRAT_FIELDS);
    openDialog(m, byId('strat-title'));
  }
  function saveCustomStrategy() {
    if (!requireFields([['strat-title', 'Strategy title'], ['strat-body', 'Settings or protocol']])) return;
    const title = clipText(byId('strat-title').value.trim(), LIMITS.stratTitle);
    const body = clipText(byId('strat-body').value.trim(), LIMITS.stratBody);
    const rawCat = byId('strat-cat').value;
    const cat = STRATEGY_CATS.includes(rawCat) ? rawCat : STRATEGY_CATS[0];
    if (!title || !body) return;
    if (customStrategies.length >= LIMITS.maxStrats) { toast(`Limit reached: ${LIMITS.maxStrats} custom strategies.`); return; }
    customStrategies.push({ id: 'cust_' + Date.now(), cat, title, body });
    portalState.set('customStrategies', customStrategies);
    showStrategyModal(false);
    renderStrategies();
    toast('Added strategy to Vault!');
  }

  return {
    id: 'reference',
    readState, readPrefs,
    renderRig() { renderForensicTable(); renderQuickDistances(); },
    render() {
      filterMatrix(matrixFilter);
      renderBeforeAfterChart(activeBeforeAfterKey);
      restoreCalcState();
      renderStrategies();
    },
    exportState: () => ({ customStrategies }),
    actions: {
      'before-after': renderBeforeAfterChart,
      'load-channel-editor': id => ctx.loadChannelEditor(id),
      'matrix-filter': filterMatrix,
      'quick-distance': m => { byId('calc-dist').value = parseFloat(m); updateAcousticCalc(); },
      'tap-tempo': tapTempo,
      'open-strategy-modal': () => showStrategyModal(true),
      'close-strategy-modal': () => showStrategyModal(false),
      'save-custom-strategy': saveCustomStrategy
    },
    inputActions: {
      'render-forensic-table': renderForensicTable,
      'update-acoustic-calc': () => updateAcousticCalc(),
      'update-bpm-calc': (arg, el) => onBPMInput(el)
    },
    changeActions: {
      'commit-bpm': (arg, el) => commitBPM(el),
      'render-forensic-table': renderForensicTable,
      'render-strategies': renderStrategies
    }
  };
}
