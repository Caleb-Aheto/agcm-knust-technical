/* =========================================================
   AGCM - KNUST Crew Portal  |  js/portal/main.js  (ES module entry for tools/foh-portal.html)
   The shared state / render coordinator. Each of the 7 workspace tools lives in its own module under
   js/portal/modules/ (planner, rig-patch, channels, soundcheck, recording-mastering, reference, gear);
   this file owns only what is shared between them:
   • PortalState (js/portal/state.js): one versioned document, "agcm_portal_state", in the same validated
     shape as a JSON backup (js/portal/schema.js). Modules read and write their own sections through it.
   • The ACTIVE rig (PortalState → js/rig/presets.js → deriveRig), the content built for it
     (data/content/* buildContent(rig)) and CFG (site settings + the rig labels the page shows). Nothing
     in the portal hard-codes a channel count or numbering; renderRigViews() redraws every rig-dependent
     part when the active rig changes (another tab saved, a backup was restored, or the Rig Editor saved).
   • Navigation: the module rail (WAI-ARIA tablist), mobile module bar / grid, in-page section jump bars,
     and URL-hash routing — including the hashes of the old 10-module layout (data/modules.js
     LEGACY_PORTAL_ROUTES), so old bookmarks never land on a blank panel.
   • Delegated events: every data-action / data-input-action / data-change-action is looked up in the
     modules' action tables, so no inline handlers exist anywhere.
   • Backup export / restore, print sheets, the [data-cfg-tpl] text and the shared-device privacy screen.

   Module contract (all members optional except id): { id, init(), readState(), readPrefs(), renderRig(),
   render(), onShow(), onPlanSwitch(), onThemeChange(), exportState(), printHeader(kind, ev, meta, printed),
   actions, inputActions, changeActions }. A module reads ctx.rig / ctx.content / ctx.CFG at call time,
   never caches them, so a rig change is picked up by the next render.
   ========================================================= */
import '../site.js'; // shared header/footer, theme, toast, offline indicator — runs first
import { html, icon, toast, store, copyText, openDialog, closeDialog, trackDialog } from '../core.js';
import { APP_VERSION } from '../version.js';
import { PORTAL_MODULES, PORTAL_MODULE_IDS, portalModule, resolvePortalRoute } from '../../data/modules.js';
import { SITE } from '../../data/site.js';
import { formatRanges } from '../rig/derive.js';
import { DEFAULT_EVENTS, buildContent as buildDefaultsContent } from '../../data/content/defaults.js';
import { buildContent as buildEqGuideContent } from '../../data/content/eq-guides.js';
import { buildContent as buildChecklistContent } from '../../data/content/checklists.js';
import { buildContent as buildStrategyContent } from '../../data/content/strategies.js';
import { buildContent as buildSopContent } from '../../data/content/sops.js';
import { BACKUP_SCHEMA_VERSION } from './schema.js';
import { validateBackup } from './migrate.js';
import { PortalState } from './state.js';
import { pad2, byId, fillTemplate, acceptConfirm, cancelConfirm, keepFocus } from './helpers.js';
import { createPlanner } from './modules/planner.js';
import { createRigPatch } from './modules/rig-patch.js';
import { createChannels } from './modules/channels.js';
import { createSoundcheck } from './modules/soundcheck.js';
import { createRecordingMastering } from './modules/recording-mastering.js';
import { createReference } from './modules/reference.js';
import { createGear } from './modules/gear.js';

// =========================================================================
// SAVED STATE (PortalState). The first load on a device moves the pre-v1.9 keys into the document;
// see js/portal/migrate.js. Invalid saved fields are dropped, valid data is kept.
// =========================================================================
let browserStorage = null, tabStorage = null;
try { browserStorage = window.localStorage; } catch (e) { /* blocked: the portal runs from memory */ }
try { tabStorage = window.sessionStorage; } catch (e) { /* blocked: the open plan is remembered until a reload */ }
const portalState = new PortalState(browserStorage, { appVersion: APP_VERSION, defaultEvents: DEFAULT_EVENTS, tabStorage });
const stateReport = portalState.load();
if (stateReport.issues.length) console.warn('[AGCM portal] Cleaned saved state on load:', stateReport.issues);
if (stateReport.migrated) console.info(`[AGCM portal] Moved ${stateReport.removedKeys.length} saved keys into "agcm_portal_state" (raw copy kept in "agcm_legacy_backup_v1").`);
if (stateReport.staleKeys.length) console.warn('[AGCM portal] Old-version keys found after migration were backed up to "agcm_legacy_backup_v1":', stateReport.staleKeys);
if (!stateReport.persisted) console.warn('[AGCM portal] Browser storage is full or blocked: changes are kept in memory for this visit only.');

/* Never claim "Auto-saved" while saving fails: the alert (#save-alert) stays up on every tool, and the
   Planner's label changes, until a save works again. */
function showSaveStatus(saved) {
  const box = byId('save-alert');
  if (box) box.hidden = saved;
  const label = byId('planner-save-label');
  if (!label) return;
  label.textContent = saved ? 'Auto-saved per event' : 'Not saved';
  label.classList.toggle('text-mut', saved);
  label.classList.toggle('tone-danger', !saved);
}
portalState.onSaveStatus(showSaveStatus);

/* This tab and another one changed the same field: the last save (this one) was kept. Say so in a notice that
   does not interrupt (#merge-notice, role="status") and stays until it is dismissed or replaced. */
const FIELD_LABELS = {
  name: 'Plan name', venue: 'Venue', time: 'Date & call time', notes: 'Technical notes', crew: 'Crew roster', cues: 'Cue sheet'
};
const SECTION_LABELS = {
  eventsList: 'Service plan', planChecks: 'Soundcheck checklist', recCheckedItems: 'Recording checklist', rigs: 'Rig setup',
  rigState: 'Patch & channel settings', customStrategies: 'Strategy vault', gearInventory: 'Gear registry', masteringState: 'Mastering simulator',
  calcState: 'Calculators', recCalcState: 'Recording calculator', handoverNotes: 'Handover notes'
};
function showMergeNotice(conflicts) {
  const box = byId('merge-notice');
  if (!box) return;
  const what = [...new Set(conflicts.map(({ path, plan }) => {
    const label = (path[0] === 'eventsList' && FIELD_LABELS[path[2]]) || SECTION_LABELS[path[0]] || 'A setting';
    return plan ? `${label} (${plan})` : label;
  }))];
  const list = what.slice(0, 3).join(', ') + (what.length > 3 ? ` and ${what.length - 3} more` : '');
  box.innerHTML = html`
    <div class="merge-notice__card">
      <p class="save-alert__text"><strong class="tone-warn">Also changed in another tab:</strong> <span class="text-main">${list}. The edit from this tab was saved last, so it was kept.</span></p>
      <button type="button" data-action="dismiss-merge-notice" class="modal-btn btn-subtle">Dismiss</button>
    </div>`;
}
function dismissMergeNotice() {
  byId('merge-notice').innerHTML = '';
  focusActiveView(); // the Dismiss button is gone
}
portalState.onConflict(showMergeNotice);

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

// =========================================================================
// SHARED CONTEXT + TOOL MODULES (registry order = data/modules.js order)
// =========================================================================
let currentView = 'planner';
const ctx = {
  portalState,
  toast: msg => toast(msg),
  get rig() { return rig; },
  get content() { return content; },
  get CFG() { return CFG; },
  get rigSignature() { return rigSignature; },
  get currentView() { return currentView; },
  getActiveEvent: () => tools.planner.getActiveEvent(),
  switchView: v => switchView(v),
  applyRigChange: () => applyRigChange(),
  planSwitched: () => each('onPlanSwitch'),
  loadChannelEditor: id => { tools.channels.selectChannel(id); switchView('channels'); }
};
const FACTORIES = {
  planner: createPlanner, patch: createRigPatch, channels: createChannels, checklist: createSoundcheck,
  recording: createRecordingMastering, reference: createReference, gear: createGear
};
const tools = {};
PORTAL_MODULE_IDS.forEach(id => { tools[id] = FACTORIES[id](ctx); });
const MODULES = PORTAL_MODULE_IDS.map(id => tools[id]);
const each = (hook, ...args) => MODULES.forEach(m => { if (typeof m[hook] === 'function') m[hook](...args); });

/* Action tables: one handler per action name across every module (a duplicate is a programming error). */
function mergeActions(key) {
  const out = {};
  MODULES.forEach(m => Object.entries(m[key] || {}).forEach(([name, fn]) => {
    if (out[name]) console.error(`[AGCM portal] action "${name}" is defined twice (${key})`);
    out[name] = fn;
  }));
  return out;
}

// (Re)read every data section and preference. Defaults are used only when nothing valid is saved;
// they are not written back, so devices that never edited them keep receiving updated defaults.
const readSavedState = () => each('readState');
const readSavedPrefs = () => each('readPrefs'); // never the current module: a restore or another tab never yanks the visible module
readSavedState();

// Re-render everything that shows saved data (after a restore, or when another tab saved).
// The setters these call skip unchanged writes, so tabs never ping-pong 'storage' events.
const rerenderSavedState = () => each('render');

/* Everything drawn from the active rig itself (not from saved data). Run on load and after a rig change. */
function renderRigViews() {
  hydratePortalConfigDOM();
  each('renderRig');
}

/* Another tab saved: reload the document and re-render. While a text field here has focus, wait
   until it loses focus, so typing is never interrupted mid-word. */
let pendingExternalRender = false;
function applyExternalChange() {
  const a = document.activeElement;
  if (a && a.matches && a.matches('input[type="text"], input[type="number"], input:not([type]), textarea, select')) {
    if (!pendingExternalRender) {
      pendingExternalRender = true;
      a.addEventListener('blur', () => { pendingExternalRender = false; applyExternalChange(); }, { once: true });
    }
    return;
  }
  const rigChanged = loadActiveRig();
  const open = ctx.getActiveEvent();
  readSavedState();
  readSavedPrefs();
  keepFocus(byId('portal-workspace-col'), () => {
    if (rigChanged) renderRigViews();
    rerenderSavedState();
  });
  // The open plan belongs to this tab, so it only changes here when it no longer exists.
  const now = ctx.getActiveEvent();
  if (open && now && now.id !== open.id) toast(`“${open.name}” was deleted in another tab. Now showing ${now.name}.`);
}
portalState.onExternalChange(applyExternalChange);

/* The Rig & Patch module switched, duplicated, renamed, deleted, imported or edited a rig in THIS tab
   (no 'storage' event fires here): re-derive the active rig and redraw what depends on it. */
function applyRigChange() {
  const rigChanged = loadActiveRig();
  readSavedState();
  if (rigChanged) renderRigViews();
  else tools.patch.renderEditor();
  rerenderSavedState();
}

// =========================================================================
// NAVIGATION: rail, mobile bar/grid, section jump bars, hash routing
// =========================================================================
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
  // In-page section navigation of the merged modules. A container with role="tablist" (Reference) gets
  // WAI-ARIA sub-tabs that show one section at a time; any other (Recording & Mastering) a jump bar.
  document.querySelectorAll('[data-render="section-jump"]').forEach(bar => {
    const mod = portalModule(bar.getAttribute('data-module'));
    if (!mod || !mod.sections.length) { bar.innerHTML = ''; return; }
    if (bar.getAttribute('role') === 'tablist') {
      bar.innerHTML = String(html`${mod.sections.map((s, i) => html`<button type="button" role="tab" id="subtab-${s.id}" aria-controls="${s.id}" aria-selected="${i === 0 ? 'true' : 'false'}" tabindex="${i === 0 ? '0' : '-1'}" data-action="jump-section" data-arg="${s.id}" class="subtab">${s.label}</button>`)}`);
      mod.sections.forEach(s => {
        const panel = byId(s.id);
        if (!panel) return;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', 'subtab-' + s.id);
        panel.classList.add('subtab-panel');
      });
      showSubtab(mod.sections[0].id);
      bar.addEventListener('keydown', onSubtabKey);
      return;
    }
    bar.innerHTML = String(html`<span class="filter-label text-mut">Jump to:</span>${mod.sections.map(s => html`<button type="button" data-action="jump-section" data-arg="${s.id}" class="seg-btn btn-subtle">${s.label}</button>`)}`);
  });
}

/* Reference sub-tabs: one section visible at a time (print shows them all: css/portal.css). Returns
   false when the section is not part of a sub-tab group. */
function showSubtab(sectionId) {
  const tab = byId('subtab-' + sectionId);
  if (!tab) return false;
  const list = tab.closest('[role="tablist"]');
  list.querySelectorAll('[role="tab"]').forEach(t => {
    const on = t === tab;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
    const panel = byId(t.getAttribute('aria-controls'));
    if (panel) panel.classList.toggle('subtab-off', !on);
  });
  return true;
}
function onSubtabKey(e) {
  const tab = e.target.closest('[role="tab"]');
  if (!tab || e.altKey || e.ctrlKey || e.metaKey) return;
  const tabs = [...e.currentTarget.querySelectorAll('[role="tab"]')];
  const i = tabs.indexOf(tab), n = tabs.length;
  let j = null;
  if (e.key === 'ArrowRight') j = (i + 1) % n;
  else if (e.key === 'ArrowLeft') j = (i - 1 + n) % n;
  else if (e.key === 'Home') j = 0;
  else if (e.key === 'End') j = n - 1;
  if (j === null) return;
  e.preventDefault();
  const id = tabs[j].getAttribute('aria-controls');
  showSubtab(id);
  setHash(id);
  tabs[j].focus();
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const setHash = id => { try { if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id); } catch (e) { /* file:// or sandboxed */ } };

function switchView(viewName, direction = 0) {
  document.documentElement.removeAttribute('data-print');
  if (!PORTAL_MODULE_IDS.includes(viewName)) viewName = (resolvePortalRoute(viewName) || { view: 'planner' }).view;
  const prevIdx = PORTAL_MODULE_IDS.indexOf(currentView);
  const nextIdx = PORTAL_MODULE_IDS.indexOf(viewName);
  const dir = direction !== 0 ? direction : (prevIdx !== -1 && prevIdx !== nextIdx ? (nextIdx > prevIdx ? 1 : -1) : 0);
  currentView = viewName;
  portalState.setPref('view', viewName);
  setHash(viewName);

  PORTAL_MODULE_IDS.forEach(v => {
    const sec = byId('view-' + v);
    const btn = byId('tab-btn-' + v);
    if (sec) {
      if (v === viewName) {
        sec.classList.add('active-view');
        sec.classList.remove('view-animate', 'view-slide-next', 'view-slide-prev');
        if (!reducedMotion()) {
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
  const mobLbl = byId('portal-mobile-active-label');
  const mod = portalModule(viewName);
  if (mobLbl && mod) mobLbl.innerHTML = html`${icon(mod.icon)}<span class="ellipsis">${mod.label}</span>`;
  const mobKicker = byId('portal-mobile-kicker');
  if (mobKicker && nextIdx !== -1) mobKicker.textContent = `Module ${nextIdx + 1} / ${PORTAL_MODULE_IDS.length}`;

  if (typeof tools[viewName].onShow === 'function') tools[viewName].onShow();
}

/* Keyboard focus for when the focused control has gone and nothing replaced it: Tab goes on from the open module. */
function focusActiveView() {
  const view = byId('view-' + currentView);
  if (!view) return;
  if (!view.hasAttribute('tabindex')) view.setAttribute('tabindex', '-1');
  view.focus({ preventScroll: true });
}

/* Scroll to an in-page section of the open module and keep it in the URL (#ref-masking …). */
function jumpToSection(sectionId, { smooth = true } = {}) {
  const el = byId(sectionId);
  if (!el) return;
  setHash(sectionId);
  // A sub-tab section: show it, then scroll to the tab strip so the tabs stay in view above it.
  if (showSubtab(sectionId)) {
    const strip = byId('subtab-' + sectionId).closest('[role="tablist"]');
    strip.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'instant', block: 'start' });
    return;
  }
  // 'instant', not 'auto': css/styles.css sets scroll-behavior: smooth on <html>, which 'auto' would follow.
  el.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'instant', block: 'start' });
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

/* Open whatever a hash names: a module, one of its sections, or a legacy module id. */
function routeTo(hash, opts = {}) {
  const r = resolvePortalRoute(hash);
  if (!r) return false;
  if (r.view !== currentView || !byId('view-' + r.view)?.classList.contains('active-view')) switchView(r.view);
  if (r.section) setTimeout(() => jumpToSection(r.section, opts), 0); // after the view is laid out
  else if (opts.top) window.scrollTo({ top: 0 });
  return true;
}

function stepPortalView(delta) {
  const idx = PORTAL_MODULE_IDS.indexOf(currentView);
  const nextIdx = ((idx === -1 ? 0 : idx) + delta + PORTAL_MODULE_IDS.length) % PORTAL_MODULE_IDS.length;
  closeMobilePortalGrid();
  switchView(PORTAL_MODULE_IDS[nextIdx], delta);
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
    const i = tabs.indexOf(tab), n = tabs.length;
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

function toggleMobilePortalGrid() {
  const g = byId('portal-mobile-grid'), b = byId('btn-portal-mob-toggle');
  if (!g) return;
  g.hidden = !g.hidden;
  if (b) b.setAttribute('aria-expanded', String(!g.hidden));
}
function closeMobilePortalGrid() {
  const g = byId('portal-mobile-grid'), b = byId('btn-portal-mob-toggle');
  if (g) g.hidden = true;
  if (b) b.setAttribute('aria-expanded', 'false');
}

/* Touch swipe to step between portal modules. Bound ONLY to the mobile module bar, so scrolling or
   touching the patch grid, cue list or any other workspace content mid-service can never switch tabs. */
function initPortalTouchSwipe() {
  const bar = document.querySelector('.portal-mobile-bar');
  if (!bar) return;
  let startX = 0, startY = 0, startT = 0, ignoreSwipe = false;
  bar.addEventListener('touchstart', e => {
    if (!e.touches || e.touches.length !== 1) return;
    // The open module grid is for tapping a module, not swiping.
    ignoreSwipe = !!(e.target && e.target.closest('input, textarea, select, #portal-mobile-grid'));
    if (ignoreSwipe) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    startT = Date.now();
  }, { passive: true });
  bar.addEventListener('touchend', e => {
    if (ignoreSwipe || !startT || !e.changedTouches || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    const dt = Date.now() - startT;
    startT = 0;
    if (dt <= 600 && Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.8) stepPortalView(dx < 0 ? 1 : -1);
  }, { passive: true });
}

// =========================================================================
// BACKUP EXPORT / RESTORE
// =========================================================================
const collectSections = () => Object.assign({}, ...MODULES.map(m => (typeof m.exportState === 'function' ? m.exportState() : {})));

async function exportStateJSON() {
  const payload = portalState.exportDocument(collectSections());
  const ok = await copyText(JSON.stringify(payload, null, 2));
  toast(ok ? 'Copied the full portal backup (JSON) to the clipboard.' : 'Copy blocked by this browser. Open the portal over https:// and allow clipboard access, then try again.');
}
function showImportErrors(errors, warnings) {
  const box = byId('import-errors');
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
  showImportErrors([], []);
  openDialog(byId('modal-import'), byId('import-json-textarea'));
}
const closeImportModal = () => closeDialog(byId('modal-import'));
// All-or-nothing restore: validate the whole backup first; apply only if there are zero errors.
function confirmImportJSON() {
  const result = validateBackup(byId('import-json-textarea').value, collectSections().eventsList,
    { currentRigs: portalState.rigs(), currentActiveId: portalState.openPlanId() });
  if (!result.ok) {
    showImportErrors(result.errors, result.warnings);
    toast(`Backup rejected — ${result.errors.length} problem${result.errors.length === 1 ? '' : 's'} found. Nothing was changed.`);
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

  byId('import-json-textarea').value = '';
  closeImportModal();
  const notes = result.warnings.length ? ` (${result.warnings.length} note${result.warnings.length === 1 ? '' : 's'} — see console)` : '';
  if (result.warnings.length) console.warn('[AGCM portal] Backup import notes:', result.warnings);
  const where = stored ? '' : ' Browser storage is full or blocked, so it is kept for this visit only.';
  toast((result.legacy
    ? `Restored legacy backup${notes}. Export a fresh backup to upgrade it to schema v${BACKUP_SCHEMA_VERSION}.`
    : `Validated & restored Department Vault state${notes}`) + where);
}

// =========================================================================
// PRINT / SAVE PDF (patch sheet & service cue sheet)
// Sets <html data-print="patch|cues"> so css/portal.css prints only that sheet, whichever module is
// open, and fills the print-only header from the owning module (rig-patch / planner). Everything is
// cleared on afterprint. 'auto' (top banner) picks the sheet for the current module, else prints the module.
// =========================================================================
function printSheet(kind) {
  if (kind === 'auto') kind = currentView === 'patch' ? 'patch' : (currentView === 'planner' ? 'cues' : '');
  if (kind !== 'patch' && kind !== 'cues') kind = '';
  const root = document.documentElement;
  const header = byId('print-sheet-header');
  const ev = ctx.getActiveEvent();
  let headerHtml = '';
  if (kind && ev) {
    const printed = new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    const meta = html`<p class="psh-meta"><strong>Service:</strong> ${ev.name} &nbsp;|&nbsp; <strong>Venue:</strong> ${ev.venue} &nbsp;|&nbsp; <strong>Schedule:</strong> ${ev.time}</p>`;
    for (const m of MODULES) {
      const part = typeof m.printHeader === 'function' ? m.printHeader(kind, ev, meta, printed) : null;
      if (part !== null) { headerHtml = part; break; }
    }
  }
  if (kind === 'cues') tools.planner.render();
  if (header) header.innerHTML = headerHtml;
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
    return !(parsed.exp && Date.now() > parsed.exp);
  } catch (e) {
    return false;
  }
}

function syncPortalGateUI() {
  const gateEl = byId('portal-auth-gate');
  const hintEl = byId('portal-gate-hint');
  const gateCfg = CFG.accessGate || {};
  if (hintEl && gateCfg.hint) hintEl.textContent = gateCfg.hint;
  if (!gateEl) return;
  const unlocked = isPortalUnlocked();
  document.body.classList.toggle('portal-locked', !unlocked);
  if (unlocked) { closeDialog(gateEl); return; }
  // A modal <dialog>: focus is trapped inside and the workspace behind it is inert. Other open dialogs
  // close first so the privacy screen is the only thing on top.
  document.querySelectorAll('dialog.portal-modal[open]').forEach(d => d.close());
  openDialog(gateEl, byId('portal-gate-input'));
}
/* Esc must not lift the privacy screen: only the screen code does. */
function initPortalGate() {
  const gateEl = byId('portal-auth-gate');
  if (!gateEl) return;
  gateEl.addEventListener('cancel', e => e.preventDefault());
  // Some browsers close a modal dialog on a second Esc despite preventDefault: reopen it while still locked.
  gateEl.addEventListener('close', () => { if (!isPortalUnlocked()) syncPortalGateUI(); });
}

/* Toolbar "More" menu (<details>): closes after a choice, on Esc and on a click outside it. */
function initMoreMenu() {
  const menu = byId('portal-more');
  if (!menu) return;
  menu.addEventListener('click', e => { if (e.target.closest('.more-menu__item')) menu.open = false; });
  menu.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.open) { e.preventDefault(); menu.open = false; menu.querySelector('summary').focus(); }
  });
  document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
}

async function submitPortalGate(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  const inp = byId('portal-gate-input');
  const err = byId('portal-gate-error');
  const gateCfg = CFG.accessGate || {};
  const digest = await sha256Hex(inp ? inp.value : '');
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
    toast('Privacy screen lifted on this device');
  } else {
    if (err) err.textContent = 'That code did not match. Ask the Technical Head or Console Head for the current screen code.';
    if (inp) inp.select();
  }
}

function lockPortalGate() {
  gateMemory = '';
  store.remove(GATE_STORAGE_KEY);
  syncPortalGateUI();
  toast('Privacy screen on for this device');
}

// =========================================================================
// RIG LABELS IN STATIC MARKUP ([data-cfg-tpl])
// =========================================================================
function hydratePortalConfigDOM() {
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
  // Hydrate text/html elements tagged with data-cfg-tpl: {name} → values[name], {ch:…} / {port:…} rig tokens
  // → the active rig (fillTemplate in js/portal/helpers.js). Runs again whenever the active rig changes.
  // Tagged elements hold text only (no controls), and every event is delegated, so no listener is lost.
  // TRUSTED PATH: data-cfg-tpl markup and rig labels are authored in this repo or a validated rig
  // preset; only data-cfg-html elements are parsed as HTML, and their values are escaped first.
  document.querySelectorAll('[data-cfg-tpl]').forEach(el => {
    const asHtml = el.hasAttribute('data-cfg-html');
    const rendered = fillTemplate(el.getAttribute('data-cfg-tpl'), values, rig, asHtml);
    if (asHtml) el.innerHTML = rendered;
    else el.textContent = rendered;
  });
}

// =========================================================================
// DELEGATED EVENTS (no inline handlers anywhere: CSP script-src 'self')
// =========================================================================
function bindPortalDelegatedEvents() {
  const click = {
    ...mergeActions('actions'),
    'switch-view': arg => switchView(arg),
    'switch-view-mob': arg => { switchView(arg); closeMobilePortalGrid(); byId('btn-portal-mob-toggle')?.focus({ preventScroll: true }); },
    'step-view': arg => stepPortalView(parseInt(arg, 10)),
    'toggle-mobile-grid': toggleMobilePortalGrid,
    'jump-section': arg => jumpToSection(arg),
    'print-sheet': printSheet,
    'lock-portal': lockPortalGate,
    'export-json': exportStateJSON,
    'open-import-modal': openImportModal,
    'close-import-modal': closeImportModal,
    'confirm-import-json': confirmImportJSON,
    'accept-confirm': acceptConfirm,
    'cancel-confirm': cancelConfirm,
    'dismiss-merge-notice': dismissMergeNotice
  };
  const input = mergeActions('inputActions');
  const change = mergeActions('changeActions');
  const delegate = (type, attr, table) => document.addEventListener(type, e => {
    const el = e.target.closest(`[${attr}]`);
    if (!el) return;
    const fn = table[el.getAttribute(attr)];
    if (fn) fn(el.getAttribute('data-arg'), el, e);
  });
  delegate('click', 'data-action', click);
  delegate('input', 'data-input-action', input);
  delegate('change', 'data-change-action', change);
  document.addEventListener('submit', e => {
    const el = e.target.closest('[data-submit-action]');
    if (el && el.getAttribute('data-submit-action') === 'submit-portal-gate') submitPortalGate(e);
  });
}

// =========================================================================
// START
// =========================================================================
function start() {
  renderModuleNav();
  initRailKeyboard();
  bindPortalDelegatedEvents();
  document.querySelectorAll('dialog').forEach(trackDialog);
  showSaveStatus(portalState.persisted);
  initPortalGate();
  initMoreMenu();
  each('init');
  renderRigViews(); // config text, rig editor, channel groups/buttons, EQ rack, colour codes, snake grid, reference
  syncPortalGateUI();
  rerenderSavedState();

  // First view: the URL hash (current, section or legacy id), else the saved module, else the Planner.
  const initial = resolvePortalRoute(location.hash) || resolvePortalRoute(portalState.getPref('view', 'planner')) || { view: 'planner', section: null };
  currentView = initial.view;
  switchView(initial.view);
  if (initial.section) setTimeout(() => jumpToSection(initial.section, { smooth: false }), 0);

  initPortalTouchSwipe();
  window.addEventListener('hashchange', () => routeTo(location.hash, { top: true }));
  window.addEventListener('agcm-theme-change', () => each('onThemeChange'));
}

if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', start, { once: true });
else start();
