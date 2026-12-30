/* =========================================================
   AGCM - KNUST Audio Portal  |  js/portal/rig-editor.js
   Rig & Patch module: the active-rig bar (switch, duplicate, rename, delete, export, import) and the
   Rig Editor for saved (user) presets. Every edit goes through js/rig/editor.js (pure operations),
   is validated with savedPresetProblems() and saved with PortalState.saveRigPreset({ overwrite }),
   then the host page re-derives the rig and redraws every rig-driven view (onRigChange).

   Built-in rigs (agcm-default) are never edited: the bar marks them read-only and offers
   "Duplicate to Customize", and commit() refuses any edit while a built-in rig is active.
   An edit that would make the rig invalid (an empty name, a duplicate MIX number) is not saved; its
   problems are listed and the form shows the last saved value again.
   Removing a bus, output, DCA, crew role or template asks first (confirmAction in js/portal/helpers.js);
   removing a channel or the whole rig has its own inline confirmation.
   All markup is built with html`` (escape-by-default); controls carry data-re / data-re-change /
   data-fk attributes and are handled by delegated listeners on #rig-manager only.
   ========================================================= */
import { html, downloadBlob, openDialog, closeDialog } from '../core.js';
import * as Ed from '../rig/editor.js';
import { savedPresetProblems, isBuiltInRigId, getRigPreset, RIG_FILE_MAX_CHARS } from '../rig/presets.js';
import { TAPE_COLORS, MAX_EQ_BANDS, SHORT_LABEL_MAX } from '../rig/schema.js';
import { confirmAction } from './helpers.js';

const pad2 = n => String(n).padStart(2, '0');
const TABS = [
  ['console', 'Console & Stagebox'], ['channels', 'Channels'], ['buses', 'Buses & Outputs'],
  ['dcas', 'DCAs'], ['crew', 'Crew Roles'], ['templates', 'Service Templates']
];

/* host: { portalState, getRig(), onRigChange(), toast(msg) } */
export function createRigEditor(host) {
  const { portalState, getRig, onRigChange, toast } = host;
  const root = document.getElementById('rig-manager');
  const ui = { tab: 'console', open: new Set(), renaming: false, confirmDelete: false, confirmRemove: null, errors: [], notice: '' };

  const activeId = () => portalState.activeRigId();
  const activePreset = () => getRigPreset(portalState.rigs(), activeId());
  const readOnly = () => isBuiltInRigId(activeId());

  // ── Saving ──
  /* Apply one pure edit to the active saved rig. Returns true when the edit was saved. */
  function commit(mutate, okMsg = '') {
    if (readOnly()) { toast('The built-in rig is read-only. Duplicate it to customize.'); return false; }
    let next;
    try { next = mutate(activePreset()); } catch (e) {
      if (!(e instanceof Ed.RigEditError)) throw e;
      ui.errors = [e.message];
      render();
      return false;
    }
    const problems = savedPresetProblems(next);
    if (problems.length) { ui.errors = problems; render(); return false; }
    const res = portalState.saveRigPreset(next, { overwrite: true });
    if (!res.ok) { ui.errors = res.errors; render(); return false; }
    ui.errors = [];
    onRigChange(); // re-derives the rig and redraws the portal, this editor included
    if (!res.stored) toast('Saved for this visit only: browser storage is full or blocked.');
    else if (okMsg) toast(okMsg);
    return true;
  }
  function lifecycle(res, okMsg) {
    if (!res.ok) { ui.errors = res.errors; render(); toast(res.errors[0] || 'Could not change rigs'); return false; }
    ui.errors = []; ui.renaming = false; ui.confirmDelete = false; ui.confirmRemove = null;
    onRigChange();
    toast(res.stored === false ? 'Changed for this visit only: browser storage is full or blocked.' : okMsg);
    return true;
  }

  // ── Lifecycle actions ──
  function switchRig(id) {
    if (id === activeId()) return;
    const name = (portalState.listRigs().find(r => r.id === id) || {}).name || id;
    ui.open.clear();
    lifecycle(portalState.setActiveRig(id), `Switched to ${name}`);
  }
  function duplicateActive() {
    const res = portalState.duplicateRigPreset(activeId());
    if (!res.ok) return lifecycle(res);
    ui.tab = 'console';
    lifecycle(portalState.setActiveRig(res.preset.id), `Created "${res.preset.name}" — now editing your copy`);
  }
  function renameActive(name) { lifecycle(portalState.renameRigPreset(activeId(), name), `Renamed to "${String(name).trim()}"`); }
  function deleteActive() {
    const name = activePreset().name;
    lifecycle(portalState.deleteRigPreset(activeId()), `Deleted "${name}" — back on the built-in rig`);
  }
  function exportActive() {
    const text = portalState.exportRigPreset(activeId());
    if (!text) { toast('Nothing to export'); return; }
    downloadBlob(new Blob([text], { type: 'application/json' }), `${activeId()}.agcm-rig.json`);
    toast('Downloaded rig preset JSON');
  }

  // ── Import modal (static markup in tools/foh-portal.html) ──
  const modal = document.getElementById('modal-rig-import');
  const importText = document.getElementById('rig-import-text');
  const importFile = document.getElementById('rig-import-file');
  const importErrors = document.getElementById('rig-import-errors');
  function showImportProblems(errors, warnings = []) {
    if (!importErrors) return;
    importErrors.innerHTML = String(html`<strong>${errors.length ? 'Nothing was imported:' : 'Notes:'}</strong><ul>${[...errors, ...warnings].slice(0, 25).map(e => html`<li>${e}</li>`)}</ul>`);
    importErrors.hidden = false;
  }
  function openImport() {
    if (!modal) return;
    importText.value = '';
    if (importFile) importFile.value = '';
    importErrors.hidden = true;
    openDialog(modal, importText);
  }
  function closeImport() { closeDialog(modal); }
  function confirmImport() {
    const res = portalState.importRigPreset(importText.value);
    if (!res.ok) { showImportProblems(res.errors, res.warnings); return; }
    closeImport();
    portalState.setActiveRig(res.preset.id);
    lifecycle({ ok: true, stored: res.stored }, `Imported "${res.preset.name}"${res.renamed ? ' (renamed: already taken)' : ''}`);
    if (res.warnings.length) console.info('[AGCM portal] Rig import notes:', res.warnings);
  }
  if (modal) {
    modal.addEventListener('click', e => {
      const a = e.target.closest('[data-re-modal]');
      if (!a) return;
      const act = a.getAttribute('data-re-modal');
      if (act === 'close') closeImport();
      if (act === 'confirm') confirmImport();
    });
  }
  if (importFile) {
    importFile.addEventListener('change', () => {
      const f = importFile.files && importFile.files[0];
      if (!f) return;
      if (f.size > RIG_FILE_MAX_CHARS * 2) { showImportProblems([`The file is too large (${Math.round(f.size / 1024)} KB).`]); return; }
      const reader = new FileReader();
      reader.onload = () => { importText.value = String(reader.result || ''); importErrors.hidden = true; };
      reader.onerror = () => showImportProblems(['The file could not be read.']);
      reader.readAsText(f);
    });
  }

  // ── Markup: shared bits ──
  const field = (label, control, cls = '') => html`<label class="re-field ${cls}"><span class="re-label">${label}</span>${control}</label>`;
  const textInput = (fk, value, attrs = {}) => html`<input type="text" class="dept-input" data-fk="${fk}" value="${value ?? ''}" maxlength="${attrs.max || Ed.TEXT_MAX}"${attrs.placeholder ? html` placeholder="${attrs.placeholder}"` : ''}${attrs.label ? html` aria-label="${attrs.label}"` : ''} />`;
  const numInput = (fk, value, min, max, label = '') => html`<input type="number" inputmode="numeric" class="dept-input" data-fk="${fk}" value="${value}" min="${min}" max="${max}" step="1"${label ? html` aria-label="${label}"` : ''} />`;
  const check = (fk, on, label) => html`<label class="re-check"><input type="checkbox" data-fk="${fk}"${on ? html` checked` : ''} /><span>${label}</span></label>`;
  const chip = (fk, on, label, extra = '') => html`<button type="button" class="re-chip${on ? ' is-on' : ''}${extra ? ' ' + extra : ''}" data-fk="${fk}" aria-pressed="${on ? 'true' : 'false'}">${label}</button>`;
  const btn = (re, label, cls = 'btn-subtle', arg = '') => html`<button type="button" class="seg-btn ${cls}" data-re="${re}" data-arg="${arg}">${label}</button>`;
  const removeBtn = (re, arg, what) => html`<button type="button" class="seg-btn re-danger" data-re="${re}" data-arg="${arg}" aria-label="Remove ${what}">Remove</button>`;

  // ── Active-rig bar ──
  function barHTML(rig) {
    const list = portalState.listRigs();
    const ro = readOnly();
    const p = activePreset();
    const builtIns = list.filter(r => r.builtIn), saved = list.filter(r => !r.builtIn);
    const opt = r => html`<option value="${r.id}"${r.id === p.id ? html` selected` : ''}>${r.name}</option>`;
    const summary = `${rig.console.channelCount} channels • ${rig.stagebox.brand} ${rig.stagebox.spec} (${rig.stagebox.inputCount} in / ${rig.stagebox.outputPorts.length} out) • ${rig.buses.length} buses • ${rig.dcas.length} DCAs`;
    let actions;
    if (ui.renaming && !ro) {
      actions = html`<form class="cluster" data-re-form="rename"><label class="sr-only" for="rig-rename-input">New rig name</label><input id="rig-rename-input" type="text" class="dept-input" data-fk="rename" value="${p.name}" maxlength="120" required /><button type="submit" class="seg-btn is-on">Save name</button>${btn('rename-cancel', 'Cancel')}</form>`;
    } else if (ui.confirmDelete && !ro) {
      actions = html`<div class="cluster re-confirm" role="alert"><span class="caption-strong">Delete “${p.name}”? Its patch selection and EQ edits go too; plans built for it move to the built-in rig. This cannot be undone.</span>${btn('delete-confirm', 'Delete rig', 're-danger-solid')}${btn('delete-cancel', 'Keep it')}</div>`;
    } else {
      actions = html`<div class="cluster">
        ${btn('duplicate', ro ? 'Duplicate to Edit' : 'Duplicate', ro ? 'btn-solid' : 'btn-subtle')}
        ${ro ? '' : btn('rename', 'Rename')}
        ${ro ? '' : btn('delete', 'Delete', 're-danger')}
        ${btn('export', 'Export Rig JSON')}
        ${btn('import', 'Import Rig JSON')}
      </div>`;
    }
    return html`
      <div class="dept-card rig-bar">
        <div class="rig-bar__main">
          <div class="stack-1">
            <label for="rig-select" class="eyebrow tone-blue">Active Rig</label>
            <div class="cluster">
              <select id="rig-select" class="dept-input rig-select" data-re-change="switch-rig">
                <optgroup label="Built-in (read-only)">${builtIns.map(opt)}</optgroup>
                ${saved.length ? html`<optgroup label="Your presets">${saved.map(opt)}</optgroup>` : ''}
              </select>
              ${ro ? html`<span class="tag-xs chip-warn">Built-in • read-only</span>` : html`<span class="tag-xs chip-ok">Editable preset</span>`}
              ${rig.warnings.length ? html`<span class="tag-xs chip-blue">${rig.warnings.length} rig note${rig.warnings.length === 1 ? '' : 's'}</span>` : ''}
            </div>
            <p class="caption text-sec">${summary}</p>
          </div>
          ${actions}
        </div>
        ${ro ? html`
          <div class="rig-banner" role="note">
            <p class="caption-relaxed"><strong>${p.name}</strong> is the department baseline and cannot be edited here, so nobody overwrites it by accident. Duplicate it to change channels, ports, buses, faults or templates — your copy is saved on this device and can be exported as JSON.</p>
            ${btn('duplicate', 'Duplicate to Customize', 'btn-solid')}
          </div>` : ''}
        ${ui.errors.length ? html`<div class="import-errors" role="alert"><strong>Not saved — fix ${ui.errors.length === 1 ? 'this' : 'these'} first:</strong><ul>${ui.errors.slice(0, 12).map(e => html`<li>${e}</li>`)}</ul></div>` : ''}
      </div>`;
  }

  // ── Editor tabs ──
  function consoleTab(p, rig) {
    const dead = new Set(p.faults.deadInputs), deadOut = new Set(p.faults.deadOutputs || []);
    return html`
      <div class="grid-md-halves re-section">
        <fieldset class="re-fieldset">
          <legend class="eyebrow tone-purple">Console</legend>
          <div class="re-grid">
            ${field('Console name', textInput('console.name', p.console.name))}
            ${field('Short name', textInput('console.short', p.console.short))}
            ${field('Model', textInput('console.model', p.console.model))}
            ${field('Full description', textInput('console.full', p.console.full))}
            ${field('Input channels', numInput('console.channelCount', p.console.channelCount, 1, Ed.MAX_CHANNELS))}
            ${field('EQ bands per channel', html`<select class="dept-input" data-fk="console.eqBands">${Array.from({ length: MAX_EQ_BANDS }, (_, i) => i + 1).map(n => html`<option value="${n}"${n === rig.console.eqBands ? html` selected` : ''}>${n} band${n === 1 ? '' : 's'}</option>`)}</select>`)}
            ${field('Bus label prefix', textInput('console.busPrefix', p.console.busPrefix, { max: 12 }))}
            ${field('Scene memory slot', textInput('console.sceneSlot', p.console.sceneSlot))}
            ${field('Faulty faders', textInput('console.brokenFaders', p.faults.brokenFaders.join(', '), { placeholder: 'none, or e.g. 18, 20' }), 're-span')}
          </div>
          <p class="micro text-mut">Fewer channels drops the last ones (and their DCA, template and EQ entries). Fewer EQ bands trims every EQ preset.</p>
        </fieldset>
        <fieldset class="re-fieldset">
          <legend class="eyebrow tone-blue">Stagebox</legend>
          <div class="re-grid">
            ${field('Stagebox name', textInput('stagebox.brand', p.stagebox.brand))}
            ${field('Spec', textInput('stagebox.spec', p.stagebox.spec, { placeholder: 'e.g. 32×8' }))}
            ${field('Input ports', numInput('stagebox.inputCount', p.stagebox.inputCount, 1, Ed.MAX_PORTS))}
            ${field('Output labels', textInput('stagebox.outputPorts', p.stagebox.outputPorts.join(', '), { max: 400, placeholder: 'A, B, C …' }))}
          </div>
          <div class="stack-2 inset-top-sm">
            <span class="re-label">Dead input ports <span class="text-mut">(${dead.size ? rig.faults.deadPortRanges : 'none'})</span></span>
            <div class="re-port-grid" role="group" aria-label="Toggle dead stagebox input ports">${Array.from({ length: p.stagebox.inputCount }, (_, i) => i + 1).map(n => chip(`deadIn.${n}`, dead.has(n), pad2(n), 're-chip--port' + (dead.has(n) ? ' re-chip--dead' : '')))}</div>
            <span class="re-label">Dead output ports <span class="text-mut">(${rig.faults.deadOutputText})</span></span>
            <div class="re-port-grid" role="group" aria-label="Toggle dead stagebox output ports">${p.stagebox.outputPorts.map(l => chip(`deadOut.${l}`, deadOut.has(l), l, 're-chip--port' + (deadOut.has(l) ? ' re-chip--dead' : '')))}</div>
          </div>
          <p class="micro text-mut">A channel on a dead port is soft-patched to a free healthy port by the patch builder. A dead output leaves its bus Open.</p>
        </fieldset>
      </div>`;
  }

  /* Display name: the derived (token-resolved) name — the raw preset name may hold {port:…} placeholders. */
  const chName = (rig, c) => rig.channels.find(x => x.id === c.id)?.name || c.name;

  function portOptions(p, rig, c) {
    const dead = new Set(p.faults.deadInputs);
    const owner = new Map(p.channels.filter(x => x.port != null && x.id !== c.id).map(x => [x.port, x]));
    return html`<option value="local"${c.port == null ? html` selected` : ''}>Local input / no stagebox port</option>${Array.from({ length: p.stagebox.inputCount }, (_, i) => i + 1).map(n => {
      const o = owner.get(n);
      const note = [dead.has(n) ? 'DEAD' : '', o ? `swap with Ch ${pad2(o.ch)} ${chName(rig, o)}` : ''].filter(Boolean).join(' • ');
      return html`<option value="${n}"${c.port === n ? html` selected` : ''}>Port ${pad2(n)}${note ? ` — ${note}` : ''}</option>`;
    })}`;
  }

  function channelCard(p, rig, c, i) {
    const d = rig.channels[i] || {};
    const open = ui.open.has(c.id);
    const port = c.port == null ? 'Local' : `Port ${pad2(c.port)}${d.rerouted ? ' (dead → soft-patch)' : ''}`;
    const dcaOf = p.dcas.filter(x => x.channels.includes(c.id));
    const sum = [port, c.phantom ? '+48V' : '', c.openSlot ? 'Open slot' : (c.defaultOn ? '' : 'Off by default'), dcaOf.map(x => x.name).join(', ')].filter(Boolean).join(' • ');
    const confirming = ui.confirmRemove === c.id;
    return html`
      <details class="re-ch" data-ch="${c.id}"${open ? html` open` : ''}>
        <summary class="re-ch__sum" data-fk="card.${c.id}">
          <span class="re-ch__num tabular">Ch ${pad2(c.ch)}</span>
          ${c.tape ? html`<span class="re-tape re-tape--${c.tape}" title="${c.tape} tape"></span>` : ''}
          <span class="re-ch__name">${d.name || c.name}${c.shortLabel ? html` <span class="text-mut">(${c.shortLabel})</span>` : ''}</span>
          <span class="re-ch__meta text-mut">${sum}</span>
        </summary>
        ${open ? html`<div class="re-ch__body">
          <div class="re-grid re-grid--3">
            ${field('Name', textInput(`ch.${c.id}.name`, c.name))}
            ${field(`Short label (≤${SHORT_LABEL_MAX})`, textInput(`ch.${c.id}.shortLabel`, c.shortLabel || '', { max: SHORT_LABEL_MAX, placeholder: 'Scribble strip' }))}
            ${field('Group', textInput(`ch.${c.id}.group`, c.group || '', { max: 40, placeholder: 'e.g. Drums' }))}
            ${field('Mic / DI', textInput(`ch.${c.id}.mic`, c.mic))}
            ${field('Input', html`<select class="dept-input" data-fk="ch.${c.id}.port">${portOptions(p, rig, c)}</select>`)}
            ${field('Colour tape', html`<select class="dept-input" data-fk="ch.${c.id}.tape"><option value="">No tape</option>${TAPE_COLORS.map(t => html`<option value="${t}"${c.tape === t ? html` selected` : ''}>${t[0].toUpperCase() + t.slice(1)}</option>`)}</select>`)}
            ${field('HPF', textInput(`ch.${c.id}.hpf`, c.hpf, { placeholder: 'e.g. 80 Hz or OFF' }))}
            ${field('Polarity', textInput(`ch.${c.id}.pol`, c.pol, { placeholder: '0° or Ø ON' }))}
            ${field('Gate / expander', textInput(`ch.${c.id}.gateKey`, c.gateKey, { placeholder: 'e.g. Exp 3:1 or OFF' }))}
            ${field('Bus routing note', textInput(`ch.${c.id}.bus`, c.bus), 're-span')}
          </div>
          <div class="cluster">
            ${check(`ch.${c.id}.phantom`, !!c.phantom, '+48V phantom')}
            ${check(`ch.${c.id}.defaultOn`, c.defaultOn, 'On in the default patch')}
            ${check(`ch.${c.id}.openSlot`, !!c.openSlot, 'Open slot (leave unused)')}
          </div>
          ${p.buses.length ? html`<div class="stack-1"><span class="re-label">Bus sends</span><div class="cluster-tight">${p.buses.map(b => chip(`send.${c.id}.${b.id}`, (c.sends || []).includes(b.id), `${p.console.busPrefix} ${b.mix} ${b.name}`))}</div></div>` : ''}
          ${p.dcas.length ? html`<div class="stack-1"><span class="re-label">DCA assignments</span><div class="cluster-tight">${p.dcas.map(x => chip(`chdca.${c.id}.${x.id}`, x.channels.includes(c.id), x.name))}</div></div>` : ''}
          <div class="cluster re-ch__actions">
            ${btn('ch-up', 'Move up', 'btn-subtle', c.id)}
            ${btn('ch-down', 'Move down', 'btn-subtle', c.id)}
            ${btn('ch-insert', 'Insert channel after', 'btn-subtle', c.id)}
            ${confirming
              ? html`<span class="caption-strong tone-danger">Remove Ch ${pad2(c.ch)} ${c.name}? Later channels move up one.</span>${btn('ch-remove-confirm', 'Yes, remove', 're-danger-solid', c.id)}${btn('ch-remove-cancel', 'Keep', 'btn-subtle', c.id)}`
              : removeBtn('ch-remove', c.id, `channel ${c.ch}`)}
          </div>
        </div>` : ''}
      </details>`;
  }

  function channelsTab(p, rig) {
    return html`
      <div class="re-section stack-3">
        <div class="row-between-sm">
          <p class="caption text-sec">${p.channels.length} channels. Open a channel to edit it; numbers follow the order here. Ids stay fixed, so saved patch selections and EQ edits follow a moved channel.</p>
          <div class="cluster">${btn('ch-expand', ui.open.size ? 'Collapse all' : 'Expand all')}${btn('ch-add', 'Add channel', 'btn-solid')}</div>
        </div>
        <div class="re-ch-list">${p.channels.map((c, i) => channelCard(p, rig, c, i))}</div>
      </div>`;
  }

  function busesTab(p, rig) {
    const outByBus = new Map(p.outputs.filter(o => o.bus).map(o => [o.bus, o]));
    const deadOut = new Set(p.faults.deadOutputs || []);
    const freeLabels = p.stagebox.outputPorts.filter(l => !p.outputs.some(o => o.port === l));
    return html`
      <div class="re-section stack-4">
        <div class="stack-2">
          <div class="row-between-sm"><h4 class="eyebrow-lg tone-purple">Console buses (${p.console.busPrefix} labels)</h4>${btn('bus-add', 'Add bus', 'btn-solid')}</div>
          <div class="table-frame"><table class="data-table re-table">
            <thead><tr><th>${p.console.busPrefix} #</th><th>Name</th><th>Note</th><th>Stagebox output</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>${p.buses.map(b => {
              const d = rig.buses.find(x => x.id === b.id) || {};
              const o = outByBus.get(b.id);
              const bus = `${p.console.busPrefix} ${b.mix}`;
              return html`<tr>
                <td class="re-td-num">${numInput(`bus.${b.id}.mix`, b.mix, 1, 256, `${bus}: number`)}</td>
                <td>${textInput(`bus.${b.id}.name`, b.name, { label: `${bus}: name` })}</td>
                <td>${textInput(`bus.${b.id}.note`, b.note, { max: 200, label: `${bus}: note` })}</td>
                <td><select class="dept-input" data-fk="bus.${b.id}.output" aria-label="Stagebox output for ${bus}"><option value="">Not routed</option>${p.stagebox.outputPorts.map(l => html`<option value="${l}"${o && o.port === l ? html` selected` : ''}>Out ${l}${deadOut.has(l) ? ' (dead)' : ''}</option>`)}</select></td>
                <td><div class="cluster-tight">${check(`bus.${b.id}.faulty`, d.faulty, 'Faulty')}<span class="tag-xs ${d.status === 'ACTIVE' ? 'chip-ok' : 'chip-warn'}">${d.status}</span></div></td>
                <td>${removeBtn('bus-remove', b.id, bus)}</td>
              </tr>`;
            })}</tbody>
          </table></div>
        </div>
        <div class="stack-2">
          <div class="row-between-sm">
            <h4 class="eyebrow-lg tone-blue">Stagebox outputs</h4>
            ${freeLabels.length ? html`<div class="cluster"><label class="sr-only" for="rig-add-output">Free output label</label><select id="rig-add-output" class="dept-input" data-fk="addOutput">${freeLabels.map(l => html`<option value="${l}">Out ${l}</option>`)}</select>${btn('out-add', 'Add output', 'btn-solid')}</div>` : html`<span class="caption text-mut">Every output label is in use.</span>`}
          </div>
          <div class="table-frame"><table class="data-table re-table">
            <thead><tr><th>Out</th><th>Name</th><th>Role</th><th>Source</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>${p.outputs.map(o => {
              const d = rig.outputs.find(x => x.id === o.id) || {};
              return html`<tr>
                <td class="caption-bold">${o.port}${d.dead ? html` <span class="tag-xs chip-warn">dead</span>` : ''}</td>
                <td>${textInput(`out.${o.id}.name`, o.name, { label: `Output ${o.port}: name` })}</td>
                <td>${textInput(`out.${o.id}.role`, o.role, { label: `Output ${o.port}: role` })}</td>
                <td>${o.bus ? html`<span class="caption-strong">${d.busLabel || o.bus}</span>` : textInput(`out.${o.id}.consoleOut`, o.consoleOut, { placeholder: 'e.g. Aux / Event Dependent', label: `Output ${o.port}: source` })}</td>
                <td>${removeBtn('out-remove', o.id, `output ${o.port}`)}</td>
              </tr>`;
            })}</tbody>
          </table></div>
        </div>
      </div>`;
  }

  const channelChips = (p, rig, prefix, on) => html`<div class="re-chip-grid">${p.channels.map(c => chip(`${prefix}.${c.id}`, on(c), `${pad2(c.ch)} ${c.shortLabel || chName(rig, c)}`))}</div>`;

  function dcasTab(p, rig) {
    return html`
      <div class="re-section stack-3">
        <div class="row-between-sm"><p class="caption text-sec">Tap channels to add them to a DCA or take them out.</p>${btn('dca-add', 'Add DCA', 'btn-solid')}</div>
        ${p.dcas.length ? p.dcas.map(d => html`
          <div class="dept-subtle-box stack-2">
            <div class="row-between-sm">${field('DCA name', textInput(`dca.${d.id}.name`, d.name))}<div class="cluster"><span class="tag-xs chip-blue">${d.channels.length} ch</span>${removeBtn('dca-remove', d.id, d.name)}</div></div>
            ${channelChips(p, rig, `dca.${d.id}.ch`, c => d.channels.includes(c.id))}
          </div>`) : html`<p class="caption text-mut">No DCAs yet.</p>`}
      </div>`;
  }

  function crewTab(p) {
    return html`
      <div class="re-section stack-3">
        <div class="row-between-sm"><p class="caption text-sec">Roles new service plans start with. Each role keeps a fixed id that plan crew assignments use.</p>${btn('crew-add', 'Add role', 'btn-solid')}</div>
        <div class="table-frame"><table class="data-table re-table">
          <thead><tr><th>Role</th><th>Default person / note</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${p.crewRoles.map(r => html`<tr><td>${textInput(`crew.${r.id}.role`, r.role, { label: `Role name: ${r.role}` })}</td><td>${textInput(`crew.${r.id}.person`, r.person, { label: `${r.role}: default person or note` })}</td><td>${removeBtn('crew-remove', r.id, r.role)}</td></tr>`)}</tbody>
        </table></div>
      </div>`;
  }

  function templatesTab(p, rig) {
    const entries = Object.entries(p.patchPresets);
    return html`
      <div class="re-section stack-3">
        <div class="row-between-sm"><p class="caption text-sec">Service templates are the Event Patch Presets below: one tap selects their channels. Channels without a working port are skipped.</p>${btn('tpl-add', 'Add template', 'btn-solid')}</div>
        ${entries.length ? entries.map(([key, pp]) => {
          const mode = Array.isArray(pp.channels) ? 'custom' : pp.channels;
          const count = (rig.patchPresets[key] || { channels: [] }).channels.length;
          return html`
            <div class="dept-subtle-box stack-2">
              <div class="re-grid re-grid--3">
                ${field('Template name', textInput(`tpl.${key}.label`, pp.label))}
                ${field('Channels', html`<select class="dept-input" data-fk="tpl.${key}.mode">${Object.entries(Ed.TEMPLATE_MODES).map(([m, label]) => html`<option value="${m}"${m === mode ? html` selected` : ''}>${label}</option>`)}</select>`)}
                <div class="cluster re-tpl-meta"><span class="tag-xs chip-ok">${count} inputs</span>${removeBtn('tpl-remove', key, pp.label)}</div>
              </div>
              ${mode === 'custom' ? channelChips(p, rig, `tpl.${key}.ch`, c => pp.channels.includes(c.id)) : ''}
            </div>`;
        }) : html`<p class="caption text-mut">No templates yet.</p>`}
      </div>`;
  }

  function editorHTML(p, rig) {
    const body = { console: consoleTab, channels: channelsTab, buses: busesTab, dcas: dcasTab, crew: crewTab, templates: templatesTab }[ui.tab](p, rig);
    return html`
      <div class="dept-card stack-4 rig-editor">
        <div class="panel-bar-sm">
          <div>
            <span class="eyebrow tone-ok">Rig Editor</span>
            <h3 class="card-title-kicked text-main">Edit “${p.name}”</h3>
            <p class="caption text-sec">Changes save as you go and redraw the whole portal from the edited rig.</p>
          </div>
        </div>
        <div class="cluster re-tabs" role="tablist" aria-label="Rig editor sections">${TABS.map(([id, label]) => html`<button type="button" role="tab" id="re-tab-${id}" aria-selected="${ui.tab === id ? 'true' : 'false'}" tabindex="${ui.tab === id ? '0' : '-1'}" aria-controls="re-panel" class="seg-btn ${ui.tab === id ? 'is-on' : 'btn-subtle'}" data-re="tab" data-arg="${id}">${label}</button>`)}</div>
        <div id="re-panel" role="tabpanel" aria-labelledby="re-tab-${ui.tab}">${body}</div>
        ${rig.warnings.length ? html`<details class="re-notes"><summary class="caption-strong">Rig notes (${rig.warnings.length}) — saved, but worth checking</summary><ul class="caption text-sec">${rig.warnings.slice(0, 40).map(w => html`<li>${w}</li>`)}</ul></details>` : ''}
      </div>`;
  }

  // ── Render (keeps focus on the same control across redraws) ──
  const OPENED_BY = { 'ch-remove-cancel': 'ch-remove', 'delete-cancel': 'delete', 'rename-cancel': 'rename' };
  function render() {
    if (!root) return;
    const rig = getRig();
    const p = activePreset();
    if (!p) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const fk = focused && (focused.getAttribute('data-fk') || (focused.getAttribute('data-re') ? `re:${focused.getAttribute('data-re')}:${focused.getAttribute('data-arg') || ''}` : focused.id ? `#${focused.id}` : null));
    // Where the control sat, in case the redraw removes it: its place among the same buttons, and its channel card.
    const re = focused ? focused.getAttribute('data-re') : null;
    const sameButtons = () => (re ? [...root.querySelectorAll(`[data-re="${CSS.escape(re)}"]`)] : []);
    const at = sameButtons().indexOf(focused);
    const cardAt = focused ? [...root.querySelectorAll('.re-ch')].indexOf(focused.closest('.re-ch')) : -1;
    root.innerHTML = String(html`${barHTML(rig)}${readOnly() ? '' : editorHTML(p, rig)}`);
    let el = null;
    if (fk) {
      if (fk.startsWith('re:')) { const arg = fk.split(':')[2]; el = root.querySelector(`[data-re="${CSS.escape(re)}"][data-arg="${CSS.escape(arg)}"]`); }
      else if (fk.startsWith('#')) el = document.getElementById(fk.slice(1));
      else el = root.querySelector(`[data-fk="${CSS.escape(fk)}"]`);
    }
    // The clicked control is gone. It opened a form or confirmation: focus what replaced it. It closed one: back to
    // the button that opened it. It removed a row: the next row (or channel). Otherwise the open tab, or the rig list.
    if (!el && focused) {
      if (ui.renaming) { el = document.getElementById('rig-rename-input'); if (el) el.select(); }
      else if (ui.confirmDelete) el = root.querySelector('[data-re="delete-cancel"]');
      else if (ui.confirmRemove) el = root.querySelector(`[data-re="ch-remove-cancel"][data-arg="${CSS.escape(ui.confirmRemove)}"]`);
      else {
        const opener = OPENED_BY[re] || (focused.closest('[data-re-form="rename"]') ? 'rename' : null);
        const next = sameButtons(), cards = root.querySelectorAll('.re-ch__sum');
        if (opener) el = root.querySelector(`[data-re="${opener}"]${re === 'ch-remove-cancel' ? `[data-arg="${CSS.escape(focused.getAttribute('data-arg'))}"]` : ''}`);
        el = el || next[Math.min(at, next.length - 1)] || (cardAt >= 0 && cards[Math.min(cardAt, cards.length - 1)])
          || root.querySelector('.re-tabs [aria-selected="true"]') || document.getElementById('rig-select');
      }
    }
    if (el) el.focus({ preventScroll: true });
  }

  // ── Events ──
  function onChange(el) {
    const fk = el.getAttribute('data-fk');
    if (el.getAttribute('data-re-change') === 'switch-rig') { switchRig(el.value); return; }
    if (!fk || fk === 'rename' || fk === 'addOutput') return;
    const v = el.type === 'checkbox' ? el.checked : el.value;
    const [kind, a, b] = fk.split('.');
    const ok = msg => commit(msg.fn, msg.toast);
    switch (kind) {
      case 'console':
        if (a === 'channelCount') return ok({ fn: p => Ed.setChannelCount(p, v), toast: `Console now has ${v} channels` });
        if (a === 'eqBands') return ok({ fn: p => Ed.setEqBands(p, v), toast: `${v} EQ bands per channel` });
        if (a === 'brokenFaders') return ok({ fn: p => Ed.setBrokenFaders(p, v) });
        return ok({ fn: p => Ed.setConsoleField(p, a, v) });
      case 'stagebox':
        if (a === 'inputCount') return ok({ fn: p => Ed.setInputCount(p, v), toast: `Stagebox now has ${v} inputs` });
        if (a === 'outputPorts') return ok({ fn: p => Ed.setOutputPorts(p, v) });
        return ok({ fn: p => Ed.setStageboxField(p, a, v) });
      case 'ch': return ok({ fn: p => Ed.updateChannel(p, a, b, v) });
      case 'bus':
        if (b === 'output') return ok({ fn: p => Ed.setBusOutput(p, a, v || null) });
        if (b === 'faulty') return ok({ fn: p => Ed.setBusFaulty(p, a, v) });
        return ok({ fn: p => Ed.updateBus(p, a, b, v) });
      case 'out': return ok({ fn: p => Ed.updateOutput(p, a, b, v) });
      case 'dca': if (b === 'name') return ok({ fn: p => Ed.renameDca(p, a, v) }); return;
      case 'crew': return ok({ fn: p => Ed.updateCrewRole(p, a, b, v) });
      case 'tpl':
        if (b === 'label') return ok({ fn: p => Ed.updatePatchPresetLabel(p, a, v) });
        if (b === 'mode') return ok({ fn: p => Ed.setPatchPresetMode(p, a, v) });
    }
  }

  function onChip(fk) {
    const parts = fk.split('.');
    const [kind] = parts;
    if (kind === 'deadIn') return commit(p => Ed.toggleDeadInput(p, Number(parts[1])));
    if (kind === 'deadOut') return commit(p => Ed.toggleDeadOutput(p, parts.slice(1).join('.')));
    if (kind === 'send') return commit(p => Ed.toggleChannelSend(p, parts[1], parts[2]));
    if (kind === 'chdca') return commit(p => Ed.toggleDcaChannel(p, parts[2], parts[1]));
    if (kind === 'dca' && parts[2] === 'ch') return commit(p => Ed.toggleDcaChannel(p, parts[1], parts[3]));
    if (kind === 'tpl' && parts[2] === 'ch') return commit(p => Ed.togglePatchPresetChannel(p, parts[1], parts[3]));
  }

  /* Removals that ask first: what to name in the dialog, and the edit. find() runs again on confirm. */
  const byItemId = (list, id) => list.find(x => x.id === id);
  const REMOVALS = {
    'bus-remove': {
      what: 'bus', find: (p, id) => byItemId(p.buses, id), name: (b, p) => `${p.console.busPrefix} ${b.mix} ${b.name}`,
      effect: 'Its stagebox output is left unassigned and its channel sends are dropped.', edit: Ed.removeBus, done: 'Bus removed'
    },
    'out-remove': { what: 'stagebox output', find: (p, id) => byItemId(p.outputs, id), name: o => `Out ${o.port} ${o.name}`, edit: Ed.removeOutput, done: 'Output removed' },
    'dca-remove': { what: 'DCA', find: (p, id) => byItemId(p.dcas, id), name: d => d.name, effect: 'Its channels stay in the rig.', edit: Ed.removeDca, done: 'DCA removed' },
    'crew-remove': { what: 'crew role', find: (p, id) => byItemId(p.crewRoles, id), name: r => r.role, effect: 'Existing plans keep their crew.', edit: Ed.removeCrewRole, done: 'Crew role removed' },
    'tpl-remove': {
      what: 'service template', find: (p, key) => (Object.prototype.hasOwnProperty.call(p.patchPresets, key) ? p.patchPresets[key] : undefined), name: t => t.label,
      edit: Ed.removePatchPreset, done: 'Service template removed'
    }
  };
  function askRemove(re, arg) {
    const r = REMOVALS[re], rigId = activeId(), p = activePreset();
    const item = r.find(p, arg);
    if (!item) return render();
    confirmAction({
      title: `Remove this ${r.what}?`,
      body: `“${r.name(item, p)}” will be removed from “${p.name}”. ${r.effect ? r.effect + ' ' : ''}This cannot be undone.`,
      label: 'Remove',
      onConfirm: () => {
        if (activeId() !== rigId || !r.find(activePreset(), arg)) { toast(`That ${r.what} is no longer in the active rig. Nothing was removed.`); render(); return; }
        commit(q => r.edit(q, arg), r.done);
      }
    });
  }

  function onAction(re, arg) {
    if (Object.prototype.hasOwnProperty.call(REMOVALS, re)) return askRemove(re, arg);
    switch (re) {
      case 'duplicate': return duplicateActive();
      case 'rename': ui.renaming = true; ui.confirmDelete = false; return render();
      case 'rename-cancel': ui.renaming = false; return render();
      case 'delete': ui.confirmDelete = true; ui.renaming = false; return render();
      case 'delete-cancel': ui.confirmDelete = false; return render();
      case 'delete-confirm': return deleteActive();
      case 'export': return exportActive();
      case 'import': return openImport();
      case 'tab': ui.tab = TABS.some(([id]) => id === arg) ? arg : 'console'; ui.errors = []; return render();
      case 'ch-expand':
        if (ui.open.size) ui.open.clear(); else activePreset().channels.forEach(c => ui.open.add(c.id));
        return render();
      case 'ch-add': {
        let id = null;
        if (commit(p => { const r = Ed.addChannel(p); id = r.id; return r.preset; }, 'Channel added')) { ui.open.add(id); render(); }
        return;
      }
      case 'ch-insert': {
        let id = null;
        if (commit(p => { const r = Ed.addChannel(p, { afterId: arg }); id = r.id; return r.preset; }, 'Channel inserted')) { ui.open.add(id); render(); }
        return;
      }
      case 'ch-up': return commit(p => Ed.moveChannel(p, arg, -1));
      case 'ch-down': return commit(p => Ed.moveChannel(p, arg, 1));
      case 'ch-remove': ui.confirmRemove = arg; return render();
      case 'ch-remove-cancel': ui.confirmRemove = null; return render();
      case 'ch-remove-confirm': ui.confirmRemove = null; ui.open.delete(arg); return commit(p => Ed.removeChannel(p, arg), 'Channel removed');
      case 'bus-add': return commit(p => Ed.addBus(p).preset, 'Bus added');
      case 'out-add': {
        const sel = root.querySelector('[data-fk="addOutput"]');
        if (sel) commit(p => Ed.addOutput(p, sel.value).preset, `Output ${sel.value} added`);
        return;
      }
      case 'dca-add': return commit(p => Ed.addDca(p).preset, 'DCA added');
      case 'crew-add': return commit(p => Ed.addCrewRole(p).preset, 'Crew role added');
      case 'tpl-add': return commit(p => Ed.addPatchPreset(p).preset, 'Service template added');
    }
  }

  /* A text field's 'change' fires on blur — BEFORE focus reaches the next field (Tab) and between the
     mousedown and click on the next control. Redrawing right then would replace that control mid-gesture
     (the click is lost, focus falls to <body>). So a change is applied once focus has moved and any
     pointer press has finished; render() then puts focus back on the control the user went to. */
  let pointerDown = false;
  const pending = [];
  const flush = () => { while (pending.length) onChange(pending.shift()); };
  document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  document.addEventListener('pointerup', () => { pointerDown = false; setTimeout(flush, 0); }, true);
  document.addEventListener('pointercancel', () => { pointerDown = false; setTimeout(flush, 0); }, true);

  if (root) {
    root.addEventListener('change', e => {
      const el = e.target.closest('[data-fk], [data-re-change]');
      if (!el || !root.contains(el)) return;
      pending.push(el);
      if (!pointerDown) setTimeout(flush, 0);
    });
    root.addEventListener('click', e => {
      const a = e.target.closest('[data-re]');
      if (a && root.contains(a)) { onAction(a.getAttribute('data-re'), a.getAttribute('data-arg') || ''); return; }
      const c = e.target.closest('button[data-fk]');
      if (c && root.contains(c)) onChip(c.getAttribute('data-fk'));
    });
    /* Section tabs = WAI-ARIA tabs with automatic activation (like the Reference sub-tabs): Left / Right wrap
       around, Home and End jump, and only the open tab is a Tab stop. */
    root.addEventListener('keydown', e => {
      const tab = e.target.closest('.re-tabs [role="tab"]');
      if (!tab || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const i = TABS.findIndex(([id]) => id === tab.getAttribute('data-arg')), n = TABS.length;
      const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      const id = TABS[j][0];
      onAction('tab', id);
      document.getElementById(`re-tab-${id}`)?.focus();
    });
    root.addEventListener('submit', e => {
      const f = e.target.closest('[data-re-form="rename"]');
      if (!f) return;
      e.preventDefault();
      renameActive(document.getElementById('rig-rename-input').value);
    });
    // Remember which channel cards are open; a closed card's form is not drawn (lighter redraws).
    root.addEventListener('toggle', e => {
      const d = e.target;
      if (!(d instanceof HTMLDetailsElement) || !d.dataset.ch) return;
      const was = ui.open.has(d.dataset.ch);
      if (d.open) ui.open.add(d.dataset.ch); else ui.open.delete(d.dataset.ch);
      if (d.open && !was) render();
    }, true);
  }

  return { render };
}
