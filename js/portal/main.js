/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/main.js  (ES module entry for tools/foh-portal.html)
   All saved data goes through PortalState (js/portal/state.js): one versioned document,
   "agcm_portal_state", in the same validated shape as a JSON backup (js/portal/schema.js).
   The module rail, the mobile module bar and the mobile module grid are rendered from
   data/modules.js, the same registry as the home-page module cards.

   Rig-driven: every channel, port, bus, output, patch preset, channel group, EQ band count, sample rate
   and fault on the page comes from the ACTIVE rig (PortalState → js/rig/presets.js → deriveRig) and the
   content built for it (data/content/* buildContent(rig)). Nothing here hard-codes a channel count or
   numbering. applyActiveRig() / renderRigViews() redraw the rig-dependent parts whenever the active rig
   changes (another tab saved, a backup was restored, or the Rig Editor saved an edit — js/portal/rig-editor.js).
   ========================================================= */
import '../site.js'; // shared header/footer, theme, toast, offline indicator — runs first
import { html, rawHTML, icon, downloadBlob, toast, store, applyStyleVars } from '../core.js';
import { APP_VERSION } from '../version.js';
import { PORTAL_MODULES, PORTAL_MODULE_IDS, portalModule } from '../../data/modules.js';
import { SITE } from '../../data/site.js';
import { formatRanges } from '../rig/derive.js';
import { DEFAULT_EVENTS, buildContent as buildDefaultsContent } from '../../data/content/defaults.js';
import { buildContent as buildEqGuideContent } from '../../data/content/eq-guides.js';
import { buildContent as buildChecklistContent } from '../../data/content/checklists.js';
import { buildContent as buildStrategyContent } from '../../data/content/strategies.js';
import { buildContent as buildSopContent } from '../../data/content/sops.js';
import { LIMITS, STRATEGY_CATS, BACKUP_SCHEMA_VERSION, clipText } from './schema.js';
import { validateBackup } from './migrate.js';
import { PortalState } from './state.js';
import { createRigEditor } from './rig-editor.js';

const fresh = v => JSON.parse(JSON.stringify(v)); // never mutate the shared seed data
const pad2 = n => String(n).padStart(2, '0');

    // =========================================================================
    // SAVED STATE (PortalState). The first load on a device moves the pre-v1.9 keys into the
    // document; see js/portal/migrate.js. Invalid saved fields are dropped, valid data is kept.
    // =========================================================================
    let browserStorage = null;
    try { browserStorage = window.localStorage; } catch (e) { /* blocked: the portal runs from memory */ }
    const portalState = new PortalState(browserStorage, { appVersion: APP_VERSION, defaultEvents: DEFAULT_EVENTS });
    const stateReport = portalState.load();
    if (stateReport.issues.length) console.warn('[AGCM portal] Cleaned saved state on load:', stateReport.issues);
    if (stateReport.migrated) console.info(`[AGCM portal] Moved ${stateReport.removedKeys.length} saved keys into "agcm_portal_state" (raw copy kept in "agcm_legacy_backup_v1").`);
    if (stateReport.staleKeys.length) console.warn('[AGCM portal] Old-version keys found after migration were backed up to "agcm_legacy_backup_v1":', stateReport.staleKeys);
    if (!stateReport.persisted) console.warn('[AGCM portal] Browser storage is full or blocked: changes are kept in memory for this visit only.');

    // =========================================================================
    // ACTIVE RIG. rig = the derived rig (deep-frozen, js/rig/derive.js); content = data/content/* built
    // for it; CFG = site settings + the rig labels the page shows. Rebuilt only when the active rig changes.
    // =========================================================================
    let rig = null, content = null, CFG = null, rigSignature = '';
    const firstLast = list => (list.length > 1 ? `${list[0]}–${list[list.length - 1]}` : String(list[0] ?? ''));
    function rigViewFor(r) {
      const n = r.stagebox.inputCount, c = r.console.channelCount;
      return {
        consoleShort: r.console.short, consoleName: r.console.name, consoleModel: r.console.model, consoleFull: r.console.full,
        channelCount: c, eqBands: r.console.eqBands,
        snakeBrand: r.stagebox.brand, snakeSpec: r.stagebox.spec,
        dspShort: r.pa.dsp.short, crossoverHz: r.pa.dsp.crossoverHz,
        captureApp: r.recording.app, sampleRateHz: r.recording.sampleRateHz, sampleRateKhz: r.recording.sampleRateKhz,
        primaryVenue: r.venues.primary, venues: r.venues.list, quickDistances: r.venues.quickDistances,
        inputRange: `1–${n}`, inputRangePadded: `${pad2(1)}–${pad2(n)}`,
        channelRange: `1–${c}`, channelRangePadded: `${pad2(1)}–${pad2(c)}`,
        outputRange: firstLast(r.stagebox.outputPorts),
        busRange: r.buses.length ? `${r.console.busPrefix} ${formatRanges(r.buses.map(b => b.mix))}` : 'no buses'
      };
    }
    /* Re-read the active rig. Returns true when it changed (or on first load). */
    function loadActiveRig() {
      const id = portalState.activeRigId();
      const sig = id + '|' + JSON.stringify((portalState.rigs().presets || {})[id] || null);
      if (rig && sig === rigSignature) return false;
      rigSignature = sig;
      rig = portalState.activeRig();
      content = {
        ...buildDefaultsContent(rig), ...buildEqGuideContent(rig), ...buildChecklistContent(rig),
        ...buildStrategyContent(rig), ...buildSopContent(rig)
      };
      CFG = Object.freeze({ ...SITE, ...rigViewFor(rig), defaultCrewRoles: content.DEFAULT_CREW_ROLES });
      return true;
    }
    loadActiveRig();

    const channelByNum = n => rig.channels.find(c => c.ch === n) || null;
    const channelById = id => rig.channels.find(c => c.id === id) || null;
    // Mic text for patch sheets: flags a channel whose preferred stagebox port is dead.
    const channelMic = c => (c.rerouted ? `${c.mic} (reroute: preferred port is broken)` : c.mic);
    // "Fader 18 faulty; MIX 2 left unassigned" (or "no console faults").
    function consoleFaultText() {
      const f = rig.faults, parts = [];
      if (f.brokenFaders.length) parts.push(`Fader ${f.brokenFaderText} faulty`);
      if (f.faultyBuses.length) parts.push(`${f.faultyBusText} left unassigned`);
      return parts.join('; ') || 'no console faults';
    }

    const PORTAL_TAB_ORDER = PORTAL_MODULE_IDS;
    let currentView = (location.hash && document.getElementById('view-' + location.hash.slice(1)))
      ? location.hash.slice(1)
      : portalState.getPref('view', 'planner');
    let currentChannelId = portalState.getPref('activeChannel', 'lv');
    let channelGroupFilter = 'ALL';
    let showProblemGhost = portalState.getPref('eqGhost', true);
    let checklistFilter = portalState.getPref('checklistFilter', 'ALL');
    let matrixFilter = portalState.getPref('matrixFilter', 'ALL');
    let activeBeforeAfterKey = portalState.getPref('beforeAfterKey', 'lv');
    let activeAuditionPreset = portalState.getPref('auditionPreset', 'sermon');
    let channelEqOverrides, eventsList, activeEventId, checkedItems, recCheckedItems, customStrategies, gearInventory, selectedServiceChannels;
    // (Re)read every data section from PortalState. Defaults are used only when nothing valid is saved;
    // they are not written back, so devices that never edited them keep receiving updated defaults.
    function readSavedState() {
      channelEqOverrides = portalState.get('channelEqOverrides', {});
      eventsList = portalState.get('eventsList') || fresh(content.DEFAULT_EVENTS);
      activeEventId = portalState.get('activeEventId');
      if (!eventsList.some(e => e.id === activeEventId)) activeEventId = eventsList[0] ? eventsList[0].id : '';
      checkedItems = portalState.get('checkedItems', {});
      recCheckedItems = portalState.get('recCheckedItems', {});
      customStrategies = portalState.get('customStrategies', []);
      gearInventory = portalState.get('gearInventory');
      if (!gearInventory || !gearInventory.length) gearInventory = fresh(content.DEFAULT_GEAR);
      selectedServiceChannels = portalState.get('selectedServiceChannels')
        || rig.channels.filter(c => c.defaultOn && c.patchable).map(c => c.ch);
    }
    readSavedState();
    let tapTimes = [];

    const showToast = msg => toast(msg);

    /* Module rail (WAI-ARIA tablist), mobile module grid and mobile bar label, from data/modules.js. */
    function renderModuleNav() {
      const rail = document.querySelector('[data-render="portal-rail"]');
      if (rail) {
        rail.innerHTML = String(html`${PORTAL_MODULES.map((m, i) => html`<button type="button" id="tab-btn-${m.id}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" tabindex="${i === 0 ? '0' : '-1'}" aria-controls="view-${m.id}" data-action="switch-view" data-arg="${m.id}" class="nav-pill${i === 0 ? ' active' : ''}">${icon(m.icon)}<span>${m.label}</span></button>`)}`);
      }
      const grid = document.querySelector('[data-render="portal-mobile-grid"]');
      if (grid) {
        grid.innerHTML = String(html`${PORTAL_MODULES.map((m, i) => html`<button type="button" data-mob-tab="${m.id}" data-action="switch-view-mob" data-arg="${m.id}" class="nav-pill${i === 0 ? ' active' : ''}">${icon(m.icon)}<span>${m.label}</span></button>`)}`);
      }
      const railKicker = document.querySelector('[data-render="portal-module-count"]');
      if (railKicker) railKicker.textContent = `${PORTAL_MODULES.length} Workspace Tools`;
    }
    renderModuleNav();

    // Preferences other than the current module (a restore or another tab never yanks the visible module).
    function readSavedPrefs() {
      currentChannelId = portalState.getPref('activeChannel', currentChannelId);
      showProblemGhost = portalState.getPref('eqGhost', showProblemGhost);
      checklistFilter = portalState.getPref('checklistFilter', checklistFilter);
      matrixFilter = portalState.getPref('matrixFilter', matrixFilter);
      activeBeforeAfterKey = portalState.getPref('beforeAfterKey', activeBeforeAfterKey);
      activeAuditionPreset = portalState.getPref('auditionPreset', activeAuditionPreset);
    }

    // Re-render everything that shows saved data (after a restore, or when another tab saved).
    // The setters these call skip unchanged writes, so tabs never ping-pong 'storage' events.
    function rerenderSavedState() {
      renderPlanner();
      setChecklistFilter(checklistFilter);
      renderRecordingChecklist();
      renderStrategies();
      renderGearInventory();
      renderServicePatchBuilder();
      selectChannel(currentChannelId);
      filterMatrix(matrixFilter);
      renderBeforeAfterChart(activeBeforeAfterKey);
      renderAuditionRackPreset(activeAuditionPreset);
      restoreMasteringSim();
      restoreCalcState();
      restoreRecordingCalc();
    }

    /* Another tab saved: reload the document and re-render. While a text field here has focus, wait
       until it loses focus, so typing is never interrupted mid-word. */
    let pendingExternalRender = false;
    function applyExternalChange() {
      const a = document.activeElement;
      if (a && a.matches && a.matches('input[type="text"], input:not([type]), textarea, select')) {
        if (!pendingExternalRender) {
          pendingExternalRender = true;
          a.addEventListener('blur', () => { pendingExternalRender = false; applyExternalChange(); }, { once: true });
        }
        return;
      }
      const rigChanged = loadActiveRig();
      readSavedState();
      readSavedPrefs();
      if (rigChanged) renderRigViews();
      rerenderSavedState();
    }
    portalState.onExternalChange(applyExternalChange);

    /* The Rig & Patch module switched, duplicated, renamed, deleted, imported or edited a rig in THIS tab
       (no 'storage' event fires here): re-derive the active rig and redraw what depends on it. */
    let rigEditor = null;
    function applyRigChange() {
      const rigChanged = loadActiveRig();
      readSavedState();
      if (rigChanged) renderRigViews();
      else if (rigEditor) rigEditor.render();
      rerenderSavedState();
    }

    /* Everything drawn from the active rig itself (not from saved data). Run on load and after a rig change. */
    function renderRigViews() {
      if (rigEditor) rigEditor.render();
      hydratePortalConfigDOM();
      renderChannelGroupFilter();
      renderChannelSelector();
      renderEqBandRack();
      renderMicColorCodes();
      renderSnakeGrid();
      renderForensicCharts();
      renderForensicTable();
    }

    function switchView(viewName, direction = 0) {
      document.documentElement.removeAttribute('data-print');
      if (!PORTAL_TAB_ORDER.includes(viewName)) viewName = 'planner';
      const prevIdx = PORTAL_TAB_ORDER.indexOf(currentView);
      const nextIdx = PORTAL_TAB_ORDER.indexOf(viewName);
      const dir = direction !== 0 ? direction : (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx ? (nextIdx > prevIdx ? 1 : -1) : 0);
      currentView = viewName;
      portalState.setPref('view', viewName);
      try { if (location.hash !== '#' + viewName) history.replaceState(null, '', '#' + viewName); } catch (e) {}

      PORTAL_TAB_ORDER.forEach(v => {
        const sec = document.getElementById('view-' + v);
        const btn = document.getElementById('tab-btn-' + v);
        if (sec) {
          if (v === viewName) {
            sec.classList.add('active-view');
            sec.classList.remove('view-animate', 'view-slide-next', 'view-slide-prev');
            if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
              void sec.offsetWidth;
              sec.classList.add(dir > 0 ? 'view-slide-next' : (dir < 0 ? 'view-slide-prev' : 'view-animate'));
            }
          } else {
            sec.classList.remove('active-view');
          }
        }
        if (btn) {
          btn.classList.toggle('active', v === viewName);
          btn.setAttribute('aria-selected', v === viewName ? 'true' : 'false');
          btn.tabIndex = v === viewName ? 0 : -1; // roving tabindex: Tab enters the rail on the selected tab
        }
      });

      document.querySelectorAll('[data-mob-tab]').forEach(mb => {
        const on = mb.getAttribute('data-mob-tab') === viewName;
        mb.classList.toggle('active', on);
        if (on) mb.setAttribute('aria-current', 'true'); else mb.removeAttribute('aria-current');
      });
      const mobLbl = document.getElementById('portal-mobile-active-label');
      const mod = portalModule(viewName);
      if (mobLbl && mod) mobLbl.innerHTML = html`${icon(mod.icon)}<span class="ellipsis">${mod.label}</span>`;
      const mobKicker = document.getElementById('portal-mobile-kicker');
      const tabIdx = PORTAL_TAB_ORDER.indexOf(viewName);
      if (mobKicker && tabIdx !== -1) mobKicker.textContent = `Module ${tabIdx + 1} / ${PORTAL_TAB_ORDER.length}`;

      if (viewName === 'channels') setTimeout(drawEQCurve, 30);
    }

    function stepPortalView(delta) {
      const idx = PORTAL_TAB_ORDER.indexOf(currentView);
      const nextIdx = ((idx === -1 ? 0 : idx) + delta + PORTAL_TAB_ORDER.length) % PORTAL_TAB_ORDER.length;
      closeMobilePortalGrid();
      switchView(PORTAL_TAB_ORDER[nextIdx], delta);
    }

    /* Module rail = WAI-ARIA tabs with automatic activation: arrow keys (either axis), Home and End
       move focus and switch the view at once (switching is instant). */
    function initRailKeyboard() {
      const rail = document.querySelector('.portal-rail-tabs');
      if (!rail) return;
      rail.addEventListener('keydown', e => {
        const tab = e.target.closest('[role="tab"]');
        if (!tab || e.altKey || e.ctrlKey || e.metaKey) return;
        const tabs = [...rail.querySelectorAll('[role="tab"]')];
        const i = tabs.indexOf(tab);
        const n = tabs.length;
        let j = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % n;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + n) % n;
        else if (e.key === 'Home') j = 0;
        else if (e.key === 'End') j = n - 1;
        if (j === null) return;
        e.preventDefault();
        switchView(tabs[j].getAttribute('data-arg'), j > i ? 1 : -1);
        tabs[j].focus();
      });
    }
    initRailKeyboard();

    function toggleMobilePortalGrid() {
      const g = document.getElementById('portal-mobile-grid');
      const b = document.getElementById('btn-portal-mob-toggle');
      if (!g) return;
      g.hidden = !g.hidden;
      if (b) b.setAttribute('aria-expanded', String(!g.hidden));
    }
    function closeMobilePortalGrid() {
      const g = document.getElementById('portal-mobile-grid');
      const b = document.getElementById('btn-portal-mob-toggle');
      if (g) g.hidden = true;
      if (b) b.setAttribute('aria-expanded', 'false');
    }

    function getActiveEvent() {
      return eventsList.find(e => e.id === activeEventId) || eventsList[0];
    }

    function saveEvents() {
      portalState.update({ eventsList, activeEventId });
      // Adopt the stored copy: PortalState fills in new cue ids, crew roleIds and the plan's rigId.
      eventsList = portalState.get('eventsList', eventsList);
    }

    /* Venue <select>: the rig's venues, plus the plan's own venue when it is a custom or imported one
       (kept as an extra option so it is never silently replaced by the first venue in the list). */
    function fillVenueSelect(sel, current) {
      if (!sel) return;
      const venues = [...CFG.venues];
      const custom = current && !venues.includes(current) ? current : null;
      sel.innerHTML = html`${venues.map(v => html`<option value="${v}">${v}</option>`)}${custom ? html`<option value="${custom}">${custom} (custom)</option>` : ''}`;
      sel.value = current && (custom || venues.includes(current)) ? current : (venues[0] || '');
    }

    function renderPlanner() {
      const sel = document.getElementById('event-selector');
      if (sel) {
        sel.innerHTML = html`${eventsList.map(e => html`<option value="${e.id}" ${e.id === activeEventId ? rawHTML('selected') : ''}>${e.name}</option>`)}`;
      }
      const ev = getActiveEvent();
      if (!ev) return;

      document.getElementById('planner-event-type').textContent = ev.type;
      document.getElementById('ev-name').value = ev.name;
      fillVenueSelect(document.getElementById('ev-venue'), ev.venue);
      document.getElementById('ev-time').value = ev.time;
      document.getElementById('ev-notes').value = ev.notes;

      // Crew inputs and cue buttons carry the stable roleId / cue id (never an array index), so an edit
      // always lands on the right row even after another tab or a restore reorders the list.
      const crewGrid = document.getElementById('crew-roster-grid');
      if (crewGrid) {
        crewGrid.innerHTML = html`${ev.crew.map(c => html`
          <div class="dept-subtle-box col-stack">
            <label class="micro-label tone-blue" for="crew-person-${c.roleId}">${c.role}</label>
            <input type="text" id="crew-person-${c.roleId}" value="${c.person}" maxlength="80" data-input-action="update-crew-member" data-arg="${c.roleId}" class="dept-input caption-strong" />
          </div>
        `)}`;
      }

      const cueBody = document.getElementById('cue-sheet-body');
      if (cueBody) {
        cueBody.innerHTML = html`${ev.cues.map(c => {
          const pill = c.status === 'LIVE NOW'
            ? 'state-live'
            : (c.status === 'Done' ? 'state-ok' : 'state-next');
          return html`
            <tr>
              <td class="cell-key text-main tabular">${c.time}</td>
              <td class="emph text-main">${c.seg}</td>
              <td class="text-sec">${c.lead}</td>
              <td class="text-sec cell-narrow">${c.audio}</td>
              <td class="text-sec cell-narrow">${c.media}</td>
              <td>
                <button type="button" data-action="cycle-cue" data-arg="${c.id}" class="cue-status ${pill}">
                  ${c.status}
                </button>
              </td>
              <td>
                <button type="button" data-action="remove-cue" data-arg="${c.id}" class="link-danger">Remove</button>
              </td>
            </tr>
          `;
        })}`;
      }
    }

    function selectEvent(id) {
      activeEventId = id;
      saveEvents();
      renderPlanner();
    }

    function updateActiveEventMeta() {
      const ev = getActiveEvent();
      if (!ev) return;
      ev.name = clipText(document.getElementById('ev-name').value, LIMITS.eventName) || 'Untitled plan';
      ev.venue = clipText(document.getElementById('ev-venue').value, LIMITS.eventField);
      ev.time = clipText(document.getElementById('ev-time').value, LIMITS.eventField);
      ev.notes = clipText(document.getElementById('ev-notes').value, LIMITS.eventNotes);
      saveEvents();
      const sel = document.getElementById('event-selector');
      if (sel) sel.options[sel.selectedIndex].textContent = ev.name;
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
      renderPlanner();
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
      renderPlanner();
    }

    // A cue id unique within the plan (cue ids are what the cue sheet's buttons act on).
    function newCueId(ev) {
      const taken = new Set(ev.cues.map(c => c.id));
      let id;
      do { id = 'cue-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } while (taken.has(id));
      return id;
    }

    function openNewEventModal() { const m = document.getElementById('modal-new-event'); m.hidden = false; }
    function closeNewEventModal() { const m = document.getElementById('modal-new-event'); m.hidden = true; }
    function createNewEvent() {
      const name = clipText(document.getElementById('new-ev-name').value.trim(), LIMITS.eventName);
      if (!name) return;
      if (eventsList.length >= LIMITS.maxEvents) { showToast(`Limit reached: ${LIMITS.maxEvents} service plans. Remove an old plan first.`); return; }
      const newEv = {
        id: 'ev_' + Date.now(),
        name,
        type: clipText(document.getElementById('new-ev-type').value.trim(), LIMITS.eventField) || 'Special Event',
        rigId: rig.id,
        venue: clipText(document.getElementById('new-ev-venue').value.trim(), LIMITS.eventField) || CFG.primaryVenue,
        time: clipText(document.getElementById('new-ev-time').value.trim(), LIMITS.eventField) || 'Call: TBD',
        notes: 'Run 15-sec vocal mic scratch check & color-tape verification.',
        crew: (CFG.defaultCrewRoles || []).map(r => ({ ...r })),
        cues: [
          { id: 'cue-1', time: '00:00', seg: 'Soundcheck & Line Check', lead: 'Technical Crew', audio: `Verify all inputs & ${CFG.snakeBrand} ${CFG.snakeSpec} snake ports`, media: `Verify ${CFG.captureApp} recording & conveyance checklist`, status: 'Upcoming' }
        ]
      };
      eventsList.push(newEv);
      activeEventId = newEv.id;
      saveEvents();
      closeNewEventModal();
      renderPlanner();
      showToast('Created new service plan: ' + name);
    }

    function openAddCueModal() { const m = document.getElementById('modal-add-cue'); m.hidden = false; }
    function closeAddCueModal() { const m = document.getElementById('modal-add-cue'); m.hidden = true; }
    function saveNewCue() {
      const seg = clipText(document.getElementById('cue-seg').value.trim(), LIMITS.cueSeg);
      if (!seg) return;
      const ev = getActiveEvent();
      if (!ev) return;
      if (ev.cues.length >= LIMITS.maxCues) { showToast(`Limit reached: ${LIMITS.maxCues} cues per plan.`); return; }
      ev.cues.push({
        id: newCueId(ev),
        time: clipText(document.getElementById('cue-time').value.trim(), LIMITS.cueTime) || 'TBD',
        seg,
        lead: clipText(document.getElementById('cue-lead').value.trim(), LIMITS.cueLead) || 'TBD',
        audio: clipText(document.getElementById('cue-audio').value.trim(), LIMITS.cueText) || 'Standard mix',
        media: clipText(document.getElementById('cue-media').value.trim(), LIMITS.cueText) || '—',
        status: 'Upcoming'
      });
      saveEvents();
      closeAddCueModal();
      renderPlanner();
      showToast('Added cue to ' + ev.name);
    }

    function copyEventRunSheetWhatsApp() {
      const ev = getActiveEvent();
      const crewLines = ev.crew.map(c => `• ${c.role}: ${c.person}`).join('\n');
      const cueLines = ev.cues.map(c => `• [${c.time}] ${c.seg} (${c.lead}) → ${c.audio}`).join('\n');
      const txt = `*AGCM - KNUST TECHNICAL — ${ev.name.toUpperCase()}*\n📍 ${ev.venue} | ⏰ ${ev.time}\n\n*CREW ROSTER:*\n${crewLines}\n\n*ORDER OF SERVICE CUES:*\n${cueLines}`;
      navigator.clipboard?.writeText(txt);
      showToast('Copied crew run-sheet for WhatsApp!');
    }

    // =========================================================================
    // OTHER MODULE RENDERERS
    // =========================================================================
    function renderForensicCharts() {
      const container = document.getElementById('chart-forensic-stems');
      if (!container) return;
      container.innerHTML = html`${Object.values(content.CHANNELS).map(ch => {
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

    function renderBeforeAfterChart(key) {
      activeBeforeAfterKey = content.BEFORE_AFTER_DATA[key] ? key : Object.keys(content.BEFORE_AFTER_DATA)[0];
      portalState.setPref('beforeAfterKey', activeBeforeAfterKey);
      const data = content.BEFORE_AFTER_DATA[activeBeforeAfterKey];
      if (!data) return;
      const btnLv = document.getElementById('btn-ba-lv');
      const btnKick = document.getElementById('btn-ba-kick');
      if (btnLv && btnKick) {
        btnLv.className = key === 'lv' ? 'seg-btn-lg is-on' : 'seg-btn-lg btn-subtle';
        btnKick.className = key === 'kick' ? 'seg-btn-lg is-on' : 'seg-btn-lg btn-subtle';
      }
      const container = document.getElementById('chart-before-after');
      if (!container) return;
      container.innerHTML = html`
        <div class="dept-subtle-box ba-caption"><div class="caption-bold text-main">${data.title}</div><div class="caption-kicked text-sec">${data.subtitle}</div></div>
        ${data.bands.map(b => html`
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

    function renderForensicTable() {
      const tbody = document.getElementById('forensic-table-body');
      if (!tbody) return;
      const q = (document.getElementById('forensic-search')?.value || '').toLowerCase();
      const f = document.getElementById('forensic-band-filter')?.value || 'ALL';
      const rows = Object.values(content.CHANNELS).filter(ch => {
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
            <td><button data-action="load-channel-editor" data-arg="${ch.id}" class="chip-btn btn-solid nowrap">Load in ${CFG.consoleShort} Editor →</button></td>
          </tr>
        `;
      })}`;
    }

    function formatFreqLabel(hz) {
      const f = Number(hz) || 0;
      return f >= 1000 ? (f / 1000).toFixed(f % 1000 === 0 ? 1 : 2) + ' kHz' : Math.round(f) + ' Hz';
    }

    // ── Channel strip data, from the active rig ──
    const eqBandCount = () => rig.console.eqBands;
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

    /* Channel-strip info by channel key: the EQ guide's entry for this rig, or a plain entry built from
       the rig's channel (a channel the guides do not cover). null for a key the rig does not have. */
    function channelInfo(key) {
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

    /* Group filter pills: "All N Channels" + one per rig channel group, with its channel ranges. */
    function renderChannelGroupFilter() {
      const wrap = document.getElementById('channel-group-filter');
      if (!wrap) return;
      if (channelGroupFilter !== 'ALL' && !rig.channelGroups.some(g => g.id === channelGroupFilter)) channelGroupFilter = 'ALL';
      wrap.querySelectorAll('[data-action="filter-channels"]').forEach(b => b.remove());
      wrap.insertAdjacentHTML('beforeend', String(html`<button type="button" data-action="filter-channels" data-arg="ALL" class="seg-btn btn-subtle">All ${rig.console.channelCount} Channels</button>${rig.channelGroups.map(g => html`<button type="button" data-action="filter-channels" data-arg="${g.id}" class="seg-btn btn-subtle">${g.label} (Ch ${g.rangeText})</button>`)}`));
      filterChannelButtons(channelGroupFilter);
    }

    /* One button per rig channel (data-arg = the channel key the EQ guides and saved EQ edits use). */
    function renderChannelSelector() {
      const bar = document.getElementById('channel-selector-bar');
      if (!bar) return;
      const groupOf = new Map(rig.channelGroups.flatMap(g => g.channels.map(n => [n, g.id])));
      bar.innerHTML = html`${rig.channels.map(c => html`<button type="button" data-grp="${groupOf.get(c.ch)}" data-action="select-channel" data-arg="${c.key}" aria-pressed="false" class="ch-btn">Ch ${pad2(c.ch)} • ${c.name}${/Ø ON/.test(c.pol) ? ' (Ø)' : ''}</button>`)}`;
      filterChannelButtons(channelGroupFilter);
    }

    /* One EQ card per band of the rig's console (ids lbl-bN-*, val-bN-*, slider-bN*). */
    function renderEqBandRack() {
      const rack = document.getElementById('eq-band-rack');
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

    /* Stage mic colour-tape cards (data/content/defaults.js MIC_COLOR_CODES, resolved for this rig). */
    const TAPE_TONES = {
      danger: ['accent-top-danger', 'fill-danger'], blue: ['accent-blue', 'fill-blue'], ok: ['accent-top-ok', 'fill-ok'],
      warn: ['accent-top-warn', 'fill-amber'], purple: ['accent-top-purple', 'fill-purple']
    };
    function renderMicColorCodes() {
      const grid = document.getElementById('mic-color-grid');
      if (!grid) return;
      if (!content.MIC_COLOR_CODES.length) {
        grid.innerHTML = html`<p class="caption text-mut">No colour-tape cards for this rig. Give channels a tape colour in the Rig Editor (Rig &amp; Patch) to list them here.</p>`;
        return;
      }
      grid.innerHTML = html`${content.MIC_COLOR_CODES.map(m => {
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

    function syncBandLabelsAndSliders(n, freq, gain, q, desc) {
      const gStr = (gain >= 0 ? '+' : '') + Number(gain).toFixed(1) + ' dB';
      const qStr = Number(q).toFixed(1);
      const fStr = formatFreqLabel(freq);
      const lblFreq = document.getElementById(`lbl-b${n}-freq`);
      const lblGain = document.getElementById(`lbl-b${n}-gain`);
      const lblDesc = document.getElementById(`lbl-b${n}-desc`);
      const valGain = document.getElementById(`val-b${n}-gain`);
      const valFreq = document.getElementById(`val-b${n}-freq`);
      const valQ    = document.getElementById(`val-b${n}-q`);
      if (lblFreq) lblFreq.textContent = `Band ${n}: ${Math.round(freq)} Hz (Q ${qStr})`;
      if (lblGain) lblGain.textContent = gStr;
      if (lblDesc && desc !== undefined) lblDesc.textContent = desc;
      if (valGain) valGain.textContent = gStr;
      if (valFreq) valFreq.textContent = fStr;
      if (valQ)    valQ.textContent    = qStr;

      const slGain = document.getElementById(`slider-b${n}`);
      const slFreq = document.getElementById(`slider-b${n}-freq`);
      const slQ    = document.getElementById(`slider-b${n}-q`);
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
        const slG = document.getElementById(`slider-b${n}`);
        const slF = document.getElementById(`slider-b${n}-freq`);
        const slQ = document.getElementById(`slider-b${n}-q`);
        return {
          freq: slF ? parseFloat(slF.value) : def.freq,
          gain: slG ? parseFloat(slG.value) : def.gain,
          q:    slQ ? parseFloat(slQ.value) : def.q,
          desc: def.desc
        };
      });
    }

    function selectChannel(id) {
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
      document.getElementById('selected-channel-badge').textContent = ch.shortName;
      document.getElementById('ch-title').textContent = ch.name;
      document.getElementById('ch-routing-badge').textContent = ch.snakeCh;
      document.getElementById('ch-forensic-summary').textContent = ch.forensicSummary;
      document.getElementById('ch-stat-peak').textContent = ch.peak;
      document.getElementById('ch-stat-rms').textContent = ch.rms;
      document.getElementById('ch-stat-gate').textContent = ch.gatePct;
      document.getElementById('ch-stat-dom').textContent = ch.domFreq;
      document.getElementById('ch-preamp-val').textContent = ch.preamp;
      document.getElementById('ch-gate-val').textContent = ch.gate;
      document.getElementById('ch-comp-val').textContent = ch.comp;
      document.getElementById('ch-stage-tip').textContent = ch.stageTip;
      const hpfVal = (ov && typeof ov.hpf === 'number') ? ov.hpf : ch.hpf;
      document.getElementById('slider-hpf').value = hpfVal;
      document.getElementById('lbl-hpf').textContent = Math.round(hpfVal) + ' Hz';
      channelBands(ch).forEach((b, idx) => {
        const n = idx + 1;
        const gVal = (ov && Array.isArray(ov.gains) && typeof ov.gains[idx] === 'number') ? ov.gains[idx] : b.gain;
        const fVal = (ov && Array.isArray(ov.freqs) && typeof ov.freqs[idx] === 'number') ? ov.freqs[idx] : b.freq;
        const qVal = (ov && Array.isArray(ov.qs) && typeof ov.qs[idx] === 'number') ? ov.qs[idx] : b.q;
        syncBandLabelsAndSliders(n, fVal, gVal, qVal, b.desc);
      });
      const ghostBtn = document.getElementById('btn-toggle-problem-Ghost');
      if (ghostBtn) ghostBtn.textContent = 'Show Raw Problem Peak: ' + (showProblemGhost ? 'ON' : 'OFF');
      drawEQCurve();
    }

    function onEQSliderChange() {
      const ch = channelInfo(currentChannelId);
      if (!ch) return;
      const defs = channelBands(ch);
      const hpf = parseFloat(document.getElementById('slider-hpf').value);
      document.getElementById('lbl-hpf').textContent = Math.round(hpf) + ' Hz';
      const gains = [], freqs = [], qs = [];
      for (let i = 1; i <= defs.length; i++) {
        const g = parseFloat(document.getElementById(`slider-b${i}`)?.value ?? defs[i - 1].gain);
        const f = parseFloat(document.getElementById(`slider-b${i}-freq`)?.value || defs[i - 1].freq);
        const q = parseFloat(document.getElementById(`slider-b${i}-q`)?.value || defs[i - 1].q);
        gains.push(g);
        freqs.push(f);
        qs.push(q);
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
      showToast('Restored preset for ' + channelInfo(currentChannelId).shortName);
    }

    function toggleProblemGhost() {
      showProblemGhost = !showProblemGhost;
      portalState.setPref('eqGhost', showProblemGhost);
      const btn = document.getElementById('btn-toggle-problem-Ghost');
      if (btn) btn.textContent = 'Show Raw Problem Peak: ' + (showProblemGhost ? 'ON' : 'OFF');
      drawEQCurve();
    }

    let _eqHoverX = -1, _eqHoverY = -1, _eqHoverBand = -1, _eqDragBand = -1, _eqDragStartY = 0, _eqDragStartQ = 1, _eqEventsBound = false;
    function drawEQCurve() {
      const canvas = document.getElementById('eq-curve-canvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      const padL = 44, padR = 22, padT = 28, padB = 30;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      ctx.clearRect(0, 0, W, H);

      const ch = channelInfo(currentChannelId);
      if (!ch) return;
      const hpf = parseFloat(document.getElementById('slider-hpf').value || ch.hpf);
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
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#090d1a');
      bgGrad.addColorStop(1, '#05070f');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Acoustic spectrum zone headers
      const zones = [
        { name: 'SUB', f1: 20, f2: 60 },
        { name: 'BASS', f1: 60, f2: 250 },
        { name: 'LOW-MID', f1: 250, f2: 500 },
        { name: 'MID', f1: 500, f2: 2000 },
        { name: 'PRESENCE', f1: 2000, f2: 6000 },
        { name: 'AIR', f1: 6000, f2: 20000 }
      ];
      ctx.font = '600 9px Inter, sans-serif';
      zones.forEach((z, idx) => {
        const x1 = fToX(z.f1), x2 = fToX(z.f2);
        if (idx % 2 === 1) {
          ctx.fillStyle = 'rgba(255,255,255,0.018)';
          ctx.fillRect(x1, padT, x2 - x1, plotH);
        }
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'center';
        ctx.fillText(z.name, (x1 + x2) / 2, 16);
      });

      // Frequency & dB grid
      ctx.lineWidth = 1;
      [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].forEach(f => {
        const x = fToX(f);
        ctx.strokeStyle = 'rgba(148,163,184,0.10)';
        ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke();
        ctx.fillStyle = '#64748b'; ctx.font = '600 10px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(f >= 1000 ? (f / 1000) + 'k' : f, x, H - 10);
      });
      [-12, -6, 0, 6, 12].forEach(db => {
        const y = dbToY(db);
        ctx.strokeStyle = db === 0 ? 'rgba(148,163,184,0.32)' : 'rgba(148,163,184,0.10)';
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
        ctx.fillStyle = '#64748b'; ctx.font = '600 10px Inter, sans-serif'; ctx.textAlign = 'right';
        ctx.fillText((db > 0 ? '+' : '') + db + 'dB', padL - 6, y + 3);
      });

      const bandColors = bands.map((b, idx) => bandTone(idx).stroke);
      const bandFillColors = bands.map((b, idx) => bandTone(idx).fill);
      const zeroY = dbToY(0);

      // Individual band shaded responses (smooth 1.5px step)
      bands.forEach((b, idx) => {
        if (Math.abs(b.gain) < 0.08) return;
        ctx.beginPath();
        ctx.moveTo(padL, zeroY);
        for (let px = padL; px <= W - padR; px += 1.5) {
          const f = xToF(px);
          ctx.lineTo(px, dbToY(evalBandDb(b, idx, f)));
        }
        ctx.lineTo(W - padR, zeroY);
        ctx.closePath();
        ctx.fillStyle = bandFillColors[idx];
        ctx.fill();
        if (_eqHoverBand === idx + 1 || _eqDragBand === idx + 1) {
          ctx.strokeStyle = bandColors[idx];
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      });

      // Raw problem resonance ghost curve
      if (showProblemGhost && ch.problemFreq) {
        ctx.beginPath();
        for (let px = padL; px <= W - padR; px += 1.5) {
          const f = xToF(px);
          const octDist = Math.log2(f / ch.problemFreq);
          const db = ch.problemGain * Math.exp(-(octDist * octDist) / 0.08);
          const y = dbToY(db);
          if (px === padL) ctx.moveTo(px, y); else ctx.lineTo(px, y);
        }
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
        ctx.setLineDash([5, 4]); ctx.lineWidth = 1.8; ctx.stroke(); ctx.setLineDash([]);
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
        bands.forEach((b, idx) => {
          totalDb += evalBandDb(b, idx, f);
        });
        totalDb = Math.max(-15.5, Math.min(15.5, totalDb));
        pts.push({ x: px, y: dbToY(totalDb) });
      }

      ctx.beginPath();
      ctx.moveTo(padL, zeroY);
      pts.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.lineTo(W - padR, zeroY);
      ctx.closePath();
      const compFill = ctx.createLinearGradient(0, padT, 0, H - padB);
      compFill.addColorStop(0, 'rgba(99,102,241,0.24)');
      compFill.addColorStop(0.5, 'rgba(56,189,248,0.05)');
      compFill.addColorStop(1, 'rgba(244,63,94,0.22)');
      ctx.fillStyle = compFill;
      ctx.fill();

      ctx.beginPath();
      pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = 'rgba(56,189,248,0.55)';
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // HPF marker node (Band 0)
      const hpfX = fToX(hpf), hpfY = dbToY(-3);
      if (_eqHoverBand === 0 || _eqDragBand === 0) {
        ctx.fillStyle = 'rgba(99,102,241,0.28)';
        ctx.beginPath(); ctx.arc(hpfX, hpfY, 12, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#6366f1';
      ctx.beginPath(); ctx.arc(hpfX, hpfY, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#090d1a'; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = '700 8px Inter, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('H', hpfX, hpfY + 2.8);

      // Interactive band nodes (1..eqBands)
      bands.forEach((b, idx) => {
        const bx = fToX(b.freq), by = dbToY(b.gain);
        const isActive = (_eqHoverBand === idx + 1 || _eqDragBand === idx + 1);
        if (isActive) {
          ctx.fillStyle = bandFillColors[idx].replace('0.16', '0.36');
          ctx.beginPath(); ctx.arc(bx, by, 14, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = bandColors[idx];
        ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#090d1a'; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '700 9.5px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(String(idx + 1), bx, by + 3.2);
      });

      // Live cursor / active band HUD readout
      if (_eqHoverX >= padL && _eqHoverX <= W - padR && _eqHoverY >= padT && _eqHoverY <= H - padB) {
        const activeIdx = (_eqDragBand > 0 ? _eqDragBand : (_eqHoverBand > 0 ? _eqHoverBand : -1));
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(_eqHoverX, padT); ctx.lineTo(_eqHoverX, H - padB); ctx.stroke();

        let hudText = '';
        if (activeIdx >= 1 && activeIdx <= bands.length) {
          const ab = bands[activeIdx - 1];
          const gTxt = (ab.gain >= 0 ? '+' : '') + ab.gain.toFixed(1) + ' dB';
          hudText = `Band ${activeIdx}  •  ${formatFreqLabel(ab.freq)}  •  ${gTxt}  •  Q ${ab.q.toFixed(1)}`;
        } else if (_eqDragBand === 0 || _eqHoverBand === 0) {
          hudText = `HPF (18dB/oct)  •  ${Math.round(hpf)} Hz`;
        } else {
          const hf = xToF(_eqHoverX), hdb = yToDb(_eqHoverY);
          const dTxt = (hdb >= 0 ? '+' : '') + hdb.toFixed(1) + ' dB';
          hudText = `${formatFreqLabel(hf)}  •  ${dTxt}`;
        }

        ctx.font = '700 10px Inter, sans-serif';
        const boxW = Math.max(136, ctx.measureText(hudText).width + 22);
        const boxX = W - padR - boxW - 4;
        ctx.fillStyle = 'rgba(15,23,42,0.92)';
        ctx.fillRect(boxX, padT + 4, boxW, 22);
        ctx.strokeStyle = 'rgba(148,163,184,0.32)';
        ctx.strokeRect(boxX, padT + 4, boxW, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(hudText, boxX + boxW / 2, padT + 18);
      }

      if (!_eqEventsBound) {
        _eqEventsBound = true;
        const getCanvasPos = e => {
          const r = canvas.getBoundingClientRect();
          return {
            x: (e.clientX - r.left) * (canvas.width / r.width),
            y: (e.clientY - r.top) * (canvas.height / r.height)
          };
        };
        const hitTestNode = pos => {
          const curCh = channelInfo(currentChannelId);
          if (!curCh) return -1;
          const curBands = getActiveBandParams(curCh);
          for (let idx = 0; idx < curBands.length; idx++) {
            const bx = fToX(curBands[idx].freq), by = dbToY(curBands[idx].gain);
            if (Math.hypot(pos.x - bx, pos.y - by) <= 16) return idx + 1;
          }
          const curHpf = parseFloat(document.getElementById('slider-hpf').value || curCh.hpf);
          if (Math.hypot(pos.x - fToX(curHpf), pos.y - dbToY(-3)) <= 15) return 0;
          return -1;
        };

        canvas.addEventListener('pointerdown', e => {
          const pos = getCanvasPos(e);
          const hit = hitTestNode(pos);
          if (hit >= 0) {
            _eqDragBand = hit;
            _eqDragStartY = pos.y;
            if (hit >= 1) {
              _eqDragStartQ = parseFloat(document.getElementById(`slider-b${hit}-q`)?.value || 1.0);
            }
            if (canvas.setPointerCapture) {
              try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
            }
            e.preventDefault();
          }
        });

        canvas.addEventListener('pointermove', e => {
          const pos = getCanvasPos(e);
          _eqHoverX = pos.x;
          _eqHoverY = pos.y;
          if (_eqDragBand === 0) {
            const newHpf = Math.round(Math.max(20, Math.min(400, xToF(pos.x))));
            const slHpf = document.getElementById('slider-hpf');
            if (slHpf) { slHpf.value = newHpf; onEQSliderChange(); return; }
          } else if (_eqDragBand >= 1 && _eqDragBand <= eqBandCount()) {
            const n = _eqDragBand;
            if (e.shiftKey) {
              // Shift + vertical drag adjusts Q / Width
              const dy = _eqDragStartY - pos.y;
              const newQ = Math.round(Math.max(0.3, Math.min(10, _eqDragStartQ + dy * 0.04)) * 10) / 10;
              const slQ = document.getElementById(`slider-b${n}-q`);
              if (slQ) slQ.value = newQ;
            } else {
              const newFreq = Math.round(Math.max(20, Math.min(20000, xToF(pos.x))));
              const newDb = Math.round(yToDb(pos.y) * 2) / 2;
              const slG = document.getElementById(`slider-b${n}`);
              const slF = document.getElementById(`slider-b${n}-freq`);
              if (slG) slG.value = newDb;
              if (slF) {
                if (newFreq < parseFloat(slF.min)) slF.min = Math.max(20, newFreq);
                if (newFreq > parseFloat(slF.max)) slF.max = Math.min(20000, newFreq);
                slF.value = newFreq;
              }
            }
            onEQSliderChange();
            return;
          } else {
            _eqHoverBand = hitTestNode(pos);
            canvas.classList.toggle('is-grab', _eqHoverBand >= 0);
          }
          drawEQCurve();
        });

        // Mousewheel on a band node adjusts Q / Bandwidth smoothly
        canvas.addEventListener('wheel', e => {
          const pos = getCanvasPos(e);
          const hit = _eqDragBand > 0 ? _eqDragBand : hitTestNode(pos);
          if (hit >= 1 && hit <= eqBandCount()) {
            e.preventDefault();
            const slQ = document.getElementById(`slider-b${hit}-q`);
            if (slQ) {
              const curQ = parseFloat(slQ.value || 1.0);
              const step = e.deltaY < 0 ? 0.2 : -0.2;
              slQ.value = Math.round(Math.max(0.3, Math.min(10.0, curQ + step)) * 10) / 10;
              onEQSliderChange();
            }
          }
        }, { passive: false });

        // Double-click a node to reset that specific band (or HPF) to channel preset
        canvas.addEventListener('dblclick', e => {
          const pos = getCanvasPos(e);
          const hit = hitTestNode(pos);
          const curCh = channelInfo(currentChannelId);
          if (!curCh || hit < 0) return;
          if (hit === 0) {
            document.getElementById('slider-hpf').value = curCh.hpf;
          } else if (hit >= 1 && hit <= eqBandCount()) {
            const def = channelBands(curCh)[hit - 1];
            syncBandLabelsAndSliders(hit, def.freq, def.gain, def.q, def.desc);
          }
          onEQSliderChange();
        });

        window.addEventListener('pointerup', () => {
          _eqDragBand = -1;
          canvas.classList.toggle('is-grab', _eqHoverBand >= 0);
        });
        canvas.addEventListener('pointerleave', () => {
          _eqHoverX = -1; _eqHoverY = -1; _eqHoverBand = -1;
          drawEQCurve();
        });
      }
    }

    function setChecklistFilter(f) {
      checklistFilter = f;
      portalState.setPref('checklistFilter', f);
      const map = { ALL: 'chk-filter-all', TODO: 'chk-filter-todo', CRITICAL: 'chk-filter-critical' };
      Object.entries(map).forEach(([k, id]) => {
        const b = document.getElementById(id);
        if (!b) return;
        if (k === f) b.className = 'chip-btn is-on';
        else if (k === 'CRITICAL') b.className = 'chip-btn soft-warn';
        else b.className = 'chip-btn btn-subtle';
      });
      renderChecklist();
    }
    function toggleCheckItem(id) { checkedItems[id] = !checkedItems[id]; portalState.set('checkedItems', checkedItems); renderChecklist(); }
    function resetChecklist() { checkedItems = {}; portalState.set('checkedItems', checkedItems); renderChecklist(); showToast('Soundcheck checklist reset'); }

    function renderChecklist() {
      const container = document.getElementById('checklist-phases-container');
      if (!container) return;
      let total = 0, done = 0;
      content.CHECKLIST_PHASES.forEach(p => p.items.forEach(it => { total++; if (checkedItems[it.id]) done++; }));
      const pct = total ? Math.round((done / total) * 100) : 0;
      document.getElementById('checklist-progress-text').textContent = `${done} / ${total} Steps Completed (${pct}%)`;
      document.getElementById('checklist-progress-bar').style.setProperty('--pct', pct + '%');
      container.innerHTML = html`${content.CHECKLIST_PHASES.map(p => {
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

    function filterMatrix(group) {
      matrixFilter = group;
      portalState.setPref('matrixFilter', group);
      document.querySelectorAll('#matrix-band-pills button').forEach(btn => {
        const g = btn.getAttribute('data-matrix-grp') || (btn.textContent.includes('Sub') ? 'LOW' : (btn.textContent.includes('Mud') ? 'MID' : (btn.textContent.includes('Honk') ? 'HIGH' : 'ALL')));
        btn.className = (g === group)
          ? 'chip-btn is-on'
          : 'chip-btn btn-subtle';
      });
      renderMatrix();
    }
    function renderMatrix() {
      const container = document.getElementById('matrix-cards-container');
      if (!container) return;
      const rows = content.MATRIX_ZONES.filter(z => matrixFilter === 'ALL' || z.group === matrixFilter);
      container.innerHTML = html`${rows.map(z => html`
        <div class="dept-card stack-3">
          <div class="row-between">
            <h3 class="card-title text-main">${z.zone}</h3>
            <span class="pill-sm chip-blue">${z.group} BAND</span>
          </div>
          <div class="dept-subtle-box"><div class="label-caps tone-ok">Dominant Band Owner (Fundamental / Formant)</div><div class="body-strong text-main">${z.owner}</div></div>
          <div class="dept-subtle-box"><div class="label-caps tone-danger">Masking Culprit &amp; Acoustic Overlap</div><div class="body-sm-kicked text-sec">${z.conflict}</div></div>
          <div class="dept-subtle-box accent-left"><div class="label-caps tone-blue">Complementary EQ &amp; Unmasking Fix (${CFG.consoleShort})</div><div class="body-sm-kicked text-sec">${z.fix}</div></div>
        </div>
      `)}`;
    }

    function renderSnakeGrid() {
      const grid = document.getElementById('snake-grid');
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

      const outGrid = document.getElementById('snake-outputs-grid');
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

      const conOutGrid = document.getElementById('console-outputs-grid');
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

    function copyCrewPatchWhatsApp() {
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
        const input = info.status === 'ACTIVE' ? channelById(info.channel) : null;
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
• Faulty: ${consoleFaultText()}

*${brand} OUTPUTS (${CFG.outputRange}) & CONSOLE MIXES (${CFG.busRange}):*
${outLines.join('\n')}`;
      navigator.clipboard?.writeText(text);
      showToast(`Copied Official ${CFG.snakeBrand} & Console Patch List!`);
    }

    const CALC_DEFAULTS = { dist: 3.2, temp: 28, bpm: 76 };
    const calcNum = (id, fallback) => {
      const v = parseFloat(document.getElementById(id)?.value);
      return Number.isFinite(v) ? v : fallback;
    };
    function setQuickDistance(m) { document.getElementById('calc-dist').value = m; updateAcousticCalc(); }
    function saveCalcState() {
      const state = {
        dist: calcNum('calc-dist', CALC_DEFAULTS.dist),
        temp: calcNum('calc-temp', CALC_DEFAULTS.temp),
        xover: calcNum('calc-xover', rig.pa.dsp.crossoverHz),
        bpm: calcNum('calc-bpm', CALC_DEFAULTS.bpm)
      };
      portalState.set('calcState', JSON.parse(JSON.stringify(state))); // NaN → null, as in a backup
    }

    function restoreCalcState() {
      const saved = portalState.get('calcState', null) || {};
      const put = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      put('calc-dist', typeof saved.dist === 'number' ? saved.dist : CALC_DEFAULTS.dist);
      put('calc-temp', typeof saved.temp === 'number' ? saved.temp : CALC_DEFAULTS.temp);
      put('calc-xover', typeof saved.xover === 'number' ? saved.xover : rig.pa.dsp.crossoverHz);
      updateAcousticCalc(false);
      updateBPMCalc(typeof saved.bpm === 'number' ? saved.bpm : CALC_DEFAULTS.bpm, false);
    }

    function updateAcousticCalc(persist = true) {
      const dist = calcNum('calc-dist', CALC_DEFAULTS.dist);
      const temp = calcNum('calc-temp', CALC_DEFAULTS.temp);
      const xover = calcNum('calc-xover', rig.pa.dsp.crossoverHz);
      const speed = 331.3 + 0.606 * temp;
      const delayMs = (dist / speed) * 1000;
      document.getElementById('out-delay-ms').textContent = delayMs.toFixed(2) + ' ms';
      // Samples at the rig's recording / console sample rate (48 kHz on the built-in rig).
      document.getElementById('out-delay-smp').textContent = Math.round((delayMs / 1000) * rig.recording.sampleRateHz) + ' smp';
      document.getElementById('out-speed').textContent = speed.toFixed(1) + ' m/s';
      document.getElementById('out-wavelength').textContent = (speed / Math.max(20, xover)).toFixed(2) + ' m';
      const wlLabel = document.getElementById('out-wavelength-label');
      if (wlLabel) wlLabel.textContent = `${Math.round(xover)}Hz Wavelength`;
      if (persist) saveCalcState();
    }

    function updateBPMCalc(val, persist = true) {
      const bpm = Math.max(40, Math.min(220, parseFloat(val) || CALC_DEFAULTS.bpm));
      document.getElementById('calc-bpm').value = bpm;
      document.getElementById('slider-bpm').value = bpm;
      const q = 60000 / bpm;
      document.getElementById('bpm-quarter').textContent = Math.round(q) + ' ms';
      document.getElementById('bpm-dotted8').textContent = Math.round(q * 0.75) + ' ms';
      document.getElementById('bpm-eighth').textContent = Math.round(q * 0.5) + ' ms';
      document.getElementById('bpm-predelay').textContent = Math.round(q / 16) + ' ms';
      document.getElementById('bpm-decay').textContent = ((q * 2) / 1000).toFixed(2) + ' s';
      if (persist) saveCalcState();
    }

    function tapTempo() {
      const now = performance.now();
      tapTimes.push(now);
      if (tapTimes.length > 5) tapTimes.shift();
      if (tapTimes.length >= 2) {
        let sum = 0;
        for (let i = 1; i < tapTimes.length; i++) sum += (tapTimes[i] - tapTimes[i - 1]);
        const bpm = Math.round(60000 / (sum / (tapTimes.length - 1)));
        if (bpm >= 45 && bpm <= 210) updateBPMCalc(bpm);
      }
    }

    function renderStrategies() {
      const grid = document.getElementById('strategy-cards-grid');
      if (!grid) return;
      const cat = document.getElementById('strategy-cat-filter')?.value || 'ALL';
      const all = [...content.DEFAULT_STRATEGIES, ...customStrategies].filter(s => cat === 'ALL' || s.cat === cat);
      grid.innerHTML = html`${all.map(s => html`<div class="dept-card stack-2h"><span class="pill-sm chip-blue">${s.cat}</span><h4 class="item-title text-main">${s.title}</h4><p class="body-sm-relaxed text-sec">${s.body}</p></div>`)}`;
    }
    function openStrategyModal() { const m = document.getElementById('modal-strategy'); m.hidden = false; }
    function closeStrategyModal() { const m = document.getElementById('modal-strategy'); m.hidden = true; }
    function saveCustomStrategy() {
      const title = clipText(document.getElementById('strat-title').value.trim(), LIMITS.stratTitle);
      const body = clipText(document.getElementById('strat-body').value.trim(), LIMITS.stratBody);
      const rawCat = document.getElementById('strat-cat').value;
      const cat = STRATEGY_CATS.includes(rawCat) ? rawCat : STRATEGY_CATS[0];
      if (!title || !body) return;
      if (customStrategies.length >= LIMITS.maxStrats) { showToast(`Limit reached: ${LIMITS.maxStrats} custom strategies.`); return; }
      customStrategies.push({ id: 'cust_' + Date.now(), cat, title, body });
      portalState.set('customStrategies', customStrategies);
      closeStrategyModal(); renderStrategies(); showToast('Added strategy to Vault!');
    }

    /* Cycle one gear item's status, found by its stable id (never by list position: another tab or a
       restore can reorder or shorten the list between render and click). */
    function toggleGearStatus(gearId) {
      const states = ['Healthy', 'Needs Attention', 'Faulty / Bypassed'];
      const item = gearInventory.find(g => g.id === gearId);
      if (!item) { renderGearInventory(); return; }
      item.status = states[(states.indexOf(item.status) + 1) % states.length];
      portalState.set('gearInventory', gearInventory);
      renderGearInventory();
      showToast(`${item.id} status updated`);
    }
    function renderGearInventory() {
      const tbody = document.getElementById('gear-inventory-body');
      if (!tbody) return;
      tbody.innerHTML = html`${gearInventory.map(g => {
        const pill = g.status === 'Healthy' ? 'state-ok' : (g.status === 'Needs Attention' ? 'state-warn' : 'state-danger');
        return html`<tr><td class="caption-bold tone-blue">${g.id}</td><td class="emph text-main">${g.name}</td><td class="text-sec">${g.role}</td><td class="text-sec cell-wide">${g.note}</td><td><button type="button" data-action="toggle-gear-status" data-arg="${g.id}" class="status-btn ${pill}">${g.status}</button></td></tr>`;
      })}`;
    }



    // =========================================================================
    // RECORDING & EDITING STUDIO (PRESONUS CAPTURE + ADOBE AUDITION)
    // =========================================================================
    function updateRecordingCalc(persist = true) {
      const trEl = document.getElementById('rec-tracks');
      const minEl = document.getElementById('rec-mins');
      const srEl = document.getElementById('rec-sr');
      const bitEl = document.getElementById('rec-bits');
      if (!trEl || !minEl || !srEl || !bitEl) return;

      const tracks = Math.max(1, Math.min(rig.console.channelCount, parseInt(trEl.value || '24', 10) || 1));
      const mins = Math.max(1, Math.min(600, parseFloat(minEl.value || '120')));
      const sr = parseInt(srEl.value, 10) || rig.recording.sampleRateHz;
      const bits = parseInt(bitEl.value || '24', 10);

      const bytesPerSecPerTrack = sr * (bits / 8);
      const totalBytesPerSec = bytesPerSecPerTrack * tracks;
      const mbPerSec = totalBytesPerSec / (1024 * 1024);
      const totalSecs = mins * 60;
      const totalGb = (totalBytesPerSec * totalSecs) / (1024 * 1024 * 1024);
      const mp3SpotifyMb = ((320000 / 8) * totalSecs) / (1024 * 1024);
      const mp3TelegramMb = ((96000 / 8) * totalSecs) / (1024 * 1024);

      const outWav = document.getElementById('rec-out-wav-gb');
      const outRate = document.getElementById('rec-out-rate');
      const outMp3Hi = document.getElementById('rec-out-mp3-hi');
      const outMp3Tg = document.getElementById('rec-out-mp3-tg');
      if (outWav) outWav.textContent = totalGb.toFixed(2) + ' GB';
      if (outRate) outRate.textContent = mbPerSec.toFixed(2) + ' MB/s';
      if (outMp3Hi) outMp3Hi.textContent = mp3SpotifyMb.toFixed(1) + ' MB';
      if (outMp3Tg) outMp3Tg.textContent = mp3TelegramMb.toFixed(1) + ' MB';

      if (persist) {
        portalState.set('recCalcState', { tracks, mins, sr, bits });
      }
    }

    /* Sample-rate choices: the rig's rate (the default) and its alternate rate, plus 48 / 44.1 kHz. */
    function fillSampleRateSelect(sel) {
      const rates = [...new Set([rig.recording.sampleRateHz, rig.recording.altSampleRateHz, 48000, 44100].filter(Boolean))].sort((a, b) => b - a);
      const label = hz => `${(hz / 1000).toFixed(1)} kHz${hz === rig.recording.sampleRateHz ? ' (Rig Default)' : ''}`;
      sel.innerHTML = html`${rates.map(hz => html`<option value="${hz}">${label(hz)}</option>`)}`;
    }

    function restoreRecordingCalc() {
      const saved = portalState.get('recCalcState', null) || {};
      const trEl = document.getElementById('rec-tracks');
      const srEl = document.getElementById('rec-sr');
      if (trEl) trEl.max = String(rig.console.channelCount);
      if (srEl) fillSampleRateSelect(srEl);
      if (saved.tracks && trEl) trEl.value = saved.tracks;
      if (saved.mins && document.getElementById('rec-mins')) document.getElementById('rec-mins').value = saved.mins;
      if (srEl) srEl.value = String(saved.sr && [...srEl.options].some(o => o.value === String(saved.sr)) ? saved.sr : rig.recording.sampleRateHz);
      if (saved.bits && document.getElementById('rec-bits')) document.getElementById('rec-bits').value = saved.bits;
      updateRecordingCalc(false);
    }

    function renderAuditionRackPreset(presetKey) {
      const key = content.AUDITION_RACK_PRESETS[presetKey] ? presetKey : Object.keys(content.AUDITION_RACK_PRESETS)[0];
      activeAuditionPreset = key;
      portalState.setPref('auditionPreset', key);
      const p = content.AUDITION_RACK_PRESETS[key];
      if (!p) return;

      document.querySelectorAll('[data-aud-btn]').forEach(btn => {
        const isAct = btn.getAttribute('data-aud-btn') === key;
        btn.className = isAct
          ? 'seg-btn is-on'
          : 'seg-btn btn-subtle';
      });

      const container = document.getElementById('audition-rack-container');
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

    function toggleRecCheckItem(id) {
      recCheckedItems[id] = !recCheckedItems[id];
      portalState.set('recCheckedItems', recCheckedItems);
      renderRecordingChecklist();
    }

    function resetRecordingChecklist() {
      recCheckedItems = {};
      portalState.set('recCheckedItems', recCheckedItems);
      renderRecordingChecklist();
      showToast('Recording & Editing checklist reset');
    }

    function renderRecordingChecklist() {
      const container = document.getElementById('rec-checklist-container');
      if (!container) return;
      const total = content.RECORDING_CHECKLIST.length;
      const done = content.RECORDING_CHECKLIST.filter(it => recCheckedItems[it.id]).length;
      const pct = total ? Math.round((done / total) * 100) : 0;
      const txtEl = document.getElementById('rec-checklist-progress-text');
      const barEl = document.getElementById('rec-checklist-progress-bar');
      if (txtEl) txtEl.textContent = `${done} / ${total} Recording & Editing Steps Completed (${pct}%)`;
      if (barEl) barEl.style.setProperty('--pct', pct + '%');

      container.innerHTML = html`${content.RECORDING_CHECKLIST.map(it => {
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
      })}`;
    }

    function exportStateJSON() {
      const payload = portalState.exportDocument({
        eventsList, activeEventId, checkedItems, recCheckedItems, customStrategies,
        gearInventory, selectedServiceChannels, channelEqOverrides
      });
      const jsonStr = JSON.stringify(payload, null, 2);
      navigator.clipboard?.writeText(jsonStr);
      showToast('Copied full Vault JSON state to clipboard!');
    }
    function showImportErrors(errors, warnings) {
      const box = document.getElementById('import-errors');
      if (!box) return;
      if (!errors.length) { box.hidden = true; box.innerHTML = ''; return; }
      const MAX = 25;
      box.innerHTML = html`
        <strong>Nothing was restored — fix ${errors.length} problem${errors.length === 1 ? '' : 's'} and try again:</strong>
        <ul>${errors.slice(0, MAX).map(e => html`<li>${e}</li>`)}</ul>
        ${errors.length > MAX ? html`<p>…and ${errors.length - MAX} more.</p>` : ''}
        ${warnings.length ? html`<p class="note-spaced">Also noted (would be ignored): ${warnings.slice(0, 5).join(' · ')}</p>` : ''}`;
      box.hidden = false;
    }
    function openImportModal() {
      const m = document.getElementById('modal-import');
      showImportErrors([], []);
      m.hidden = false;
      document.getElementById('import-json-textarea')?.focus();
    }
    function closeImportModal() { const m = document.getElementById('modal-import'); m.hidden = true; }
    // All-or-nothing restore: validate the whole backup first; apply only if there are zero errors.
    function confirmImportJSON() {
      const result = validateBackup(document.getElementById('import-json-textarea').value, eventsList, { currentRigs: portalState.rigs() });
      if (!result.ok) {
        showImportErrors(result.errors, result.warnings);
        showToast(`Backup rejected — ${result.errors.length} problem${result.errors.length === 1 ? '' : 's'} found. Nothing was changed.`);
        return;
      }
      const v = { ...result.value };
      // An empty gear list means "use the built-in gear log" (as before v1.9): remove the saved section.
      if (v.gearInventory && !v.gearInventory.length) v.gearInventory = undefined;
      const stored = portalState.applyBackup(v); // one write: never half-applied
      const rigChanged = loadActiveRig(); // the backup may carry rigs with another active rig
      readSavedState();
      if (v.prefs) readSavedPrefs();
      if (rigChanged) renderRigViews();
      rerenderSavedState();

      document.getElementById('import-json-textarea').value = '';
      closeImportModal();
      const notes = result.warnings.length ? ` (${result.warnings.length} note${result.warnings.length === 1 ? '' : 's'} — see console)` : '';
      if (result.warnings.length) console.warn('[AGCM portal] Backup import notes:', result.warnings);
      const where = stored ? '' : ' Browser storage is full or blocked, so it is kept for this visit only.';
      showToast((result.legacy
        ? `Restored legacy backup${notes}. Export a fresh backup to upgrade it to schema v${BACKUP_SCHEMA_VERSION}.`
        : `Validated & restored Department Vault state${notes}`) + where);
    }



    function filterChannelButtons(grp) {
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

    function computeServicePatchAssignments() {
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
        if (a.assignedPort === null) {
          const freePort = healthy.find(p => !usedPorts.has(p));
          if (freePort) {
            usedPorts.add(freePort);
            a.assignedPort = freePort;
            a.mode = freePort === a.ch ? '1:1 Direct' : `Soft-Patch (Port ${freePort} → Ch ${a.ch})`;
          } else {
            a.assignedPort = `Local In ${a.ch}`;
            a.mode = `Console Local Input ${a.ch}`;
          }
        }
      });

      return { assignments, usedPortsCount: usedPorts.size };
    }

    function toggleServiceChannelSelection(chId) {
      const c = channelById(chId);
      if (!c) return;
      if (!c.patchable) {
        showToast(`Ch ${c.ch} is an Open console slot (${CFG.snakeBrand} port is broken)`);
        return;
      }
      if (selectedServiceChannels.includes(c.ch)) {
        selectedServiceChannels = selectedServiceChannels.filter(n => n !== c.ch);
      } else {
        selectedServiceChannels = [...selectedServiceChannels, c.ch].sort((a, b) => a - b);
      }
      portalState.set('selectedServiceChannels', selectedServiceChannels);
      renderServicePatchBuilder(); // updates the toggled card in place, so keyboard focus stays on it
    }

    // Event patch presets come from the active rig (rig.patchPresets: channel numbers, unpatchable ones dropped).
    function applyPatchPreset(key) {
      const p = rig.patchPresets[key];
      if (!p) return;
      selectedServiceChannels = [...p.channels];
      portalState.set('selectedServiceChannels', selectedServiceChannels);
      renderServicePatchBuilder();
      showToast(`Applied ${p.label} preset (${selectedServiceChannels.length} inputs)`);
    }

    /* Preset buttons with live input counts; the preset matching the current selection is highlighted. */
    function renderPatchPresetButtons() {
      const wrap = document.getElementById('patch-preset-buttons');
      if (!wrap) return;
      const current = selectedServiceChannels.filter(n => channelByNum(n)?.patchable).join(',');
      const entries = Object.entries(rig.patchPresets);
      if (wrap.getAttribute('data-rig') !== rigSignature) {
        wrap.innerHTML = html`${entries.map(([key, p]) => html`<button type="button" data-action="patch-preset" data-arg="${key}" aria-pressed="false" class="seg-btn btn-subtle">${p.label} (${p.channels.length} Inputs)</button>`)}`;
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
      const selGrid = document.getElementById('service-input-selector-grid');
      const tbody = document.getElementById('generated-service-patch-tbody');
      if (!selGrid || !tbody) return;

      const { assignments, usedPortsCount } = computeServicePatchAssignments();
      const healthyCount = rig.faults.healthyPorts.length;
      const freeCount = Math.max(0, healthyCount - usedPortsCount);

      const cntBadge = document.getElementById('patch-active-count-badge');
      const freeBadge = document.getElementById('patch-spare-ports-badge');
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
            <td class="cell-port">Ch ${pad2(a.ch)}</td>
            <td>
              <div class="emph text-main">${a.name}</div>
              <div class="caption text-mut">${a.mic}</div>
            </td>
            <td>${portBadge}</td>
            <td class="caption-strong ${isSoft ? 'emph tone-warn' : 'text-sec'}">${a.mode}</td>
            <td class="caption text-sec">HPF ${a.hpf} • Pol: ${a.pol} • Gate: ${a.gateKey}</td>
            <td class="caption-strong text-main">${a.bus}</td>
          </tr>
        `;
      })}`;
    }

    function downloadServicePatchCSV() {
      const ev = getActiveEvent();
      const { assignments } = computeServicePatchAssignments();
      const rows = [
        [`${CFG.departmentName} — ${CFG.snakeBrand} & Console Master Patch Sheet`],
        ['Event', ev.name, 'Venue', ev.venue, 'Time', ev.time],
        [`Broken ${CFG.snakeBrand} Ports (DO NOT USE)`, `Ports ${rig.faults.deadPortRanges}`],
        ['Console Open Channels', `Ch ${rig.faults.openChannelRanges} (${rig.faults.softPatchText}); ${consoleFaultText()}`],
        [],
        ['Console Ch', 'Input Source', 'Mic / DI', 'Physical Port', 'Console Patch Mode', 'HPF', 'Polarity', 'Gate Key', 'Bus Routing']
      ];
      assignments.forEach(a => {
        rows.push([
          `Ch ${pad2(a.ch)}`,
          a.name,
          a.mic,
          typeof a.assignedPort === 'number' ? `Port ${pad2(a.assignedPort)}` : a.assignedPort,
          a.mode,
          a.hpf,
          a.pol,
          a.gateKey,
          a.bus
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
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      downloadBlob(blob, `AGCM_Patch_${ev.name.replace(/[^a-zA-Z0-9]+/g, '_')}.csv`);
      showToast('Downloaded Service Patch CSV');
    }

    /* ── Print / Save PDF (patch sheet & service cue sheet) ──
       Sets <html data-print="patch|cues"> so css/portal.css prints only that sheet, whichever module is
       open, and fills the print-only header (service, venue, guardrails or crew). Everything is cleared on
       afterprint. 'auto' (top banner) picks the sheet for the current module, else prints the module itself. */
    function buildPrintSheetHeader(kind, ev) {
      const printed = new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      const meta = html`<p class="psh-meta"><strong>Service:</strong> ${ev.name} &nbsp;|&nbsp; <strong>Venue:</strong> ${ev.venue} &nbsp;|&nbsp; <strong>Schedule:</strong> ${ev.time}</p>`;
      if (kind === 'patch') {
        const { assignments } = computeServicePatchAssignments();
        return html`
          <h1>${CFG.departmentName} — ${CFG.snakeBrand} &amp; Console Patch Sheet</h1>
          ${meta}
          <div class="warn"><strong>HARDWARE GUARDRAILS:</strong> Broken ${CFG.snakeBrand} Ports <strong>${rig.faults.deadPortRanges}</strong> — DO NOT USE (leave Console Ch ${rig.faults.openChannelRanges} open; ${rig.faults.softPatchText}). Console: ${consoleFaultText()}.</div>
          <p class="psh-foot">${assignments.length} inputs in this service patch • Printed ${printed} from the AGCM - KNUST Crew Portal</p>
        `;
      }
      return html`
        <h1>${CFG.departmentName} — Order of Service &amp; Technical Cue Sheet</h1>
        ${meta}
        ${ev.notes ? html`<p class="psh-notes"><strong>Technical notes:</strong> ${ev.notes}</p>` : ''}
        <table class="psh-crew">
          <thead><tr><th>Crew role</th><th>Assigned</th></tr></thead>
          <tbody>${ev.crew.map(c => html`<tr><td>${c.role}</td><td>${c.person || '—'}</td></tr>`)}</tbody>
        </table>
        <p class="psh-foot">${ev.cues.length} cues • Printed ${printed} from the AGCM - KNUST Crew Portal</p>
      `;
    }

    function printSheet(kind) {
      if (kind === 'auto') kind = currentView === 'patch' ? 'patch' : (currentView === 'planner' ? 'cues' : '');
      if (kind !== 'patch' && kind !== 'cues') kind = '';
      const root = document.documentElement;
      const header = document.getElementById('print-sheet-header');
      const ev = getActiveEvent();

      if (kind === 'patch') { renderSnakeGrid(); renderServicePatchBuilder(); }
      if (kind === 'cues') renderPlanner();
      if (header) header.innerHTML = kind && ev ? buildPrintSheetHeader(kind, ev) : '';
      if (kind) root.setAttribute('data-print', kind);
      else root.removeAttribute('data-print');

      const cleanup = () => {
        root.removeAttribute('data-print');
        if (header) header.innerHTML = '';
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
    }

    function downloadServicePatchHTML() {
      const ev = getActiveEvent();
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
        <div class="warn"><strong>HARDWARE GUARDRAILS:</strong> Broken ${CFG.snakeBrand} Ports: <strong>${rig.faults.deadPortRanges}</strong> (Leave Console Ch ${rig.faults.openChannelRanges} Open; ${rig.faults.softPatchText}). Console: ${consoleFaultText()}. ${CFG.snakeBrand} Outputs: ${outputsSummary}.</div>
        <h2>1. Input Patch (${CFG.snakeBrand} Ports ${CFG.inputRange} → Console Ch ${CFG.channelRange})</h2>
        <table><thead><tr><th>Console Ch</th><th>Input Source &amp; Mic</th><th>Physical Port</th><th>Console Patch Mode</th><th>HPF / Polarity / Gate</th><th>Bus &amp; Monitor</th></tr></thead><tbody>${rowsHtml}</tbody></table>
        <h2 class="next">2. Output Patch (Console ${CFG.busRange} → ${CFG.snakeBrand} Returns ${CFG.outputRange})</h2>
        <table><thead><tr><th>Console Output</th><th>Bus Name</th><th>AudioLink Output</th><th>Routing Note</th></tr></thead><tbody>${outRowsHtml}</tbody></table>
      </body></html>`);
      // Standalone file opened from a phone's Downloads folder: plain text only, no sprite icons or /assets links.
      // Its embedded stylesheet is the only one in the codebase (allowlisted in scripts/check-html.mjs): the saved file
      // is opened from disk with no CSP. Cells use classes, never inline style attributes.
      const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8;' });
      downloadBlob(blob, `AGCM_Patch_${ev.name.replace(/[^a-zA-Z0-9]+/g, '_')}.html`);
      showToast('Downloaded Printable Service Patch Sheet');
    }


    function downloadDeptDoc(docKey) {
      const d = content.DEPT_DOCS[docKey];
      if (!d) return;
      const blob = new Blob([d.content], { type: 'text/markdown;charset=utf-8;' });
      downloadBlob(blob, d.fname);
      showToast('Downloaded ' + d.fname);
    }

    function restoreMasteringSim() {
      const saved = portalState.get('masteringState', null);
      if (saved) {
        const driveEl = document.getElementById('slider-mast-drive');
        const compEl = document.getElementById('slider-mast-comp');
        const widthEl = document.getElementById('slider-mast-width');
        const ceilEl = document.getElementById('slider-mast-ceiling');
        if (driveEl && typeof saved.drive === 'number') driveEl.value = saved.drive;
        if (compEl && typeof saved.comp === 'number') compEl.value = saved.comp;
        if (widthEl && typeof saved.width === 'number') widthEl.value = saved.width;
        if (ceilEl && typeof saved.ceil === 'number') ceilEl.value = saved.ceil;
      }
      updateMasteringSim(false);
    }

    function updateMasteringSim(persist = true) {
      const driveEl = document.getElementById('slider-mast-drive');
      const compEl = document.getElementById('slider-mast-comp');
      const widthEl = document.getElementById('slider-mast-width');
      const ceilEl = document.getElementById('slider-mast-ceiling');
      if (!driveEl || !compEl || !widthEl || !ceilEl) return;

      const drive = parseFloat(driveEl.value);
      const comp = parseFloat(compEl.value);
      const width = parseInt(widthEl.value, 10);
      const ceil = parseFloat(ceilEl.value);

      document.getElementById('lbl-mast-drive').textContent = (drive >= 0 ? '+' : '') + drive.toFixed(1) + ' dB';
      document.getElementById('lbl-mast-comp').textContent = comp.toFixed(1) + ':1 ' + (comp <= 2.5 ? '(Glue)' : '(Dense)');
      document.getElementById('lbl-mast-width').textContent = width + '%';
      document.getElementById('lbl-mast-ceiling').textContent = ceil.toFixed(1) + ' dBTP';

      const gr = -Math.min(6.5, Math.max(0.5, (drive + 6) * 0.18 * (comp / 2)));
      const lufs = Math.min(-6.5, Math.max(-22.0, -17.5 + drive + (gr * 0.35)));
      document.getElementById('mast-lufs-readout').textContent = lufs.toFixed(1) + ' LUFS';
      document.getElementById('mast-gr-readout').textContent = gr.toFixed(1) + ' dB';
      document.getElementById('mast-tp-readout').textContent = ceil.toFixed(1) + ' dBTP';

      const pct = Math.min(98, Math.max(18, Math.round(((lufs + 24) / 18) * 100)));
      const fill = document.getElementById('mast-meter-fill');
      if (fill) fill.style.setProperty('--pct', pct + '%');

      if (persist) {
        portalState.set('masteringState', { drive, comp, width, ceil });
      }
      const verdict = document.getElementById('mast-profile-verdict');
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

    function applyMasteringPreset(mode) {
      const driveEl = document.getElementById('slider-mast-drive');
      const compEl = document.getElementById('slider-mast-comp');
      const widthEl = document.getElementById('slider-mast-width');
      const ceilEl = document.getElementById('slider-mast-ceiling');
      if (!driveEl) return;
      if (mode === 'streaming') {
        driveEl.value = 4.2; compEl.value = 2.0; widthEl.value = 112; ceilEl.value = -1.0;
      } else if (mode === 'sermon') {
        driveEl.value = 2.0; compEl.value = 1.5; widthEl.value = 100; ceilEl.value = -1.5;
      } else {
        driveEl.value = 6.5; compEl.value = 3.0; widthEl.value = 118; ceilEl.value = -0.8;
      }
      updateMasteringSim();
      showToast('Loaded ' + mode.replace('_', ' ') + ' mastering chain preset');
    }

    

    // =========================================================================
    // SHARED-DEVICE PRIVACY SCREEN
    // Hides the workspace on shared booth devices. It is NOT access control:
    // the hash and all portal data ship to every visitor in public files.
    // =========================================================================
    const GATE_STORAGE_KEY = 'agcm_portal_auth_v1'; // deliberately NOT in PortalState: never exported or restored
    let gateMemory = ''; // keeps an unlock for this visit when storage is blocked

    async function sha256Hex(str) {
      const clean = String(str || '').trim().toLowerCase();
      if (!(window.crypto && window.crypto.subtle && window.TextEncoder)) return null; // needs HTTPS / localhost
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    function isPortalUnlocked() {
      const gateCfg = CFG.accessGate || {};
      if (gateCfg.enabled === false) return true;
      try {
        const raw = store.get(GATE_STORAGE_KEY) || gateMemory;
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.hash !== gateCfg.passcodeHash) return false;
        if (parsed.exp && Date.now() > parsed.exp) return false;
        return true;
      } catch (e) {
        return false;
      }
    }

    function syncPortalGateUI() {
      const gateEl = document.getElementById('portal-auth-gate');
      const hintEl = document.getElementById('portal-gate-hint');
      const gateCfg = CFG.accessGate || {};
      if (hintEl && gateCfg.hint) hintEl.textContent = gateCfg.hint;
      if (!gateEl) return;
      const unlocked = isPortalUnlocked();
      gateEl.hidden = unlocked;
      document.body.classList.toggle('portal-locked', !unlocked);
      if (!unlocked) {
        const inp = document.getElementById('portal-gate-input');
        if (inp) setTimeout(() => inp.focus(), 40);
      }
    }

    async function submitPortalGate(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const inp = document.getElementById('portal-gate-input');
      const err = document.getElementById('portal-gate-error');
      const gateCfg = CFG.accessGate || {};
      const val = inp ? inp.value : '';
      const digest = await sha256Hex(val);
      if (digest === null) {
        if (err) err.textContent = 'Unlocking needs a secure (HTTPS) connection. Open the portal from the official https:// link.';
        return;
      }
      if (digest === gateCfg.passcodeHash) {
        const ttl = gateCfg.sessionTtlMs || (12 * 60 * 60 * 1000);
        gateMemory = JSON.stringify({ hash: digest, exp: Date.now() + ttl });
        store.set(GATE_STORAGE_KEY, gateMemory);
        if (inp) inp.value = '';
        if (err) err.textContent = '';
        syncPortalGateUI();
        showToast('Privacy screen lifted on this device');
      } else {
        if (err) err.textContent = 'That code did not match. Ask the Technical Head or Console Head for the current screen code.';
        if (inp) inp.select();
      }
    }

    function lockPortalGate() {
      gateMemory = '';
      store.remove(GATE_STORAGE_KEY);
      syncPortalGateUI();
      showToast('Privacy screen on for this device');
    }

    function hydratePortalConfigDOM() {
      // New-plan venue list from the active rig (the open plan's own venue select is filled by renderPlanner).
      fillVenueSelect(document.getElementById('new-ev-venue'), CFG.primaryVenue);
      // Quick distance buttons in the calculators
      const qdWrap = document.getElementById('calc-quick-distances');
      if (qdWrap) {
        qdWrap.innerHTML = html`${CFG.quickDistances.map(d =>
          html`<button type="button" data-action="quick-distance" data-arg="${d.m}" class="seg-btn-soft btn-subtle">${d.label}</button>`
        )}`;
      }
      // "MIX 2 left Open • MIX 1 → Out C, MIX 3 → Out H, …" for the console outputs card.
      const openBuses = rig.buses.filter(b => b.status === 'OPEN').map(b => b.label);
      const fed = rig.buses.filter(b => b.status === 'ACTIVE').map(b => `${b.label} → Out ${b.outputPort}`);
      const busRoutingSummary = [openBuses.length ? `${openBuses.join(', ')} left Open` : '', fed.join(', ')].filter(Boolean).join(' • ');
      const f = rig.faults;
      const values = {
        ...CFG,
        deadPortRanges: f.deadPortRanges,
        openConsoleChRanges: f.openChannelRanges,
        sparePortRanges: f.sparePortRanges,
        directPatchText: f.directPatchText,
        softPatchText: f.softPatchText,
        healthyPortCount: String(f.healthyPorts.length),
        activePortCount: String(f.activePorts.length),
        brokenFaderCh: f.brokenFaderText,
        brokenMix: f.faultyBusText,
        deadSnakePorts: f.deadPorts.join(', ') || 'none',
        busRoutingSummary
      };
      // Hydrate text/html elements tagged with data-cfg-tpl ({name} → values[name]; unknown names stay).
      // TRUSTED PATH: data-cfg-tpl markup and rig labels are authored in this repo or a validated rig
      // preset; only data-cfg-html elements are parsed as HTML, and their values are escaped first.
      const esc = v => String(v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      document.querySelectorAll('[data-cfg-tpl]').forEach(el => {
        const asHtml = el.hasAttribute('data-cfg-html');
        const rendered = (el.getAttribute('data-cfg-tpl') || '').replace(/\{([A-Za-z]+)\}/g, (m, k) => {
          const v = values[k];
          if (v === undefined || v === null || typeof v === 'object') return m;
          return asHtml ? esc(v) : String(v);
        });
        if (asHtml) el.innerHTML = rendered;
        else el.textContent = rendered;
      });
    }


    // Centralized Event Delegation (Replaces 140+ inline onclick/oninput/onchange handlers)
    function bindPortalDelegatedEvents() {
      document.addEventListener('click', e => {
        const el = e.target.closest('[data-action]');
        if (!el) return;
        const action = el.getAttribute('data-action');
        const arg = el.getAttribute('data-arg');
        switch (action) {
          case 'switch-view': switchView(arg); break;
          case 'switch-view-mob': switchView(arg); closeMobilePortalGrid(); break;
          case 'step-view': stepPortalView(parseInt(arg, 10)); break;
          case 'toggle-mobile-grid': toggleMobilePortalGrid(); break;
          case 'copy-run-sheet': copyEventRunSheetWhatsApp(); break;
          case 'download-patch-html': downloadServicePatchHTML(); break;
          case 'download-patch-csv': downloadServicePatchCSV(); break;
          case 'print-sheet': printSheet(arg); break;
          case 'lock-portal': lockPortalGate(); break;
          case 'export-json': exportStateJSON(); break;
          case 'open-import-modal': openImportModal(); break;
          case 'close-import-modal': closeImportModal(); break;
          case 'confirm-import-json': confirmImportJSON(); break;
          case 'open-new-event-modal': openNewEventModal(); break;
          case 'close-new-event-modal': closeNewEventModal(); break;
          case 'create-new-event': createNewEvent(); break;
          case 'open-add-cue-modal': openAddCueModal(); break;
          case 'close-add-cue-modal': closeAddCueModal(); break;
          case 'save-new-cue': saveNewCue(); break;
          case 'open-strategy-modal': openStrategyModal(); break;
          case 'close-strategy-modal': closeStrategyModal(); break;
          case 'save-custom-strategy': saveCustomStrategy(); break;
          case 'mastering-preset': applyMasteringPreset(arg); break;
          case 'audition-preset': renderAuditionRackPreset(arg); break;
          case 'reset-rec-checklist': resetRecordingChecklist(); break;
          case 'before-after': renderBeforeAfterChart(arg); break;
          case 'toggle-problem-ghost': toggleProblemGhost(); break;
          case 'reset-channel-eq': resetCurrentChannelEQ(); break;
          case 'filter-channels': filterChannelButtons(arg); break;
          case 'select-channel': selectChannel(arg); break;
          case 'load-channel-editor':
            selectChannel(arg);
            switchView('channels');
            break;
          case 'checklist-filter': setChecklistFilter(arg); break;
          case 'reset-checklist': resetChecklist(); break;
          case 'matrix-filter': filterMatrix(arg); break;
          case 'copy-crew-patch': copyCrewPatchWhatsApp(); break;
          case 'patch-preset': applyPatchPreset(arg); break;
          case 'toggle-patch-ch': toggleServiceChannelSelection(arg); break;
          case 'quick-distance': setQuickDistance(parseFloat(arg)); break;
          case 'tap-tempo': tapTempo(); break;
          case 'download-doc': downloadDeptDoc(arg); break;
          case 'cycle-cue': cycleCueStatus(arg); break;
          case 'remove-cue': removeCue(arg); break;
          case 'toggle-gear-status': toggleGearStatus(arg); break;
        }
      });

      document.addEventListener('input', e => {
        const el = e.target.closest('[data-input-action]');
        if (!el) return;
        const action = el.getAttribute('data-input-action');
        const arg = el.getAttribute('data-arg');
        switch (action) {
          case 'update-mastering-sim': updateMasteringSim(); break;
          case 'update-event-meta': updateActiveEventMeta(); break;
          case 'update-crew-member': updateCrewMember(arg, el.value); break;
          case 'render-forensic-table': renderForensicTable(); break;
          case 'eq-slider-change': onEQSliderChange(); break;
          case 'update-acoustic-calc': updateAcousticCalc(); break;
          case 'update-bpm-calc': updateBPMCalc(el.value); break;
          case 'update-rec-calc': updateRecordingCalc(); break;
        }
      });

      document.addEventListener('change', e => {
        const el = e.target.closest('[data-change-action]');
        if (!el) return;
        const action = el.getAttribute('data-change-action');
        const arg = el.getAttribute('data-arg');
        switch (action) {
          case 'select-event': selectEvent(el.value); break;
          case 'update-event-meta': updateActiveEventMeta(); break;
          case 'render-forensic-table': renderForensicTable(); break;
          case 'render-strategies': renderStrategies(); break;
          case 'toggle-check-item': toggleCheckItem(arg); break;
          case 'toggle-rec-check': toggleRecCheckItem(arg); break;
          case 'update-rec-calc': updateRecordingCalc(); break;
        }
      });

      document.addEventListener('submit', e => {
        const el = e.target.closest('[data-submit-action]');
        if (!el) return;
        if (el.getAttribute('data-submit-action') === 'submit-portal-gate') {
          submitPortalGate(e);
        }
      });
    }

    window.addEventListener('DOMContentLoaded', () => {
      bindPortalDelegatedEvents();
      rigEditor = createRigEditor({ portalState, getRig: () => rig, onRigChange: applyRigChange, toast: showToast });
      renderRigViews(); // config text, channel groups/buttons, EQ rack, colour codes, snake grid, reference lab
      syncPortalGateUI();
      restoreMasteringSim();
      restoreRecordingCalc();
      renderAuditionRackPreset(activeAuditionPreset);
      renderRecordingChecklist();
      renderPlanner();
      renderBeforeAfterChart(activeBeforeAfterKey);
      selectChannel(currentChannelId);
      setChecklistFilter(checklistFilter);
      filterMatrix(matrixFilter);
      renderServicePatchBuilder();
      restoreCalcState();
      renderStrategies();
      renderGearInventory();
      
      switchView(currentView);
      // Touch swipe to step between portal modules. Bound ONLY to the mobile module bar, so scrolling or
      // touching the patch grid, cue list or any other workspace content mid-service can never switch tabs.
    (function initPortalTouchSwipe() {
      const col = document.querySelector('.portal-mobile-bar');
      if (!col) return;
      let startX = 0, startY = 0, startT = 0, ignoreSwipe = false;
      col.addEventListener('touchstart', e => {
        if (!e.touches || e.touches.length !== 1) return;
        const t = e.target;
        // The open module grid is for tapping a module, not swiping.
        if (t && t.closest('input, textarea, select, #portal-mobile-grid')) {
          ignoreSwipe = true;
          return;
        }
        ignoreSwipe = false;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        startT = Date.now();
      }, { passive: true });

      col.addEventListener('touchend', e => {
        if (ignoreSwipe || !startT || !e.changedTouches || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        const dt = Date.now() - startT;
        startT = 0;
        if (dt <= 600 && Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.8) {
          stepPortalView(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    })();
    });
  
    (function(){function go(){var v=location.hash.slice(1);if(v&&document.getElementById('view-'+v))switchView(v);}go();window.addEventListener('hashchange',go);})();

window.addEventListener('agcm-theme-change', () => {
  try { drawEQCurve(); } catch (e) {}
});

