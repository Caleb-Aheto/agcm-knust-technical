/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/soundcheck.js  — tool 4: Soundcheck
   Pre-service checklist built for the active rig (data/content/checklists.js), its ticks
   (checkedItems), the All / Remaining / Critical filter (pref) and the readiness progress bar.
   ========================================================= */
import { html, rawHTML } from '../../core.js';
import { byId, confirmAction } from '../helpers.js';

const FILTER_BUTTONS = { ALL: 'chk-filter-all', TODO: 'chk-filter-todo', CRITICAL: 'chk-filter-critical' };

export function createSoundcheck(ctx) {
  const { portalState, toast } = ctx;
  let checkedItems = {};
  let checklistFilter = portalState.getPref('checklistFilter', 'ALL');

  function readState() { checkedItems = portalState.get('checkedItems', {}); }
  function readPrefs() { checklistFilter = portalState.getPref('checklistFilter', checklistFilter); }

  function renderChecklist() {
    const container = byId('checklist-phases-container');
    if (!container) return;
    const phases = ctx.content.CHECKLIST_PHASES;
    let total = 0, done = 0;
    phases.forEach(p => p.items.forEach(it => { total++; if (checkedItems[it.id]) done++; }));
    const pct = total ? Math.round((done / total) * 100) : 0;
    byId('checklist-progress-text').textContent = `${done} / ${total} Steps Completed (${pct}%)`;
    byId('checklist-progress-bar').style.setProperty('--pct', pct + '%');
    container.innerHTML = html`${phases.map(p => {
      const items = p.items.filter(it => !(checklistFilter === 'TODO' && checkedItems[it.id]) && !(checklistFilter === 'CRITICAL' && !it.critical));
      return html`
        <div class="dept-card stack-4">
          <h3 class="phase-title text-main">${p.phase}</h3>
          <div class="stack-3">
            ${items.map(it => {
              const isDone = !!checkedItems[it.id];
              return html`
                <label class="check-item ${isDone ? 'check-item--done' : 'check-item--todo'}">
                  <input type="checkbox" ${isDone ? rawHTML('checked') : ''} data-change-action="toggle-check-item" data-arg="${it.id}" class="check-box" />
                  <div class="body-sm-relaxed ${isDone ? 'is-done-text text-mut' : 'text-main'}">
                    ${it.text}
                    ${it.critical ? html`<span class="checklist-flag">CRITICAL</span>` : ''}
                  </div>
                </label>
              `;
            })}
          </div>
        </div>
      `;
    })}`;
  }

  function setChecklistFilter(f) {
    checklistFilter = Object.prototype.hasOwnProperty.call(FILTER_BUTTONS, f) ? f : 'ALL';
    portalState.setPref('checklistFilter', checklistFilter);
    Object.entries(FILTER_BUTTONS).forEach(([k, id]) => {
      const b = byId(id);
      if (!b) return;
      if (k === checklistFilter) b.className = 'chip-btn is-on';
      else if (k === 'CRITICAL') b.className = 'chip-btn soft-warn';
      else b.className = 'chip-btn btn-subtle';
    });
    renderChecklist();
  }

  function askReset() {
    const n = Object.values(checkedItems).filter(Boolean).length;
    if (!n) { toast('Nothing to reset: no soundcheck steps are ticked.'); return; }
    confirmAction({
      title: 'Reset the soundcheck checklist?',
      body: `${n} ticked step${n === 1 ? '' : 's'} will be cleared. This cannot be undone.`,
      label: 'Reset Checks',
      onConfirm: () => { checkedItems = {}; portalState.set('checkedItems', checkedItems); renderChecklist(); toast('Soundcheck checklist reset'); }
    });
  }

  return {
    id: 'checklist',
    readState, readPrefs,
    render() { setChecklistFilter(checklistFilter); },
    exportState: () => ({ checkedItems }),
    actions: {
      'checklist-filter': setChecklistFilter,
      'reset-checklist': askReset
    },
    changeActions: {
      'toggle-check-item': id => { checkedItems[id] = !checkedItems[id]; portalState.set('checkedItems', checkedItems); renderChecklist(); }
    }
  };
}
