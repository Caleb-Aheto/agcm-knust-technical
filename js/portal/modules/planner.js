/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/modules/planner.js  — tool 1: Planner
   Service plans (eventsList / activeEventId), crew roster, live Order of Service cue sheet, the
   new-plan and add-cue dialogs, the WhatsApp run-sheet and the printable cue-sheet header.
   Every other module reads the open plan through ctx.getActiveEvent().
   ========================================================= */
import { html, rawHTML } from '../../core.js';
import { LIMITS, clipText } from '../schema.js';
import { fresh, fillVenueSelect, byId } from '../helpers.js';

export function createPlanner(ctx) {
  const { portalState, toast } = ctx;
  let eventsList = [], activeEventId = '';

  function readState() {
    eventsList = portalState.get('eventsList') || fresh(ctx.content.DEFAULT_EVENTS);
    activeEventId = portalState.get('activeEventId');
    if (!eventsList.some(e => e.id === activeEventId)) activeEventId = eventsList[0] ? eventsList[0].id : '';
  }

  const getActiveEvent = () => eventsList.find(e => e.id === activeEventId) || eventsList[0];

  function saveEvents() {
    portalState.update({ eventsList, activeEventId });
    // Adopt the stored copy: PortalState fills in new cue ids, crew roleIds and the plan's rigId.
    eventsList = portalState.get('eventsList', eventsList);
  }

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
          <tr>
            <td class="cell-key text-main tabular">${c.time}</td>
            <td class="emph text-main">${c.seg}</td>
            <td class="text-sec">${c.lead}</td>
            <td class="text-sec cell-narrow">${c.audio}</td>
            <td class="text-sec cell-narrow">${c.media}</td>
            <td><button type="button" data-action="cycle-cue" data-arg="${c.id}" class="cue-status ${pill}">${c.status}</button></td>
            <td><button type="button" data-action="remove-cue" data-arg="${c.id}" class="link-danger">Remove</button></td>
          </tr>
        `;
      })}`;
    }
  }

  // New-plan venue list from the active rig (the open plan's own venue select is filled by render()).
  function renderRig() { fillVenueSelect(byId('new-ev-venue'), ctx.CFG.primaryVenue, ctx.CFG.venues); }

  function selectEvent(id) { activeEventId = id; saveEvents(); render(); }

  function updateActiveEventMeta() {
    const ev = getActiveEvent();
    if (!ev) return;
    ev.name = clipText(byId('ev-name').value, LIMITS.eventName) || 'Untitled plan';
    ev.venue = clipText(byId('ev-venue').value, LIMITS.eventField);
    ev.time = clipText(byId('ev-time').value, LIMITS.eventField);
    ev.notes = clipText(byId('ev-notes').value, LIMITS.eventNotes);
    saveEvents();
    const sel = byId('event-selector');
    if (sel && sel.selectedIndex >= 0) sel.options[sel.selectedIndex].textContent = ev.name;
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
    cue.status = states[(states.indexOf(cue.status) + 1) % states.length];
    saveEvents();
    render();
    // The cue sheet was redrawn: keep keyboard focus on the same cue's status button.
    document.querySelector(`#cue-sheet-body [data-action="cycle-cue"][data-arg="${CSS.escape(cueId)}"]`)?.focus();
  }

  function removeCue(cueId) {
    const ev = getActiveEvent();
    if (!ev) return;
    const before = ev.cues.length;
    ev.cues = ev.cues.filter(c => c.id !== cueId);
    if (ev.cues.length === before) return;
    saveEvents();
    render();
  }

  // A cue id unique within the plan (cue ids are what the cue sheet's buttons act on).
  function newCueId(ev) {
    const taken = new Set(ev.cues.map(c => c.id));
    let id;
    do { id = 'cue-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } while (taken.has(id));
    return id;
  }

  const showModal = (id, on) => { const m = byId(id); if (m) m.hidden = !on; };

  function createNewEvent() {
    const { rig, CFG } = ctx;
    const name = clipText(byId('new-ev-name').value.trim(), LIMITS.eventName);
    if (!name) return;
    if (eventsList.length >= LIMITS.maxEvents) { toast(`Limit reached: ${LIMITS.maxEvents} service plans. Remove an old plan first.`); return; }
    const newEv = {
      id: 'ev_' + Date.now(),
      name,
      type: clipText(byId('new-ev-type').value.trim(), LIMITS.eventField) || 'Special Event',
      rigId: rig.id,
      venue: clipText(byId('new-ev-venue').value.trim(), LIMITS.eventField) || CFG.primaryVenue,
      time: clipText(byId('new-ev-time').value.trim(), LIMITS.eventField) || 'Call: TBD',
      notes: 'Run 15-sec vocal mic scratch check & color-tape verification.',
      crew: (CFG.defaultCrewRoles || []).map(r => ({ ...r })),
      cues: [
        { id: 'cue-1', time: '00:00', seg: 'Soundcheck & Line Check', lead: 'Technical Crew', audio: `Verify all inputs & ${CFG.snakeBrand} ${CFG.snakeSpec} snake ports`, media: `Verify ${CFG.captureApp} recording & conveyance checklist`, status: 'Upcoming' }
      ]
    };
    eventsList.push(newEv);
    activeEventId = newEv.id;
    saveEvents();
    showModal('modal-new-event', false);
    render();
    toast('Created new service plan: ' + name);
  }

  function saveNewCue() {
    const seg = clipText(byId('cue-seg').value.trim(), LIMITS.cueSeg);
    if (!seg) return;
    const ev = getActiveEvent();
    if (!ev) return;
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
    showModal('modal-add-cue', false);
    render();
    toast('Added cue to ' + ev.name);
  }

  function copyRunSheet() {
    const ev = getActiveEvent();
    if (!ev) return;
    const crewLines = ev.crew.map(c => `• ${c.role}: ${c.person}`).join('\n');
    const cueLines = ev.cues.map(c => `• [${c.time}] ${c.seg} (${c.lead}) → ${c.audio}`).join('\n');
    const txt = `*AGCM - KNUST TECHNICAL — ${ev.name.toUpperCase()}*\n📍 ${ev.venue} | ⏰ ${ev.time}\n\n*CREW ROSTER:*\n${crewLines}\n\n*ORDER OF SERVICE CUES:*\n${cueLines}`;
    navigator.clipboard?.writeText(txt);
    toast('Copied crew run-sheet for WhatsApp!');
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
      'open-new-event-modal': () => showModal('modal-new-event', true),
      'close-new-event-modal': () => showModal('modal-new-event', false),
      'create-new-event': createNewEvent,
      'open-add-cue-modal': () => showModal('modal-add-cue', true),
      'close-add-cue-modal': () => showModal('modal-add-cue', false),
      'save-new-cue': saveNewCue,
      'cycle-cue': cycleCueStatus,
      'remove-cue': removeCue
    },
    inputActions: {
      'update-event-meta': updateActiveEventMeta,
      'update-crew-member': (arg, el) => updateCrewMember(arg, el.value)
    },
    changeActions: {
      'select-event': (arg, el) => selectEvent(el.value),
      'update-event-meta': updateActiveEventMeta
    }
  };
}
