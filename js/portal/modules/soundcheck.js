/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/soundcheck.js  — tool 4: Soundcheck
   Pre-service checklist built for the active rig (data/content/checklists.js), its ticks, the All /
   Remaining / Critical filter (pref) and the readiness progress bar.
   Ticks belong to a service plan: planChecks { [plan id]: { [item id]: boolean } }. The screen shows the plan
   open in this tab (ctx.getActiveEvent()) and is redrawn when it opens, when the plan changes and when
   another tab saves. A plan keeps its ticks until they are reset here.
   ========================================================= */
import { html, rawHTML } from '../../core.js';
import { byId, confirmAction, keepFocus } from '../helpers.js';

const FILTER_BUTTONS = { ALL: 'chk-filter-all', TODO: 'chk-filter-todo', CRITICAL: 'chk-filter-critical' };

export function createSoundcheck(ctx) {
  const { portalState, toast } = ctx;
  let planChecks = {};
  let checklistFilter = portalState.getPref('checklistFilter', 'ALL');

  function readState() { planChecks = portalState.get('planChecks', {}); }
  const checksOf = planId => (Object.hasOwn(planChecks, planId) ? planChecks[planId] : {});
  function saveChecks(planId, checks) {
    portalState.set('planChecks', { ...planChecks, [planId]: checks });
    readState(); // with the ticks another tab saved meanwhile
    renderChecklist();
  }
  function readPrefs() { checklistFilter = portalState.getPref('checklistFilter', checklistFilter); }

  function renderChecklist() {
    const container = byId('checklist-phases-container');
    if (!container) return;
    const plan = ctx.getActiveEvent();
    const checkedItems = checksOf(plan?.id);
    byId('checklist-plan-name').textContent = plan ? plan.name : '';
    const phases = ctx.content.CHECKLIST_PHASES;
    let total = 0, done = 0;
    phases.forEach(p => p.items.forEach(it => { total++; if (checkedItems[it.id]) done++; }));
    const pct = total ? Math.round((done / total) * 100) : 0;
    byId('checklist-progress-text').textContent = `${done} / ${total} Steps Completed (${pct}%)`;
    byId('checklist-progress-bar').style.setProperty('--pct', pct + '%');
    // Ticking a step under "Remaining" removes it: focus moves to the next one, or to the filter when none is left.
    keepFocus(container, () => { container.innerHTML = html`${phases.map(p => {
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
    })}`; }, () => byId(FILTER_BUTTONS[checklistFilter]));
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
    const plan = ctx.getActiveEvent();
    if (!plan) return;
    const { id, name } = plan;
    const n = Object.values(checksOf(id)).filter(Boolean).length;
    if (!n) { toast('Nothing to reset: no soundcheck steps are ticked for this plan.'); return; }
    confirmAction({
      title: 'Reset the soundcheck checklist?',
      body: `${n} ticked step${n === 1 ? '' : 's'} will be cleared for “${name}”. Other plans keep theirs. This cannot be undone.`,
      label: 'Reset Checks',
      onConfirm: () => { saveChecks(id, {}); toast(`Soundcheck checklist reset for ${name}`); }
    });
  }

  return {
    id: 'checklist',
    readState, readPrefs,
    render() { setChecklistFilter(checklistFilter); },
    onShow: renderChecklist, onPlanSwitch: renderChecklist,
    exportState: () => ({ planChecks }),
    actions: {
      'checklist-filter': setChecklistFilter,
      'reset-checklist': askReset
    },
    changeActions: {
      'toggle-check-item': (itemId, el) => {
        const plan = ctx.getActiveEvent();
        if (plan) saveChecks(plan.id, { ...checksOf(plan.id), [itemId]: el.checked });
      }
    }
  };
}
