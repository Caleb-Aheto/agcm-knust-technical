/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/planner.js  — tool 1: Planner
   Service plans (eventsList / activeEventId), crew roster, live Order of Service cue sheet with its
   Now / Next strip, the new-plan, add-cue, delete-plan and remove-cue dialogs (native <dialog>), the WhatsApp
   run-sheet and the printable cue-sheet header.
   Every other module reads the open plan through ctx.getActiveEvent(). Which plan is open belongs to this
   browser tab (PortalState.openPlanId); saves are merged with what other tabs saved meanwhile.
   ========================================================= */
import { html, rawHTML, copyText, openDialog, closeDialog } from '../../core.js';
import { LIMITS, clipText } from '../schema.js';
import { fresh, fillVenueSelect, byId, requireFields, resetFields, confirmAction } from '../helpers.js';

export function createPlanner(ctx) {
  const { portalState, toast } = ctx;
  let eventsList = [], activeEventId = '';
  let dialogPlanId = ''; // the plan the add-cue / delete-plan dialog was opened for

  function readState() {
    eventsList = portalState.get('eventsList', fresh(ctx.content.DEFAULT_EVENTS));
    activeEventId = portalState.openPlanId(eventsList);
  }

  const getActiveEvent = () => eventsList.find(e => e.id === activeEventId) || eventsList[0];

  function saveEvents() {
    portalState.update({ eventsList, activeEventId });
    // Adopt the stored copy: PortalState fills in new cue ids, crew roleIds and the plan's rigId, and merges
    // what another tab saved meanwhile.
    eventsList = portalState.get('eventsList', eventsList);
    activeEventId = portalState.openPlanId(eventsList);
  }
  const planById = id => eventsList.find(e => e.id === id);

  function render() {
    const sel = byId('event-selector');
    if (sel) sel.innerHTML = html`${eventsList.map(e => html`<option value="${e.id}" ${e.id === activeEventId ? rawHTML('selected') : ''}>${e.name}</option>`)}`;
    const ev = getActiveEvent();
    if (!ev) return;

    byId('planner-event-type').textContent = ev.type;
    byId('ev-name').value = ev.name;
    fillVenueSelect(byId('ev-venue'), ev.venue, ctx.CFG.venues);
    byId('ev-time').value = ev.time;
    byId('ev-notes').value = ev.notes;

    // Crew inputs and cue buttons carry the stable roleId / cue id (never an array index), so an edit
    // always lands on the right row even after another tab or a restore reorders the list.
    const crewGrid = byId('crew-roster-grid');
    if (crewGrid) {
      crewGrid.innerHTML = html`${ev.crew.map(c => html`
        <div class="dept-subtle-box col-stack">
          <label class="micro-label tone-blue" for="crew-person-${c.roleId}">${c.role}</label>
          <input type="text" id="crew-person-${c.roleId}" value="${c.person}" maxlength="80" data-input-action="update-crew-member" data-arg="${c.roleId}" class="dept-input caption-strong" />
        </div>
      `)}`;
    }

    const cueBody = byId('cue-sheet-body');
    if (cueBody) {
      cueBody.innerHTML = html`${ev.cues.map(c => {
        const pill = c.status === 'LIVE NOW' ? 'state-live' : (c.status === 'Done' ? 'state-ok' : 'state-next');
        return html`
          <tr class="${c.status === 'LIVE NOW' ? 'is-live' : (c.status === 'Done' ? 'is-done' : '')}">
            <td class="cell-key text-main tabular" data-label="Time">${c.time}</td>
            <td class="emph text-main" data-label="Segment">${c.seg}</td>
            <td class="text-sec" data-label="Lead">${c.lead}</td>
            <td class="text-sec cell-narrow" data-label="FOH &amp; mic">${c.audio}</td>
            <td class="text-sec cell-narrow" data-label="Recording">${c.media}</td>
            <td data-label="Status"><button type="button" data-action="cycle-cue" data-arg="${c.id}" class="cue-status ${pill}" aria-label="${c.seg}: ${c.status}. Advance status">${c.status}</button></td>
            <td data-label=""><button type="button" data-action="remove-cue" data-arg="${c.id}" class="link-danger" aria-label="Remove cue: ${c.seg}">Remove</button></td>
          </tr>
        `;
      })}`;
    }
    renderNowNext(ev);
  }

  /* Now / Next: the live cue (or, before the service, the first upcoming one) and the cue after it. */
  function renderNowNext(ev) {
    const box = byId('cue-now');
    if (!box) return;
    const cues = ev.cues;
    const liveIdx = cues.findIndex(c => c.status === 'LIVE NOW');
    const nextIdx = cues.findIndex((c, i) => i > liveIdx && c.status === 'Upcoming');
    const live = liveIdx === -1 ? null : cues[liveIdx];
    const next = nextIdx === -1 ? null : cues[nextIdx];
    const done = cues.filter(c => c.status === 'Done').length;
    const slot = (label, c, cls) => html`
      <div class="cue-now__slot ${cls}">
        <span class="cue-now__lbl">${label}</span>
        ${c ? html`<span class="cue-now__seg">${c.seg}</span><span class="cue-now__meta tabular">${c.time} · ${c.audio}</span>`
            : html`<span class="cue-now__seg cue-now__seg--empty">${label === 'Now' ? 'Nothing live yet' : 'End of order'}</span>`}
      </div>`;
    box.innerHTML = html`
      ${slot('Now', live, live ? 'is-live' : '')}
      ${slot('Next', next, '')}
      <div class="cue-now__count tabular"><b>${done}</b> / ${cues.length}<span>cues done</span></div>
      ${next ? html`<button type="button" data-action="advance-cue" class="btn cue-now__go">${live ? 'Next cue' : 'Go live'}</button>` : ''}`;
  }

  // New-plan venue list from the active rig (the open plan's own venue select is filled by render()).
  function renderRig() { fillVenueSelect(byId('new-ev-venue'), ctx.CFG.primaryVenue, ctx.CFG.venues); }

  function selectEvent(id) {
    portalState.set('activeEventId', id); // this tab only: other tabs keep their own open plan
    activeEventId = id;
    render();
    ctx.planSwitched();
  }

  /* One cue is LIVE NOW at a time: going live finishes the cue that was live. */
  function setCueStatus(ev, cue, status) {
    if (status === 'LIVE NOW') ev.cues.forEach(c => { if (c !== cue && c.status === 'LIVE NOW') c.status = 'Done'; });
    cue.status = status;
  }
  function advanceCue() {
    const ev = getActiveEvent();
    if (!ev) return;
    const liveIdx = ev.cues.findIndex(c => c.status === 'LIVE NOW');
    const next = ev.cues.find((c, i) => i > liveIdx && c.status === 'Upcoming');
    if (!next) return;
    setCueStatus(ev, next, 'LIVE NOW');
    saveEvents();
    render();
    byId('cue-now')?.querySelector('[data-action="advance-cue"]')?.focus();
  }

  /* Save the one field that was edited. The other fields on screen may be older than what another tab saved. */
  const META_LIMITS = { name: LIMITS.eventName, venue: LIMITS.eventField, time: LIMITS.eventField, notes: LIMITS.eventNotes };
  function updateEventMeta(field, el) {
    const ev = getActiveEvent();
    if (!ev || !Object.hasOwn(META_LIMITS, field)) return;
    ev[field] = clipText(el.value, META_LIMITS[field]) || (field === 'name' ? 'Untitled plan' : '');
    const { id, name } = ev;
    saveEvents();
    const opt = [...(byId('event-selector')?.options || [])].find(o => o.value === id);
    if (opt) opt.textContent = name;
  }

  function updateCrewMember(roleId, val) {
    const ev = getActiveEvent();
    const member = ev && ev.crew.find(c => c.roleId === roleId);
    if (!member) return;
    member.person = clipText(val, LIMITS.crewPerson);
    saveEvents();
  }

  function cycleCueStatus(cueId) {
    const states = ['Upcoming', 'LIVE NOW', 'Done'];
    const ev = getActiveEvent();
    const cue = ev && ev.cues.find(c => c.id === cueId);
    if (!cue) return;
    setCueStatus(ev, cue, states[(states.indexOf(cue.status) + 1) % states.length]);
    saveEvents();
    render();
    // The cue sheet was redrawn: keep keyboard focus on the same cue's status button.
    document.querySelector(`#cue-sheet-body [data-action="cycle-cue"][data-arg="${CSS.escape(cueId)}"]`)?.focus();
  }

  function askRemoveCue(cueId) {
    const ev = getActiveEvent();
    const cue = ev && ev.cues.find(c => c.id === cueId);
    if (!cue) return;
    confirmAction({
      title: 'Remove this cue?',
      body: `“${cue.seg}” (${cue.time}) will be removed from “${ev.name}”. This cannot be undone.`,
      label: 'Remove Cue',
      onConfirm: () => removeCue(ev.id, cueId)
    });
  }
  /* The plan and the cue are looked up again: another tab may have changed either while the dialog was open. */
  function removeCue(planId, cueId) {
    const ev = planById(planId);
    const idx = ev ? ev.cues.findIndex(c => c.id === cueId) : -1;
    if (idx === -1) { toast('That cue is no longer in the plan. Nothing was removed.'); return; }
    const [cue] = ev.cues.splice(idx, 1);
    saveEvents();
    render();
    if (planById(planId)?.cues.some(c => c.id === cueId)) { toast(`Kept “${cue.seg}”: it was just edited in another tab.`); return; }
    // The row is gone: keep keyboard focus in the cue sheet, on the cue that took its place.
    const rows = document.querySelectorAll('#cue-sheet-body [data-action="remove-cue"]');
    (rows[Math.min(idx, rows.length - 1)] || document.querySelector('[data-action="open-add-cue-modal"]'))?.focus();
    toast('Removed cue: ' + cue.seg);
  }

  // A cue id unique within the plan (cue ids are what the cue sheet's buttons act on).
  function newCueId(ev) {
    const taken = new Set(ev.cues.map(c => c.id));
    let id;
    do { id = 'cue-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } while (taken.has(id));
    return id;
  }

  const NEW_EVENT_FIELDS = ['new-ev-name', 'new-ev-type', 'new-ev-time'];
  const CUE_FIELDS = ['cue-time', 'cue-seg', 'cue-lead', 'cue-audio', 'cue-media'];

  // A plan with a unique id, the rig's crew roles and the standard soundcheck cue.
  function makePlan({ name, type, venue, time }) {
    const { rig, CFG } = ctx;
    const taken = new Set(eventsList.map(e => e.id));
    let id = 'ev_' + Date.now();
    while (taken.has(id)) id += 'x';
    return {
      id,
      name,
      type: type || 'Special Event',
      rigId: rig.id,
      venue: venue || CFG.primaryVenue,
      time: time || 'Call: TBD',
      notes: 'Run 15-sec vocal mic scratch check & color-tape verification.',
      crew: (CFG.defaultCrewRoles || []).map(r => ({ ...r })),
      cues: [
        { id: 'cue-1', time: '00:00', seg: 'Soundcheck & Line Check', lead: 'Technical Crew', audio: `Verify all inputs & ${CFG.snakeBrand} ${CFG.snakeSpec} snake ports`, media: `Verify ${CFG.captureApp} recording & conveyance checklist`, status: 'Upcoming' }
      ]
    };
  }

  function openNewEvent() {
    resetFields(NEW_EVENT_FIELDS);
    renderRig();
    openDialog(byId('modal-new-event'), byId('new-ev-name'));
  }

  function createNewEvent() {
    if (!requireFields([['new-ev-name', 'Event name']])) return;
    if (eventsList.length >= LIMITS.maxEvents) { toast(`Limit reached: ${LIMITS.maxEvents} service plans. Delete an old plan first.`); return; }
    const newEv = makePlan({
      name: clipText(byId('new-ev-name').value.trim(), LIMITS.eventName),
      type: clipText(byId('new-ev-type').value.trim(), LIMITS.eventField),
      venue: clipText(byId('new-ev-venue').value.trim(), LIMITS.eventField),
      time: clipText(byId('new-ev-time').value.trim(), LIMITS.eventField)
    });
    eventsList.push(newEv);
    activeEventId = newEv.id;
    saveEvents();
    closeDialog(byId('modal-new-event'));
    render();
    ctx.planSwitched();
    toast('Created new service plan: ' + newEv.name);
  }

  /* Delete the open plan, after a confirmation dialog. The next plan in the list opens; deleting the
     only plan replaces it with a clean blank plan, so the Planner is never empty. */
  function askDeleteEvent() {
    const ev = getActiveEvent();
    if (!ev) return;
    dialogPlanId = ev.id;
    const last = eventsList.length === 1;
    byId('delete-event-text').textContent = last
      ? `“${ev.name}” is the only plan. Deleting it removes its crew roster and ${ev.cues.length} cue${ev.cues.length === 1 ? '' : 's'}, and starts a blank plan in its place. This cannot be undone.`
      : `“${ev.name}” and its crew roster and ${ev.cues.length} cue${ev.cues.length === 1 ? '' : 's'} will be removed from this browser. This cannot be undone.`;
    openDialog(byId('modal-delete-event'));
  }
  /* Deletes the plan the dialog named, never "whichever is open now": another tab may have deleted it while
     the dialog was up. */
  function confirmDeleteEvent() {
    const ev = planById(dialogPlanId);
    if (!ev) { closeDialog(byId('modal-delete-event')); toast('That plan was already deleted in another tab.'); return; }
    const idx = eventsList.indexOf(ev);
    eventsList = eventsList.filter(e => e !== ev);
    if (!eventsList.length) eventsList = [makePlan({ name: 'Untitled plan' })];
    activeEventId = eventsList[Math.min(idx, eventsList.length - 1)].id;
    saveEvents();
    const kept = !!planById(ev.id); // another tab edited it at the same time: the edited plan stays
    if (kept) { portalState.set('activeEventId', ev.id); activeEventId = ev.id; }
    closeDialog(byId('modal-delete-event'));
    render();
    ctx.planSwitched();
    if (kept) toast(`Kept “${ev.name}”: it was just edited in another tab.`);
    else toast(`Deleted plan: ${ev.name}. Now showing ${getActiveEvent().name}.`);
  }

  function openAddCue() {
    dialogPlanId = getActiveEvent()?.id || '';
    resetFields(CUE_FIELDS);
    openDialog(byId('modal-add-cue'), byId('cue-time'));
  }

  function saveNewCue() {
    if (!requireFields([['cue-seg', 'Segment']])) return;
    const seg = clipText(byId('cue-seg').value.trim(), LIMITS.cueSeg);
    const ev = planById(dialogPlanId);
    if (!ev) { closeDialog(byId('modal-add-cue')); toast('That plan was deleted in another tab. The cue was not added.'); return; }
    if (ev.cues.length >= LIMITS.maxCues) { toast(`Limit reached: ${LIMITS.maxCues} cues per plan.`); return; }
    ev.cues.push({
      id: newCueId(ev),
      time: clipText(byId('cue-time').value.trim(), LIMITS.cueTime) || 'TBD',
      seg,
      lead: clipText(byId('cue-lead').value.trim(), LIMITS.cueLead) || 'TBD',
      audio: clipText(byId('cue-audio').value.trim(), LIMITS.cueText) || 'Standard mix',
      media: clipText(byId('cue-media').value.trim(), LIMITS.cueText) || '—',
      status: 'Upcoming'
    });
    saveEvents();
    closeDialog(byId('modal-add-cue'));
    render();
    toast('Added cue to ' + ev.name);
  }

  async function copyRunSheet() {
    const ev = getActiveEvent();
    if (!ev) return;
    const crewLines = ev.crew.map(c => `• ${c.role}: ${c.person}`).join('\n');
    const cueLines = ev.cues.map(c => `• [${c.time}] ${c.seg} (${c.lead}) → ${c.audio}`).join('\n');
    const txt = `*AGCM - KNUST TECHNICAL — ${ev.name.toUpperCase()}*\n📍 ${ev.venue} | ⏰ ${ev.time}\n\n*CREW ROSTER:*\n${crewLines}\n\n*ORDER OF SERVICE CUES:*\n${cueLines}`;
    toast(await copyText(txt)
      ? 'Copied the crew run-sheet for WhatsApp.'
      : 'Copy blocked by this browser. Open the portal over https:// and allow clipboard access, then try again.');
  }

  /* Print-only header for the service cue sheet (see printSheet in js/portal/main.js). */
  function printHeader(kind, ev, meta, printed) {
    if (kind !== 'cues') return null;
    return html`
      <h1>${ctx.CFG.departmentName} — Order of Service &amp; Technical Cue Sheet</h1>
      ${meta}
      ${ev.notes ? html`<p class="psh-notes"><strong>Technical notes:</strong> ${ev.notes}</p>` : ''}
      <table class="psh-crew">
        <thead><tr><th>Crew role</th><th>Assigned</th></tr></thead>
        <tbody>${ev.crew.map(c => html`<tr><td>${c.role}</td><td>${c.person || '—'}</td></tr>`)}</tbody>
      </table>
      <p class="psh-foot">${ev.cues.length} cues • Printed ${printed} from the AGCM - KNUST Crew Portal</p>
    `;
  }

  return {
    id: 'planner',
    readState, render, renderRig, getActiveEvent, printHeader,
    exportState: () => ({ eventsList, activeEventId }),
    actions: {
      'copy-run-sheet': copyRunSheet,
      'open-new-event-modal': openNewEvent,
      'close-new-event-modal': () => closeDialog(byId('modal-new-event')),
      'create-new-event': createNewEvent,
      'ask-delete-event': askDeleteEvent,
      'close-delete-event-modal': () => closeDialog(byId('modal-delete-event')),
      'confirm-delete-event': confirmDeleteEvent,
      'open-add-cue-modal': openAddCue,
      'close-add-cue-modal': () => closeDialog(byId('modal-add-cue')),
      'save-new-cue': saveNewCue,
      'advance-cue': advanceCue,
      'cycle-cue': cycleCueStatus,
      'remove-cue': askRemoveCue
    },
    inputActions: {
      'update-event-meta': updateEventMeta,
      'update-crew-member': (arg, el) => updateCrewMember(arg, el.value)
    },
    changeActions: {
      'select-event': (arg, el) => selectEvent(el.value),
      'update-event-meta': updateEventMeta
    }
  };
}
