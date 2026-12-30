/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/channels.js  — tool 3: Channels
   Channel strip vault for every channel of the ACTIVE rig: group filter, channel selector, preamp /
   gate / comp notes, the interactive parametric EQ canvas (band count = rig.console.eqBands) with
   per-channel saved overrides (channelEqOverrides), and the measured reference levels (active RMS
   vs. true peak) of the reference recording.
   ========================================================= */
import { html, applyStyleVars } from '../../core.js';
import { pad2, formatFreqLabel, byId } from '../helpers.js';

// Band card / node colours, cycled when a console has more bands than colours.
const BAND_TONES = [
  { card: 'accent-top-ok', label: 'tone-ok', stroke: '#10b981', fill: 'rgba(16,185,129,0.16)' },
  { card: 'accent-top-warn', label: 'tone-warn', stroke: '#f59e0b', fill: 'rgba(245,158,11,0.16)' },
  { card: 'accent-top-purple', label: 'tone-purple', stroke: '#a855f7', fill: 'rgba(168,85,247,0.16)' },
  { card: 'accent-blue', label: 'tone-sky', stroke: '#38bdf8', fill: 'rgba(56,189,248,0.16)' }
];
const bandTone = idx => BAND_TONES[idx % BAND_TONES.length];
// Frequency slider range per band: the classic 4-band split, or log-spaced overlapping ranges.
function bandFreqRange(idx, n) {
  if (n === 4) return [[20, 1200, 1], [60, 5000, 1], [200, 12000, 5], [1000, 20000, 10]][idx];
  const at = t => 20 * Math.pow(1000, Math.max(0, Math.min(1, t)));
  const lo = Math.round(at((idx - 0.75) / n)), hi = Math.round(at((idx + 1.75) / n));
  return [lo, hi, hi > 5000 ? 10 : 1];
}
// Default centre frequency for a band the rig's EQ preset does not define (log-spaced).
const defaultBandFreq = (idx, n) => Math.round(20 * Math.pow(1000, (idx + 0.5) / n));

export function createChannels(ctx) {
  const { portalState, toast } = ctx;
  let channelEqOverrides = {};
  let currentChannelId = portalState.getPref('activeChannel', 'lv');
  let showProblemGhost = portalState.getPref('eqGhost', true);
  let channelGroupFilter = 'ALL';

  const eqBandCount = () => ctx.rig.console.eqBands;

  function readState() { channelEqOverrides = portalState.get('channelEqOverrides', {}); }
  function readPrefs() {
    currentChannelId = portalState.getPref('activeChannel', currentChannelId);
    showProblemGhost = portalState.getPref('eqGhost', showProblemGhost);
  }

  /* Channel-strip info by channel key: the EQ guide's entry for this rig, or a plain entry built from
     the rig's channel (a channel the guides do not cover). null for a key the rig does not have. */
  function channelInfo(key) {
    const { rig, content } = ctx;
    const c = rig.channels.find(x => x.key === key);
    if (!c) return null;
    if (content.CHANNELS[key]) return content.CHANNELS[key];
    const eq = rig.eqPresets[key];
    return {
      id: key,
      name: `${c.name} — Ch ${pad2(c.ch)}`,
      shortName: `${c.name} (Ch ${pad2(c.ch)})`,
      snakeCh: c.port != null ? `Port ${c.port} → Console Ch ${c.ch}` : `Console Ch ${c.ch} (no stagebox port)`,
      forensicSummary: 'No reference measurements for this channel yet.',
      peak: '—', rms: '—', gatePct: '—', domFreq: '—',
      preamp: `${c.mic} • Polarity: ${c.pol}`,
      gate: `Gate / key filter: ${c.gateKey}`,
      comp: '—',
      stageTip: `Routing: ${c.bus}`,
      hpf: eq ? eq.hpf : (parseFloat(c.hpf) || 80),
      problemFreq: eq ? eq.problemFreq : 0,
      problemGain: eq ? eq.problemGain : 0,
      eq: eq ? eq.eq : []
    };
  }
  /* The channel's preset bands, exactly rig.console.eqBands long (flat bands fill any gap). */
  function channelBands(info) {
    const n = eqBandCount();
    return Array.from({ length: n }, (_, idx) => info.eq[idx] || { freq: defaultBandFreq(idx, n), q: 1.0, gain: 0, desc: '' });
  }

  function filterChannelButtons(grp) {
    const { rig } = ctx;
    channelGroupFilter = grp === 'ALL' || rig.channelGroups.some(g => g.id === grp) ? grp : 'ALL';
    document.querySelectorAll('#channel-group-filter [data-action="filter-channels"]').forEach(b => {
      const on = b.getAttribute('data-arg') === channelGroupFilter;
      b.className = on ? 'seg-btn is-on' : 'seg-btn btn-subtle';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('#channel-selector-bar .ch-btn').forEach(btn => {
      btn.hidden = !(channelGroupFilter === 'ALL' || btn.getAttribute('data-grp') === channelGroupFilter);
    });
  }

  /* Group filter pills: "All N Channels" + one per rig channel group, with its channel ranges. */
  function renderChannelGroupFilter() {
    const { rig } = ctx;
    const wrap = byId('channel-group-filter');
    if (!wrap) return;
    if (channelGroupFilter !== 'ALL' && !rig.channelGroups.some(g => g.id === channelGroupFilter)) channelGroupFilter = 'ALL';
    wrap.querySelectorAll('[data-action="filter-channels"]').forEach(b => b.remove());
    wrap.insertAdjacentHTML('beforeend', String(html`<button type="button" data-action="filter-channels" data-arg="ALL" class="seg-btn btn-subtle">All ${rig.console.channelCount} Channels</button>${rig.channelGroups.map(g => html`<button type="button" data-action="filter-channels" data-arg="${g.id}" class="seg-btn btn-subtle">${g.label} (Ch ${g.rangeText})</button>`)}`));
    filterChannelButtons(channelGroupFilter);
  }

  /* One button per rig channel (data-arg = the channel key the EQ guides and saved EQ edits use). */
  function renderChannelSelector() {
    const { rig } = ctx;
    const bar = byId('channel-selector-bar');
    if (!bar) return;
    const groupOf = new Map(rig.channelGroups.flatMap(g => g.channels.map(n => [n, g.id])));
    bar.innerHTML = html`${rig.channels.map(c => html`<button type="button" data-grp="${groupOf.get(c.ch)}" data-action="select-channel" data-arg="${c.key}" aria-pressed="false" class="ch-btn">Ch ${pad2(c.ch)} • ${c.name}${/Ø ON/.test(c.pol) ? ' (Ø)' : ''}</button>`)}`;
    filterChannelButtons(channelGroupFilter);
  }

  /* One EQ card per band of the rig's console (ids lbl-bN-*, val-bN-*, slider-bN*). */
  function renderEqBandRack() {
    const rack = byId('eq-band-rack');
    if (!rack) return;
    const n = eqBandCount();
    rack.innerHTML = html`${Array.from({ length: n }, (_, idx) => {
      const b = idx + 1, t = bandTone(idx), [lo, hi, step] = bandFreqRange(idx, n);
      return html`
        <div class="dept-subtle-box accent-top ${t.card} stack-2h">
          <div class="meter-head">
            <span id="lbl-b${b}-freq" class="${t.label}">Band ${b}</span>
            <span id="lbl-b${b}-gain" class="text-main"></span>
          </div>
          <p id="lbl-b${b}-desc" class="band-desc text-mut"></p>
          <div class="eq-param-stack">
            <div class="eq-param-col">
              <span class="eq-param-lbl"><span>Gain</span><b id="val-b${b}-gain"></b></span>
              <input id="slider-b${b}" type="range" min="-15" max="15" step="0.5" value="0" aria-label="Band ${b} Gain" data-input-action="eq-slider-change" />
            </div>
            <div class="eq-param-col">
              <span class="eq-param-lbl"><span>Frequency</span><b id="val-b${b}-freq"></b></span>
              <input id="slider-b${b}-freq" type="range" min="${lo}" max="${hi}" step="${step}" value="${defaultBandFreq(idx, n)}" aria-label="Band ${b} Frequency" data-input-action="eq-slider-change" />
            </div>
            <div class="eq-param-col">
              <span class="eq-param-lbl"><span>Q / Width</span><b id="val-b${b}-q"></b></span>
              <input id="slider-b${b}-q" type="range" min="0.3" max="10" step="0.1" value="1.0" aria-label="Band ${b} Q Width" data-input-action="eq-slider-change" />
            </div>
          </div>
        </div>
      `;
    })}`;
  }

  /* Reference levels: active RMS vs true peak of every measured stem of the reference recording. */
  function renderReferenceLevels() {
    const container = byId('chart-forensic-stems');
    if (!container) return;
    container.innerHTML = html`${Object.values(ctx.content.CHANNELS).map(ch => {
      const rmsPct = Math.max(8, Math.min(100, ((ch.rmsNum + 45) / 45) * 100));
      const peakPct = Math.max(10, Math.min(100, ((ch.peakNum + 45) / 45) * 100));
      const barColor = ch.severity === 'CRITICAL' ? 'fill-blue' : (ch.severity === 'PHASE' ? 'fill-amber' : 'fill-ok');
      return html`
        <div class="stack-1 tabular">
          <div class="meter-caption"><span class="emph text-main">${ch.shortName}</span><span class="text-mut">RMS ${ch.rms} • Peak ${ch.peak}</span></div>
          <div class="meter-track">
            <div class="meter-fill ${barColor}" data-pct="${rmsPct.toFixed(1)}"></div>
            <div class="meter-peak" data-pct="${peakPct.toFixed(1)}"></div>
          </div>
        </div>
      `;
    })}`;
    applyStyleVars(container);
  }

  function syncBandLabelsAndSliders(n, freq, gain, q, desc) {
    const gStr = (gain >= 0 ? '+' : '') + Number(gain).toFixed(1) + ' dB';
    const qStr = Number(q).toFixed(1);
    const set = (id, txt) => { const el = byId(id); if (el) el.textContent = txt; };
    set(`lbl-b${n}-freq`, `Band ${n}: ${Math.round(freq)} Hz (Q ${qStr})`);
    set(`lbl-b${n}-gain`, gStr);
    if (desc !== undefined) set(`lbl-b${n}-desc`, desc);
    set(`val-b${n}-gain`, gStr);
    set(`val-b${n}-freq`, formatFreqLabel(freq));
    set(`val-b${n}-q`, qStr);

    const slGain = byId(`slider-b${n}`);
    const slFreq = byId(`slider-b${n}-freq`);
    const slQ = byId(`slider-b${n}-q`);
    if (slGain) slGain.value = gain;
    if (slFreq) {
      if (freq < parseFloat(slFreq.min)) slFreq.min = Math.max(20, Math.floor(freq));
      if (freq > parseFloat(slFreq.max)) slFreq.max = Math.min(20000, Math.ceil(freq));
      slFreq.value = Math.round(freq);
    }
    if (slQ) slQ.value = q;
  }

  function getActiveBandParams(ch) {
    return channelBands(ch).map((def, idx) => {
      const n = idx + 1;
      const slG = byId(`slider-b${n}`), slF = byId(`slider-b${n}-freq`), slQ = byId(`slider-b${n}-q`);
      return {
        freq: slF ? parseFloat(slF.value) : def.freq,
        gain: slG ? parseFloat(slG.value) : def.gain,
        q: slQ ? parseFloat(slQ.value) : def.q,
        desc: def.desc
      };
    });
  }

  const ghostLabel = () => 'Show Raw Problem Peak: ' + (showProblemGhost ? 'ON' : 'OFF');

  function selectChannel(id) {
    const { rig } = ctx;
    // A key this rig does not have (a saved pref from another rig) falls back to the first channel.
    if (!channelInfo(id)) id = rig.channels.some(c => c.key === currentChannelId) ? currentChannelId : rig.channels[0].key;
    currentChannelId = id;
    portalState.setPref('activeChannel', id);
    const ch = channelInfo(id);
    const ov = channelEqOverrides[id] || null;
    document.querySelectorAll('#channel-selector-bar .ch-btn').forEach(btn => {
      const on = btn.getAttribute('data-arg') === id;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const text = { 'selected-channel-badge': ch.shortName, 'ch-title': ch.name, 'ch-routing-badge': ch.snakeCh,
      'ch-forensic-summary': ch.forensicSummary, 'ch-stat-peak': ch.peak, 'ch-stat-rms': ch.rms, 'ch-stat-gate': ch.gatePct,
      'ch-stat-dom': ch.domFreq, 'ch-preamp-val': ch.preamp, 'ch-gate-val': ch.gate, 'ch-comp-val': ch.comp, 'ch-stage-tip': ch.stageTip };
    Object.entries(text).forEach(([elId, v]) => { const el = byId(elId); if (el) el.textContent = v; });
    const hpfVal = (ov && typeof ov.hpf === 'number') ? ov.hpf : ch.hpf;
    byId('slider-hpf').value = hpfVal;
    byId('lbl-hpf').textContent = Math.round(hpfVal) + ' Hz';
    const pick = (arr, idx, def) => (ov && Array.isArray(arr) && typeof arr[idx] === 'number' ? arr[idx] : def);
    channelBands(ch).forEach((b, idx) => {
      syncBandLabelsAndSliders(idx + 1, pick(ov?.freqs, idx, b.freq), pick(ov?.gains, idx, b.gain), pick(ov?.qs, idx, b.q), b.desc);
    });
    const ghostBtn = byId('btn-toggle-problem-Ghost');
    if (ghostBtn) ghostBtn.textContent = ghostLabel();
    drawEQCurve();
  }

  function onEQSliderChange() {
    const ch = channelInfo(currentChannelId);
    if (!ch) return;
    const defs = channelBands(ch);
    const hpf = parseFloat(byId('slider-hpf').value);
    byId('lbl-hpf').textContent = Math.round(hpf) + ' Hz';
    const gains = [], freqs = [], qs = [];
    for (let i = 1; i <= defs.length; i++) {
      const g = parseFloat(byId(`slider-b${i}`)?.value ?? defs[i - 1].gain);
      const f = parseFloat(byId(`slider-b${i}-freq`)?.value || defs[i - 1].freq);
      const q = parseFloat(byId(`slider-b${i}-q`)?.value || defs[i - 1].q);
      gains.push(g); freqs.push(f); qs.push(q);
      syncBandLabelsAndSliders(i, f, g, q);
    }
    channelEqOverrides[currentChannelId] = { hpf, gains, freqs, qs };
    portalState.set('channelEqOverrides', channelEqOverrides);
    drawEQCurve();
  }

  function resetCurrentChannelEQ() {
    delete channelEqOverrides[currentChannelId];
    portalState.set('channelEqOverrides', channelEqOverrides);
    selectChannel(currentChannelId);
    toast('Restored preset for ' + channelInfo(currentChannelId).shortName);
  }

  function toggleProblemGhost() {
    showProblemGhost = !showProblemGhost;
    portalState.setPref('eqGhost', showProblemGhost);
    const btn = byId('btn-toggle-problem-Ghost');
    if (btn) btn.textContent = ghostLabel();
    drawEQCurve();
  }

  // ── Parametric EQ canvas ──
  let hoverX = -1, hoverY = -1, hoverBand = -1, dragBand = -1, dragStartY = 0, dragStartQ = 1, eventsBound = false;
  // Plot geometry of the last draw, in CSS pixels: the pointer handlers map through it, so a resize
  // (phone rotation, window resize) never leaves the drag targets where the nodes used to be.
  let geo = null;
  /* The canvas is drawn at its displayed size × devicePixelRatio, in CSS-pixel coordinates: sharp on
     high-DPI screens and never stretched, whatever height css/portal.css gives it on phones. */
  function drawEQCurve() {
    const canvas = byId('eq-curve-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return; // hidden module: drawn again by onShow / the resize observer
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.round(rect.width * dpr), bh = Math.round(rect.height * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    const c2d = canvas.getContext('2d');
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width, H = rect.height;
    // Label and node colours: tokens on .eq-scope (css/portal.css).
    const css = getComputedStyle(canvas), token = name => css.getPropertyValue(name).trim();
    const labelInk = token('--eq-label'), nodeInk = token('--eq-node-ink'), hpfFill = token('--eq-hpf');
    const narrow = W < 520;
    const padL = narrow ? 38 : 44, padR = narrow ? 12 : 22, padT = 28, padB = 30;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    c2d.clearRect(0, 0, W, H);

    const ch = channelInfo(currentChannelId);
    if (!ch) return;
    const hpf = parseFloat(byId('slider-hpf').value || ch.hpf);
    const bands = getActiveBandParams(ch);

    const fToX = f => padL + (Math.log10(Math.max(20, Math.min(20000, f)) / 20) / 3) * plotW;
    const xToF = x => 20 * Math.pow(1000, Math.max(0, Math.min(1, (x - padL) / plotW)));
    const dbToY = db => padT + (plotH / 2) - (db / 16) * (plotH / 2 - 6);
    const yToDb = y => Math.max(-15, Math.min(15, ((padT + plotH / 2 - y) / (plotH / 2 - 6)) * 16));

    const evalBandDb = (b, idx, f) => {
      const g = b.gain;
      if (Math.abs(g) < 0.05) return 0;
      if (idx === bands.length - 1 && b.q <= 0.75) {
        // Smooth high-shelf response when the top band's Q is low
        const ratio = Math.pow(f / Math.max(20, b.freq), 2 * Math.max(0.4, b.q));
        return g * (ratio / (1 + ratio));
      }
      const oct = Math.log2(f / Math.max(20, b.freq));
      const bw = 1 / Math.max(0.3, b.q);
      return g * Math.exp(-(oct * oct) / (0.18 * bw * bw));
    };

    // Background gradient
    const bgGrad = c2d.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#090d1a');
    bgGrad.addColorStop(1, '#05070f');
    c2d.fillStyle = bgGrad;
    c2d.fillRect(0, 0, W, H);

    // Acoustic spectrum zone headers
    const zones = [
      { name: 'SUB', f1: 20, f2: 60 }, { name: 'BASS', f1: 60, f2: 250 }, { name: W < 420 ? 'L-MID' : 'LOW-MID', f1: 250, f2: 500 },
      { name: 'MID', f1: 500, f2: 2000 }, { name: 'PRESENCE', f1: 2000, f2: 6000 }, { name: 'AIR', f1: 6000, f2: 20000 }
    ];
    c2d.font = '600 9px Inter, sans-serif';
    zones.forEach((z, idx) => {
      const x1 = fToX(z.f1), x2 = fToX(z.f2);
      if (idx % 2 === 1) {
        c2d.fillStyle = 'rgba(255,255,255,0.018)';
        c2d.fillRect(x1, padT, x2 - x1, plotH);
      }
      c2d.fillStyle = labelInk;
      c2d.textAlign = 'center';
      c2d.fillText(z.name, (x1 + x2) / 2, 16);
    });

    // Frequency & dB grid
    c2d.lineWidth = 1;
    [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].forEach(f => {
      const x = fToX(f);
      c2d.strokeStyle = 'rgba(148,163,184,0.10)';
      c2d.beginPath(); c2d.moveTo(x, padT); c2d.lineTo(x, H - padB); c2d.stroke();
      c2d.fillStyle = labelInk; c2d.font = '600 10px Inter, sans-serif'; c2d.textAlign = 'center';
      c2d.fillText(f >= 1000 ? (f / 1000) + 'k' : f, x, H - 10);
    });
    [-12, -6, 0, 6, 12].forEach(db => {
      const y = dbToY(db);
      c2d.strokeStyle = db === 0 ? 'rgba(148,163,184,0.32)' : 'rgba(148,163,184,0.10)';
      c2d.beginPath(); c2d.moveTo(padL, y); c2d.lineTo(W - padR, y); c2d.stroke();
      c2d.fillStyle = labelInk; c2d.font = '600 10px Inter, sans-serif'; c2d.textAlign = 'right';
      c2d.fillText((db > 0 ? '+' : '') + db + 'dB', padL - 6, y + 3);
    });

    const bandColors = bands.map((b, idx) => bandTone(idx).stroke);
    const bandFillColors = bands.map((b, idx) => bandTone(idx).fill);
    const zeroY = dbToY(0);

    // Individual band shaded responses (smooth 1.5px step)
    bands.forEach((b, idx) => {
      if (Math.abs(b.gain) < 0.08) return;
      c2d.beginPath();
      c2d.moveTo(padL, zeroY);
      for (let px = padL; px <= W - padR; px += 1.5) c2d.lineTo(px, dbToY(evalBandDb(b, idx, xToF(px))));
      c2d.lineTo(W - padR, zeroY);
      c2d.closePath();
      c2d.fillStyle = bandFillColors[idx];
      c2d.fill();
      if (hoverBand === idx + 1 || dragBand === idx + 1) {
        c2d.strokeStyle = bandColors[idx];
        c2d.lineWidth = 1.4;
        c2d.stroke();
      }
    });

    // Raw problem resonance ghost curve
    if (showProblemGhost && ch.problemFreq) {
      c2d.beginPath();
      for (let px = padL; px <= W - padR; px += 1.5) {
        const octDist = Math.log2(xToF(px) / ch.problemFreq);
        const y = dbToY(ch.problemGain * Math.exp(-(octDist * octDist) / 0.08));
        if (px === padL) c2d.moveTo(px, y); else c2d.lineTo(px, y);
      }
      c2d.strokeStyle = 'rgba(245, 158, 11, 0.78)';
      c2d.setLineDash([5, 4]); c2d.lineWidth = 1.8; c2d.stroke(); c2d.setLineDash([]);
    }

    // Composite curve + under-curve glow fill (1px smooth resolution)
    const pts = [];
    for (let px = padL; px <= W - padR; px += 1) {
      const f = xToF(px);
      let totalDb = 0;
      if (f < hpf * 1.55) {
        const ratio = hpf / Math.max(10, f);
        if (ratio > 1) totalDb -= 18 * Math.log2(ratio);
      }
      bands.forEach((b, idx) => { totalDb += evalBandDb(b, idx, f); });
      pts.push({ x: px, y: dbToY(Math.max(-15.5, Math.min(15.5, totalDb))) });
    }

    c2d.beginPath();
    c2d.moveTo(padL, zeroY);
    pts.forEach(p => c2d.lineTo(p.x, p.y));
    c2d.lineTo(W - padR, zeroY);
    c2d.closePath();
    const compFill = c2d.createLinearGradient(0, padT, 0, H - padB);
    compFill.addColorStop(0, 'rgba(99,102,241,0.24)');
    compFill.addColorStop(0.5, 'rgba(56,189,248,0.05)');
    compFill.addColorStop(1, 'rgba(244,63,94,0.22)');
    c2d.fillStyle = compFill;
    c2d.fill();

    c2d.beginPath();
    pts.forEach((p, i) => { if (i === 0) c2d.moveTo(p.x, p.y); else c2d.lineTo(p.x, p.y); });
    c2d.strokeStyle = '#e0f2fe';
    c2d.lineWidth = 2.6;
    c2d.shadowColor = 'rgba(56,189,248,0.55)';
    c2d.shadowBlur = 8;
    c2d.stroke();
    c2d.shadowBlur = 0;

    // HPF marker node (Band 0)
    const hpfX = fToX(hpf), hpfY = dbToY(-3);
    if (hoverBand === 0 || dragBand === 0) {
      c2d.fillStyle = 'rgba(99,102,241,0.28)';
      c2d.beginPath(); c2d.arc(hpfX, hpfY, 12, 0, Math.PI * 2); c2d.fill();
    }
    c2d.fillStyle = hpfFill;
    c2d.beginPath(); c2d.arc(hpfX, hpfY, 6.5, 0, Math.PI * 2); c2d.fill();
    c2d.lineWidth = 2; c2d.strokeStyle = '#090d1a'; c2d.stroke();
    c2d.fillStyle = nodeInk; c2d.font = '700 8px Inter, sans-serif'; c2d.textAlign = 'center';
    c2d.fillText('H', hpfX, hpfY + 2.8);

    // Interactive band nodes (1..eqBands)
    bands.forEach((b, idx) => {
      const bx = fToX(b.freq), by = dbToY(b.gain);
      if (hoverBand === idx + 1 || dragBand === idx + 1) {
        c2d.fillStyle = bandFillColors[idx].replace('0.16', '0.36');
        c2d.beginPath(); c2d.arc(bx, by, 14, 0, Math.PI * 2); c2d.fill();
      }
      c2d.fillStyle = bandColors[idx];
      c2d.beginPath(); c2d.arc(bx, by, 8, 0, Math.PI * 2); c2d.fill();
      c2d.lineWidth = 2; c2d.strokeStyle = '#090d1a'; c2d.stroke();
      c2d.fillStyle = nodeInk; c2d.font = '700 9.5px Inter, sans-serif'; c2d.textAlign = 'center';
      c2d.fillText(String(idx + 1), bx, by + 3.2);
    });

    // Live cursor / active band HUD readout
    if (hoverX >= padL && hoverX <= W - padR && hoverY >= padT && hoverY <= H - padB) {
      const activeIdx = (dragBand > 0 ? dragBand : (hoverBand > 0 ? hoverBand : -1));
      c2d.strokeStyle = 'rgba(255,255,255,0.16)';
      c2d.lineWidth = 1;
      c2d.beginPath(); c2d.moveTo(hoverX, padT); c2d.lineTo(hoverX, H - padB); c2d.stroke();

      let hudText = '';
      if (activeIdx >= 1 && activeIdx <= bands.length) {
        const ab = bands[activeIdx - 1];
        hudText = `Band ${activeIdx}  •  ${formatFreqLabel(ab.freq)}  •  ${(ab.gain >= 0 ? '+' : '') + ab.gain.toFixed(1)} dB  •  Q ${ab.q.toFixed(1)}`;
      } else if (dragBand === 0 || hoverBand === 0) {
        hudText = `HPF (18dB/oct)  •  ${Math.round(hpf)} Hz`;
      } else {
        const hdb = yToDb(hoverY);
        hudText = `${formatFreqLabel(xToF(hoverX))}  •  ${(hdb >= 0 ? '+' : '') + hdb.toFixed(1)} dB`;
      }

      c2d.font = '700 10px Inter, sans-serif';
      const boxW = Math.max(136, c2d.measureText(hudText).width + 22);
      const boxX = W - padR - boxW - 4;
      c2d.fillStyle = 'rgba(15,23,42,0.92)';
      c2d.fillRect(boxX, padT + 4, boxW, 22);
      c2d.strokeStyle = 'rgba(148,163,184,0.32)';
      c2d.strokeRect(boxX, padT + 4, boxW, 22);
      c2d.fillStyle = '#f8fafc';
      c2d.textAlign = 'center';
      c2d.fillText(hudText, boxX + boxW / 2, padT + 18);
    }

    geo = { fToX, xToF, dbToY, yToDb };
    if (!eventsBound) bindCanvasEvents(canvas);
  }

  function bindCanvasEvents(canvas) {
    eventsBound = true;
    const fToX = f => geo.fToX(f), xToF = x => geo.xToF(x), dbToY = d => geo.dbToY(d), yToDb = y => geo.yToDb(y);
    // Pointer position in CSS pixels: the drawing's own coordinate space.
    const getCanvasPos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    if (typeof ResizeObserver === 'function') {
      let raf = 0;
      new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(drawEQCurve); }).observe(canvas);
    }
    const hitTestNode = pos => {
      const curCh = channelInfo(currentChannelId);
      if (!curCh) return -1;
      const curBands = getActiveBandParams(curCh);
      for (let idx = 0; idx < curBands.length; idx++) {
        if (Math.hypot(pos.x - fToX(curBands[idx].freq), pos.y - dbToY(curBands[idx].gain)) <= 16) return idx + 1;
      }
      const curHpf = parseFloat(byId('slider-hpf').value || curCh.hpf);
      if (Math.hypot(pos.x - fToX(curHpf), pos.y - dbToY(-3)) <= 15) return 0;
      return -1;
    };

    canvas.addEventListener('pointerdown', e => {
      const pos = getCanvasPos(e);
      const hit = hitTestNode(pos);
      if (hit < 0) return;
      dragBand = hit;
      dragStartY = pos.y;
      if (hit >= 1) dragStartQ = parseFloat(byId(`slider-b${hit}-q`)?.value || 1.0);
      if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* already released */ } }
      e.preventDefault();
    });

    canvas.addEventListener('pointermove', e => {
      const pos = getCanvasPos(e);
      hoverX = pos.x;
      hoverY = pos.y;
      if (dragBand === 0) {
        const slHpf = byId('slider-hpf');
        if (slHpf) { slHpf.value = Math.round(Math.max(20, Math.min(400, xToF(pos.x)))); onEQSliderChange(); return; }
      } else if (dragBand >= 1 && dragBand <= eqBandCount()) {
        const n = dragBand;
        if (e.shiftKey) {
          // Shift + vertical drag adjusts Q / Width
          const newQ = Math.round(Math.max(0.3, Math.min(10, dragStartQ + (dragStartY - pos.y) * 0.04)) * 10) / 10;
          const slQ = byId(`slider-b${n}-q`);
          if (slQ) slQ.value = newQ;
        } else {
          const newFreq = Math.round(Math.max(20, Math.min(20000, xToF(pos.x))));
          const slG = byId(`slider-b${n}`), slF = byId(`slider-b${n}-freq`);
          if (slG) slG.value = Math.round(yToDb(pos.y) * 2) / 2;
          if (slF) {
            if (newFreq < parseFloat(slF.min)) slF.min = Math.max(20, newFreq);
            if (newFreq > parseFloat(slF.max)) slF.max = Math.min(20000, newFreq);
            slF.value = newFreq;
          }
        }
        onEQSliderChange();
        return;
      } else {
        hoverBand = hitTestNode(pos);
        canvas.classList.toggle('is-grab', hoverBand >= 0);
      }
      drawEQCurve();
    });

    // Mousewheel on a band node adjusts Q / Bandwidth smoothly
    canvas.addEventListener('wheel', e => {
      const hit = dragBand > 0 ? dragBand : hitTestNode(getCanvasPos(e));
      if (hit < 1 || hit > eqBandCount()) return;
      e.preventDefault();
      const slQ = byId(`slider-b${hit}-q`);
      if (!slQ) return;
      const curQ = parseFloat(slQ.value || 1.0);
      slQ.value = Math.round(Math.max(0.3, Math.min(10.0, curQ + (e.deltaY < 0 ? 0.2 : -0.2))) * 10) / 10;
      onEQSliderChange();
    }, { passive: false });

    // Double-click a node to reset that specific band (or HPF) to channel preset
    canvas.addEventListener('dblclick', e => {
      const hit = hitTestNode(getCanvasPos(e));
      const curCh = channelInfo(currentChannelId);
      if (!curCh || hit < 0) return;
      if (hit === 0) byId('slider-hpf').value = curCh.hpf;
      else if (hit <= eqBandCount()) {
        const def = channelBands(curCh)[hit - 1];
        syncBandLabelsAndSliders(hit, def.freq, def.gain, def.q, def.desc);
      }
      onEQSliderChange();
    });

    // Touch: the canvas scrolls the page vertically (touch-action: pan-y), so a finger that started on a node
    // must claim the gesture. On touchmove, not touchstart: a double tap still arrives as dblclick.
    canvas.addEventListener('touchmove', e => {
      if (dragBand >= 0 && e.touches.length === 1 && e.cancelable) e.preventDefault();
    }, { passive: false });

    // pointercancel: the browser took the gesture over (scroll, pinch), so the drag ends there.
    const endDrag = () => {
      dragBand = -1;
      canvas.classList.toggle('is-grab', hoverBand >= 0);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => {
      hoverX = -1; hoverY = -1; hoverBand = -1;
      drawEQCurve();
    });
  }

  return {
    id: 'channels',
    readState, readPrefs, selectChannel,
    renderRig() { renderChannelGroupFilter(); renderChannelSelector(); renderEqBandRack(); renderReferenceLevels(); },
    render() { selectChannel(currentChannelId); },
    onShow() { setTimeout(drawEQCurve, 30); },
    onThemeChange() { try { drawEQCurve(); } catch (e) { /* canvas not ready */ } },
    exportState: () => ({ channelEqOverrides }),
    actions: {
      'toggle-problem-ghost': toggleProblemGhost,
      'reset-channel-eq': resetCurrentChannelEQ,
      'filter-channels': filterChannelButtons,
      'select-channel': selectChannel
    },
    inputActions: { 'eq-slider-change': onEQSliderChange }
  };
}
