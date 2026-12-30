/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/gear.js  — tool 7: Gear
   Stage mic colour-tape standard (built for the active rig), the equipment & cable health registry
   (gearInventory) and the department handbook downloads (also used by Recording & Mastering's SOP button).
   ========================================================= */
import { html, downloadBlob } from '../../core.js';
import { fresh, byId, keepFocus } from '../helpers.js';

const TAPE_TONES = {
  danger: ['accent-top-danger', 'fill-danger'], blue: ['accent-blue', 'fill-blue'], ok: ['accent-top-ok', 'fill-ok'],
  warn: ['accent-top-warn', 'fill-amber'], purple: ['accent-top-purple', 'fill-purple']
};
const GEAR_STATES = ['Healthy', 'Needs Attention', 'Faulty / Bypassed'];

export function createGear(ctx) {
  const { portalState, toast } = ctx;
  let gearInventory = [];

  function readState() {
    gearInventory = portalState.get('gearInventory', fresh(ctx.content.DEFAULT_GEAR));
    if (!gearInventory.length) gearInventory = fresh(ctx.content.DEFAULT_GEAR);
  }

  /* Stage mic colour-tape cards (data/content/defaults.js MIC_COLOR_CODES, resolved for this rig). */
  function renderMicColorCodes() {
    const grid = byId('mic-color-grid');
    if (!grid) return;
    const codes = ctx.content.MIC_COLOR_CODES;
    if (!codes.length) {
      grid.innerHTML = html`<p class="caption text-mut">No colour-tape cards for this rig. Give channels a tape colour in the Rig Editor (Rig &amp; Patch) to list them here.</p>`;
      return;
    }
    grid.innerHTML = html`${codes.map(m => {
      const [card, badge] = TAPE_TONES[m.tone] || TAPE_TONES.blue;
      return html`
        <div class="dept-subtle-box accent-top ${card} stack-2">
          <div class="row-between">
            <span class="ref-badge ${badge}">${m.tape}</span>
            <span class="caption-strong text-mut">${m.where}</span>
          </div>
          <h4 class="item-title text-main">${m.title}</h4>
          <p class="caption text-sec">${m.body}</p>
        </div>
      `;
    })}`;
  }

  function renderGearInventory() {
    const tbody = byId('gear-inventory-body');
    if (!tbody) return;
    keepFocus(tbody, () => { tbody.innerHTML = html`${gearInventory.map(g => {
      const pill = g.status === 'Healthy' ? 'state-ok' : (g.status === 'Needs Attention' ? 'state-warn' : 'state-danger');
      return html`<tr><td class="caption-bold tone-blue">${g.id}</td><td class="emph text-main">${g.name}</td><td class="text-sec">${g.role}</td><td class="text-sec cell-wide">${g.note}</td><td><button type="button" data-action="toggle-gear-status" data-arg="${g.id}" class="status-btn ${pill}">${g.status}</button></td></tr>`;
    })}`; });
  }

  /* Cycle one gear item's status, found by its stable id (never by list position: another tab or a
     restore can reorder or shorten the list between render and click). */
  function toggleGearStatus(gearId) {
    const item = gearInventory.find(g => g.id === gearId);
    if (!item) { renderGearInventory(); return; }
    item.status = GEAR_STATES[(GEAR_STATES.indexOf(item.status) + 1) % GEAR_STATES.length];
    portalState.set('gearInventory', gearInventory);
    renderGearInventory();
    toast(`${item.id} status updated`);
  }

  function downloadDeptDoc(docKey) {
    const d = ctx.content.DEPT_DOCS[docKey];
    if (!d) return;
    downloadBlob(new Blob([d.content], { type: 'text/markdown;charset=utf-8;' }), d.fname);
    toast('Downloaded ' + d.fname);
  }

  return {
    id: 'gear',
    readState,
    renderRig: renderMicColorCodes,
    render: renderGearInventory,
    exportState: () => ({ gearInventory }),
    actions: {
      'toggle-gear-status': toggleGearStatus,
      'download-doc': downloadDeptDoc
    }
  };
}
