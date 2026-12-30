/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/rig-patch.js  — tool 2: Rig & Patch
   The active-rig bar + Rig Editor (js/portal/rig-editor.js), the physical stagebox input/output map,
   console output buses, the event channel selector (selectedServiceChannels) with the rig's patch
   presets, and every patch-sheet export: WhatsApp text, CSV, standalone printable HTML and the
   print-only patch header. Everything is built from the ACTIVE rig, never a hard-coded channel list.
   ========================================================= */
import { html, icon, downloadBlob, copyText } from '../../core.js';
import { formatRanges } from '../../rig/derive.js';
import { createRigEditor } from '../rig-editor.js';
import { pad2, channelByNum, channelById, channelMic, consoleFaultText, byId } from '../helpers.js';

export function createRigPatch(ctx) {
  const { portalState, toast } = ctx;
  let selectedServiceChannels = [];
  let rigEditor = null;

  function readState() {
    selectedServiceChannels = portalState.get('selectedServiceChannels')
      || ctx.rig.channels.filter(c => c.defaultOn && c.patchable).map(c => c.ch);
  }

  function init() {
    rigEditor = createRigEditor({ portalState, getRig: () => ctx.rig, onRigChange: ctx.applyRigChange, toast });
  }
  const renderEditor = () => { if (rigEditor) rigEditor.render(); };

  function renderSnakeGrid() {
    const { rig } = ctx;
    const grid = byId('snake-grid');
    if (grid) {
      // One card per stagebox input of the active rig. Port number and channel/FAULT badge sit on
      // separate lines so neither can be clipped.
      grid.innerHTML = html`${rig.inputs.map(info => {
        const isDead = info.status === 'DEAD';
        const badgeText = isDead ? 'FAULT' : info.route;
        const variant = isDead ? 'dead' : (info.status === 'ACTIVE' ? 'active' : 'spare');
        const portLabel = 'Port ' + pad2(info.port);
        return html`
          <div class="port-card port-card--${variant}" role="listitem" aria-label="${portLabel}: ${isDead ? 'broken, do not use' : `${info.label}, ${info.route}`}">
            <span class="port-card__port">${portLabel}</span>
            <span class="port-card__badge">${badgeText}</span>
            <span class="port-card__label">${isDead ? icon('circle-x') : ''}${info.label}</span>
          </div>
        `;
      })}`;
    }

    const outGrid = byId('snake-outputs-grid');
    if (outGrid) {
      outGrid.innerHTML = html`${rig.outputs.map(o => html`
        <div class="dept-subtle-box out-card accent-left">
          <div class="bar-sm">
            <span class="out-badge is-on">OUT ${o.port}</span>
            <span class="micro-bold tone-blue">${o.consoleOut}</span>
          </div>
          <div class="heading-xs-kicked text-main">${o.name}</div>
          <div class="caption text-sec">${o.role}</div>
        </div>
      `)}`;
    }

    const conOutGrid = byId('console-outputs-grid');
    if (conOutGrid) {
      conOutGrid.innerHTML = html`${rig.buses.map(b => {
        const isOpen = b.status === 'OPEN';
        return html`
          <div class="dept-subtle-box out-card ${isOpen ? 'out-card--open' : 'accent-left-ok'}">
            <div class="bar-sm">
              <span class="out-badge ${isOpen ? 'out-badge--open' : 'out-badge--live'}">${b.label}</span>
              <span class="micro-bold ${isOpen ? 'tone-warn' : 'tone-ok'}">${b.snakeOut}</span>
            </div>
            <div class="heading-xs-kicked text-main">${b.name}</div>
            <div class="caption text-sec">${b.note}</div>
          </div>
        `;
      })}`;
    }
  }

  async function copyCrewPatchWhatsApp() {
    const { rig, CFG } = ctx;
    // Built from the active rig's input map, channels and outputs, so it always matches the rig.
    const inputLines = [];
    let deadRun = [];
    const flushDead = () => {
      if (deadRun.length) inputLines.push(`${formatRanges(deadRun)} - ❌ BROKEN (DO NOT USE)`);
      deadRun = [];
    };
    rig.inputs.forEach(info => {
      if (info.status === 'DEAD') { deadRun.push(info.port); return; }
      flushDead();
      const input = info.status === 'ACTIVE' ? channelById(rig, info.channel) : null;
      const pol = input && /Ø ON/.test(input.pol) ? ' (Ø)' : '';
      const soft = input && input.ch !== info.port ? ` (Soft-Patched → Console Ch ${input.ch})` : '';
      inputLines.push(`${info.port} - ${info.label}${pol}${soft}`);
    });
    flushDead();
    const outLines = rig.outputs.map(o => `• Out ${o.port} ← ${o.consoleOut} (${o.name})`);
    const brand = CFG.snakeBrand.toUpperCase();
    const text = `*${CFG.departmentName.toUpperCase()} — OFFICIAL ${brand} & CONSOLE MASTER PATCH*

*PHYSICAL ${brand} INPUTS (${CFG.inputRange}):*
${inputLines.join('\n')}

*CONSOLE GUARDRAILS:*
• Leave Console Ch ${rig.faults.openChannelRanges} Open
• Faulty: ${consoleFaultText(rig)}

*${brand} OUTPUTS (${CFG.outputRange}) & CONSOLE MIXES (${CFG.busRange}):*
${outLines.join('\n')}`;
    toast(await copyText(text) ? `Copied the ${CFG.snakeBrand} & console patch list for WhatsApp.` : 'Copy blocked by this browser. Open the portal over https:// and allow clipboard access, then try again.');
  }

  function computeServicePatchAssignments() {
    const { rig } = ctx;
    const healthy = rig.faults.healthyPorts;
    const usedPorts = new Set();
    const assignments = [];
    const activeList = rig.channels.filter(c => selectedServiceChannels.includes(c.ch));

    // Pass 1: honour each channel's live (healthy) stagebox port — direct or the rig's soft-patch.
    activeList.forEach(c => {
      const row = { ...c, mic: channelMic(c) };
      if (c.port != null && healthy.includes(c.port) && !usedPorts.has(c.port)) {
        usedPorts.add(c.port);
        assignments.push({ ...row, assignedPort: c.port, mode: c.port === c.ch ? '1:1 Direct' : `Soft-Patch (Port ${c.port} → Ch ${c.ch})` });
      } else {
        assignments.push({ ...row, assignedPort: null, mode: '' });
      }
    });

    // Pass 2: the next free healthy port for anything left (a rerouted channel or an enabled open slot).
    assignments.forEach(a => {
      if (a.assignedPort !== null) return;
      const freePort = healthy.find(p => !usedPorts.has(p));
      if (freePort) {
        usedPorts.add(freePort);
        a.assignedPort = freePort;
        a.mode = freePort === a.ch ? '1:1 Direct' : `Soft-Patch (Port ${freePort} → Ch ${a.ch})`;
      } else {
        a.assignedPort = `Local In ${a.ch}`;
        a.mode = `Console Local Input ${a.ch}`;
      }
    });

    return { assignments, usedPortsCount: usedPorts.size };
  }

  function toggleServiceChannelSelection(chId) {
    const c = channelById(ctx.rig, chId);
    if (!c) return;
    if (!c.patchable) {
      toast(`Ch ${c.ch} is an Open console slot (${ctx.CFG.snakeBrand} port is broken)`);
      return;
    }
    selectedServiceChannels = selectedServiceChannels.includes(c.ch)
      ? selectedServiceChannels.filter(n => n !== c.ch)
      : [...selectedServiceChannels, c.ch].sort((a, b) => a - b);
    portalState.set('selectedServiceChannels', selectedServiceChannels);
    renderServicePatchBuilder(); // updates the toggled card in place, so keyboard focus stays on it
  }

  // Event patch presets come from the active rig (rig.patchPresets: channel numbers, unpatchable ones dropped).
  function applyPatchPreset(key) {
    const p = ctx.rig.patchPresets[key];
    if (!p) return;
    selectedServiceChannels = [...p.channels];
    portalState.set('selectedServiceChannels', selectedServiceChannels);
    renderServicePatchBuilder();
    toast(`Applied ${p.label} preset (${selectedServiceChannels.length} inputs)`);
  }

  /* Preset buttons with live input counts; the preset matching the current selection is highlighted. */
  function renderPatchPresetButtons() {
    const { rig, rigSignature } = ctx;
    const wrap = byId('patch-preset-buttons');
    if (!wrap) return;
    const current = selectedServiceChannels.filter(n => channelByNum(rig, n)?.patchable).join(',');
    if (wrap.getAttribute('data-rig') !== rigSignature) {
      wrap.innerHTML = html`${Object.entries(rig.patchPresets).map(([key, p]) => html`<button type="button" data-action="patch-preset" data-arg="${key}" aria-pressed="false" class="seg-btn btn-subtle">${p.label} (${p.channels.length} Inputs)</button>`)}`;
      wrap.setAttribute('data-rig', rigSignature);
    }
    wrap.querySelectorAll('[data-action="patch-preset"]').forEach(btn => {
      const p = rig.patchPresets[btn.getAttribute('data-arg')];
      const on = !!p && p.channels.join(',') === current;
      btn.className = on ? 'seg-btn is-on' : 'seg-btn btn-subtle';
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* Toggle cards (one per rig channel, data-ch-id = stable channel id). Cards are updated in place
     when the grid already shows this rig's channels, so a toggle never drops keyboard focus; a full
     rebuild (first draw, rig change) puts focus back on the same channel's card. */
  function paintPatchCard(btn, c) {
    const chLabel = 'CH ' + pad2(c.ch);
    if (!c.patchable) {
      btn.className = 'patch-select-card patch-select-card--locked';
      btn.setAttribute('aria-disabled', 'true');
      btn.removeAttribute('aria-pressed');
      btn.innerHTML = html`<span class="patch-select-card__head tone-warn-strong"><span>${chLabel}</span><span class="patch-select-card__state">OPEN</span></span><span class="patch-select-card__name tone-warn-strong">${c.name}</span>`;
      return;
    }
    const on = selectedServiceChannels.includes(c.ch);
    btn.className = `patch-select-card ${on ? 'patch-select-card--on text-main' : 'patch-select-card--off text-mut'}`;
    btn.removeAttribute('aria-disabled');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.innerHTML = html`<span class="patch-select-card__head"><span class="${on ? 'tone-blue' : 'text-mut'}">${chLabel}</span><span class="patch-select-card__state ${on ? 'is-on' : 'patch-select-card__state--off text-mut'}">${on ? 'ON' : 'OFF'}</span></span><span class="patch-select-card__name ${on ? 'text-main' : 'text-mut'}">${c.name}</span>`;
  }

  function renderServicePatchBuilder() {
    const { rig } = ctx;
    const selGrid = byId('service-input-selector-grid');
    const tbody = byId('generated-service-patch-tbody');
    if (!selGrid || !tbody) return;

    const { assignments, usedPortsCount } = computeServicePatchAssignments();
    const healthyCount = rig.faults.healthyPorts.length;
    const freeCount = Math.max(0, healthyCount - usedPortsCount);

    const cntBadge = byId('patch-active-count-badge');
    const freeBadge = byId('patch-spare-ports-badge');
    if (cntBadge) cntBadge.textContent = `${assignments.length} Inputs Active`;
    if (freeBadge) freeBadge.textContent = `${freeCount} / ${healthyCount} Healthy Snake Ports Free`;
    renderPatchPresetButtons();

    const cards = [...selGrid.querySelectorAll('[data-ch-id]')];
    const sameRig = cards.length === rig.channels.length && cards.every((b, i) => b.getAttribute('data-ch-id') === rig.channels[i].id);
    if (sameRig) {
      cards.forEach((btn, i) => paintPatchCard(btn, rig.channels[i]));
    } else {
      const focusedId = selGrid.contains(document.activeElement) ? document.activeElement.getAttribute('data-ch-id') : null;
      selGrid.innerHTML = html`${rig.channels.map(c => html`<button type="button" data-action="toggle-patch-ch" data-arg="${c.id}" data-ch-id="${c.id}" title="${c.name}" class="patch-select-card"></button>`)}`;
      selGrid.querySelectorAll('[data-ch-id]').forEach((btn, i) => paintPatchCard(btn, rig.channels[i]));
      if (focusedId) selGrid.querySelector(`[data-ch-id="${CSS.escape(focusedId)}"]`)?.focus();
    }

    tbody.innerHTML = html`${assignments.map(a => {
      const isSoft = String(a.mode).includes('Soft-Patch');
      const portBadge = typeof a.assignedPort === 'number'
        ? html`<span class="port-badge ${isSoft ? 'port-badge--soft' : 'port-badge--direct'}">Port ${pad2(a.assignedPort)}</span>`
        : html`<span class="port-badge port-badge--named">${a.assignedPort}</span>`;
      return html`
        <tr>
          <td class="cell-port" data-label="Console">Ch ${pad2(a.ch)}</td>
          <td data-label="Source">
            <div class="emph text-main">${a.name}</div>
            <div class="caption text-mut">${a.mic}</div>
          </td>
          <td data-label="Port">${portBadge}</td>
          <td class="caption-strong ${isSoft ? 'emph tone-warn' : 'text-sec'}" data-label="Patch">${a.mode}</td>
          <td class="caption text-sec" data-label="HPF • Ø • Gate">HPF ${a.hpf} • Pol: ${a.pol} • Gate: ${a.gateKey}</td>
          <td class="caption-strong text-main" data-label="Routing">${a.bus}</td>
        </tr>
      `;
    })}`;
  }

  const fileStem = ev => `AGCM_Patch_${ev.name.replace(/[^a-zA-Z0-9]+/g, '_')}`;

  function downloadServicePatchCSV() {
    const { rig, CFG } = ctx;
    const ev = ctx.getActiveEvent();
    if (!ev) return;
    const { assignments } = computeServicePatchAssignments();
    const rows = [
      [`${CFG.departmentName} — ${CFG.snakeBrand} & Console Master Patch Sheet`],
      ['Event', ev.name, 'Venue', ev.venue, 'Time', ev.time],
      [`Broken ${CFG.snakeBrand} Ports (DO NOT USE)`, `Ports ${rig.faults.deadPortRanges}`],
      ['Console Open Channels', `Ch ${rig.faults.openChannelRanges} (${rig.faults.softPatchText}); ${consoleFaultText(rig)}`],
      [],
      ['Console Ch', 'Input Source', 'Mic / DI', 'Physical Port', 'Console Patch Mode', 'HPF', 'Polarity', 'Gate Key', 'Bus Routing']
    ];
    assignments.forEach(a => {
      rows.push([
        `Ch ${pad2(a.ch)}`, a.name, a.mic,
        typeof a.assignedPort === 'number' ? `Port ${pad2(a.assignedPort)}` : a.assignedPort,
        a.mode, a.hpf, a.pol, a.gateKey, a.bus
      ]);
    });
    rows.push([], [`${CFG.snakeBrand.toUpperCase()} OUTPUTS (${CFG.outputRange})`, 'Destination', 'Console Mix Source', 'Role']);
    rig.outputs.forEach(o => rows.push([`Out ${o.port}`, o.name, o.consoleOut, o.role]));
    rows.push([], [`CONSOLE OUTPUTS (${CFG.busRange})`, 'Bus Name', `${CFG.snakeBrand} Return`, 'Notes']);
    rig.buses.forEach(b => rows.push([b.label, b.name, b.snakeOut, b.note]));

    // Prefix cells that spreadsheets would execute as formulas (=, +, -, @, tab, CR) with an apostrophe.
    const csvCell = c => {
      let s = String(c ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csvContent = rows.map(r => r.map(csvCell).join(',')).join('\n');
    downloadBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }), `${fileStem(ev)}.csv`);
    toast('Downloaded Service Patch CSV');
  }

  function downloadServicePatchHTML() {
    const { rig, CFG } = ctx;
    const ev = ctx.getActiveEvent();
    if (!ev) return;
    const { assignments } = computeServicePatchAssignments();
    const rowsHtml = html`${assignments.map(a => html`
      <tr>
        <td class="ch">Ch ${pad2(a.ch)}</td>
        <td><strong>${a.name}</strong><br><small>${a.mic}</small></td>
        <td class="b">${typeof a.assignedPort === 'number' ? 'Port ' + pad2(a.assignedPort) : a.assignedPort}</td>
        <td>${a.mode}</td>
        <td>HPF ${a.hpf} | Pol ${a.pol} | ${a.gateKey}</td>
        <td>${a.bus}</td>
      </tr>
    `)}`;
    const outRowsHtml = html`${rig.buses.map(b => html`
      <tr>
        <td class="b">${b.label}</td>
        <td class="b">${b.name}</td>
        <td>${b.snakeOut}</td>
        <td>${b.note}</td>
      </tr>
    `)}`;
    const outputsSummary = html`${rig.outputs.map((o, i) => html`${i ? ', ' : ''}<strong>${o.port}</strong>=${o.name} (${o.consoleOut})`)}`;

    const docHtml = String(html`<!DOCTYPE html><html><head><meta charset="utf-8"><title>AGCM Patch Sheet — ${ev.name}</title>
    <style>body{font-family:Inter,system-ui,sans-serif;padding:32px;color:#0f172a;max-width:1050px;margin:0 auto;}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px;}th{background:#f1f5f9;padding:10px 12px;border:1px solid #cbd5e1;text-align:left;text-transform:uppercase;font-size:11px;}td{padding:8px 12px;border:1px solid #cbd5e1;}td.b{font-weight:700;}td.ch{font-weight:700;color:#1d4ed8;}small{color:#64748b;}h1{margin:0;font-size:22px;}.meta{margin:4px 0 0;color:#475569;font-size:14px;}h2{margin-top:20px;font-size:16px;}h2.next{margin-top:24px;}.warn{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:12px 16px;border-radius:10px;margin-top:12px;font-size:13px;}</style></head>
    <body>
      <h1>${CFG.departmentName} — ${CFG.snakeBrand} &amp; Console Patch Sheet</h1>
      <p class="meta"><strong>Service:</strong> ${ev.name} &nbsp;|&nbsp; <strong>Venue:</strong> ${ev.venue} &nbsp;|&nbsp; <strong>Schedule:</strong> ${ev.time}</p>
      <div class="warn"><strong>HARDWARE GUARDRAILS:</strong> Broken ${CFG.snakeBrand} Ports: <strong>${rig.faults.deadPortRanges}</strong> (Leave Console Ch ${rig.faults.openChannelRanges} Open; ${rig.faults.softPatchText}). Console: ${consoleFaultText(rig)}. ${CFG.snakeBrand} Outputs: ${outputsSummary}.</div>
      <h2>1. Input Patch (${CFG.snakeBrand} Ports ${CFG.inputRange} → Console Ch ${CFG.channelRange})</h2>
      <table><thead><tr><th>Console Ch</th><th>Input Source &amp; Mic</th><th>Physical Port</th><th>Console Patch Mode</th><th>HPF / Polarity / Gate</th><th>Bus &amp; Monitor</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <h2 class="next">2. Output Patch (Console ${CFG.busRange} → ${CFG.snakeBrand} Returns ${CFG.outputRange})</h2>
      <table><thead><tr><th>Console Output</th><th>Bus Name</th><th>${CFG.snakeBrand || 'Stagebox'} Output</th><th>Routing Note</th></tr></thead><tbody>${outRowsHtml}</tbody></table>
    </body></html>`);
    // Standalone file opened from a phone's Downloads folder: plain text only, no sprite icons or /assets links.
    // Its embedded stylesheet is the only one in the codebase (allowlisted in scripts/check-html.mjs): the saved file
    // is opened from disk with no CSP. Cells use classes, never inline style attributes.
    downloadBlob(new Blob([docHtml], { type: 'text/html;charset=utf-8;' }), `${fileStem(ev)}.html`);
    toast('Downloaded Printable Service Patch Sheet');
  }

  /* Print-only header for the patch sheet (see printSheet in js/portal/main.js). Redraws the patch first. */
  function printHeader(kind, ev, meta, printed) {
    if (kind !== 'patch') return null;
    const { rig, CFG } = ctx;
    renderSnakeGrid();
    renderServicePatchBuilder();
    const { assignments } = computeServicePatchAssignments();
    return html`
      <h1>${CFG.departmentName} — ${CFG.snakeBrand} &amp; Console Patch Sheet</h1>
      ${meta}
      <div class="warn"><strong>HARDWARE GUARDRAILS:</strong> Broken ${CFG.snakeBrand} Ports <strong>${rig.faults.deadPortRanges}</strong> — DO NOT USE (leave Console Ch ${rig.faults.openChannelRanges} open; ${rig.faults.softPatchText}). Console: ${consoleFaultText(rig)}.</div>
      <p class="psh-foot">${assignments.length} inputs in this service patch • Printed ${printed} from the AGCM - KNUST Crew Portal</p>
    `;
  }

  return {
    id: 'patch',
    init, readState, printHeader,
    renderEditor,
    renderRig() { renderEditor(); renderSnakeGrid(); },
    render: renderServicePatchBuilder,
    exportState: () => ({ selectedServiceChannels }),
    actions: {
      'copy-crew-patch': copyCrewPatchWhatsApp,
      'patch-preset': applyPatchPreset,
      'toggle-patch-ch': toggleServiceChannelSelection,
      'download-patch-html': downloadServicePatchHTML,
      'download-patch-csv': downloadServicePatchCSV
    }
  };
}
