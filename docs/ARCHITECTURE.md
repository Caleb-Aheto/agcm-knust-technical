# System Architecture — AGCM - KNUST Technical Department Portal

## 1. High-Level Overview

The **AGCM - KNUST Technical Department Portal** is designed as an offline-first single-page web application (`index.html`) paired with a relational database blueprint (`docs/database-schema-blueprint.sql`) for future multi-engineer synchronization.

```text
+-------------------------------------------------------+
|              Client SPA (index.html)                  |
|  HTML5  |  Semantic CSS   |  ES6 JavaScript Canvas     |
+---------------------------+---------------------------+
                            |
              Offline-First Persistence
                            v
+-------------------------------------------------------+
|                 Browser LocalStorage                  |
|   Channel Vault | Auto-Patch Maps | Service Plans     |
+---------------------------+---------------------------+
                            |
              Optional Sync (Blueprint)
                            v
+-------------------------------------------------------+
|        Java Spring Boot REST API + PostgreSQL         |
|      (docs/database-schema-blueprint.sql)             |
+-------------------------------------------------------+
```

---

## 2. Core Modules

### 2.1 Full 32-Channel PreSonus StudioLive 32SX Vault
- Stores per-channel input labels, phantom power (+48V), high-pass filter (HPF) settings, and gain staging references.
- Supports quick recall across Sunday 1st/2nd Services, Thursday Indece Dining Hall services, Feast of Talents, and Anointed Theatre Ministry.

### 2.2 Smart Stagebox Auto-Patch Allocator
- Automatically maps stage inputs to healthy AudioLink stagebox ports and StudioLive 32SX faders.
- **Fault-Bypass Rules** (single source of truth: `faults.deadInputs`, `faults.brokenFaders` and `faults.faultyBuses` in the built-in rig preset `data/rigs/agcm-default.js`; everything else, including the snake grid, patch presets, patch sheets, the WhatsApp list and checklist text, is derived from those values):
  - **Dead AudioLink Ports:** `18, 19, 20, 21, 30, 31, 32` (ports 18–21 and 30–32)
  - **Broken Console Fader:** `Fader 18`
  - **Faulty Console Output:** `MIX 2`
  - With the current list, Port 29 (Playback) is soft-patched to Ch 32, Port 28 is a spare, and console Ch 18–21 and 29–31 stay open.
  - `docs/database-schema-blueprint.sql` seeds the same list; update both together when the rig changes.

### 2.3 KNUST Great Hall DX2496 Acoustic Calculators
- Uses the KNUST Great Hall dimensions (**48.1m x 28.0m**) to calculate speaker delay times, delay-tower alignment, and DX2496 crossover/EQ parameters.
- Interactive ES6 JavaScript Canvas visualizes stage coverage and delay zones across 7 campus venues.

---

## 3. Data Persistence & Backend Blueprint

- **Field Mode (Current):** All configurations persist locally in one versioned `LocalStorage` document (`agcm_portal_state`, see section 6) so sound engineers can operate reliably inside campus halls with limited or no internet connectivity.
- **Database Blueprint:** `docs/database-schema-blueprint.sql` (moved from `backend/schema.sql` in v1.11.0; not deployed, not read by the site) defines the normalized PostgreSQL tables (`venues`, `service_schedules`, `hardware_faults`, `channel_patches`) intended for a Java Spring Boot service layer.

---

## 4. Offline Shell, Themes & Print (Phase 2 Batch A)

### Service worker (`/sw.js`, scope `/`)
- **Precache on install** (`PRECACHE` list, fetched with `cache: 'reload'`): every active page including `/` and `/index.html`, both stylesheets, every ES module each active page imports (checked by `scripts/check-release.mjs`), `js/theme-init.js`, the manifest, the Inter font, the favicon and icons. If any entry fails, the new worker does not install and the previous one keeps working.
- **Network first** for pages, CSS, JS and data (navigation timeout 3.5 s, others 3 s). Successful responses refresh the cache; a timeout, network error or 5xx falls back to the saved copy. `/` and `/index.html` satisfy each other offline. Unknown pages offline get a small "You're offline" page linking to the portal.
- **Slow-network ("lie-fi") guard:** after a timeout or network error, the worker answers from the saved copy at once for 30 s (`DEGRADED_WINDOW_MS`) instead of making every file wait for its own timeout behind stalled connections. The network request still runs in the background and refreshes the cache. A fast success ends the window.
- **Cache first** for `/assets/*` (served `immutable` by `vercel.json`).
- **Never handled:** non-GET requests, other origins (Spotify, Telegram), `/sw.js` itself, and any same-origin path that is not a page, `/assets/` or a `.css`/`.js`/`.webmanifest` file (for example robots.txt, sitemap.xml or future API routes).
- **Updates:** `sw.js` is served `Cache-Control: no-cache` and registered with `updateViaCache: 'none'`, so browsers re-check it on each navigation (and `js/site.js` re-checks when a long-open tab becomes visible). New workers `skipWaiting()` and `clients.claim()`; this is safe because network-first never pins a page to an older release. `activate` deletes every `agcm-*` cache except the current `VERSION`.
- **"Offline — showing saved copy" toast:** `js/site.js` attaches its message listener first, then asks the worker (`agcm-page-status?`) whether this page came from cache; the worker only ever answers, so the reply cannot race the listener. `navigator.onLine` and the `offline`/`online` events cover the rest.
- **CSP:** cached responses keep the headers they were served with, so an older cached page keeps its own (older) CSP and stays consistent.

**Kill switch** — deploy this as `sw.js` to remove the worker and all caches from every device on its next visit:

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
})()));
```

### Themes
- `js/theme-init.js` (synchronous, in `<head>`) applies `localStorage.agcm_theme` (`light` | `dark` | `booth`) or, when nothing is saved, `prefers-color-scheme`. It also sets `<meta name="theme-color">`.
- **Booth** = `data-theme="dark"` + `data-tone="booth"`, so all `html[data-theme=dark]` rules still apply and Booth only overrides tokens.
- Accent tokens: `--blue` is the fill (always under white text), `--blue-ink` is accent text, links and focus rings. Contrast (WCAG AA ≥ 4.5:1): white on dark `--blue` `#4f46e5` 6.3:1; dark `--blue-ink` `#a5b4fc` ≥ 6.8:1 on every dark surface; Booth text `#d6d3d1` / `#a8a29e` / `#8f8984` ≥ 4.9:1 on `#1c1c1c`; Booth `--blue-ink` `#d97706` ≥ 5.4:1; white on Booth `--blue` `#92400e` 7.1:1. Emerald fills use `#047857` (5.5:1 with white); amber tape fills carry dark text.
- Booth component overrides use `html[data-theme][data-tone=booth]` so they outrank the equally specific `html[data-theme=dark]` rules that come later in the file.

### Print
- `css/styles.css` holds the site-wide `@media print` base (A4, light tokens, no nav/footer/toasts). `css/portal.css` holds the patch and cue sheets, keyed on `<html data-print="patch|cues">`, which `printSheet()` in `js/portal/main.js` sets before `window.print()` and clears on `afterprint`.
- `js/site.js` switches the live theme to Light on `beforeprint` and restores it on `afterprint`, because many dark-mode rules hard-code light text colours.
- While the privacy screen is on, the workspace is never printed.

## 5. Icons, Tabs & Gallery (Phase 2 Batch B)

### Icon sprite
- `assets/icons/ui-v1.svg` holds 34 `<symbol id="i-NAME" viewBox="0 0 24 24">` copied from Lucide (ISC). The symbols carry no paint attributes; `.ico` in `css/styles.css` sets `fill: none; stroke: currentColor; stroke-width: 2`, which inherits into the `<use>` shadow tree, so one sprite works in every theme and in print.
- Same-origin `<use href="/assets/icons/ui-v1.svg#…">` needs no CSP change. The sprite is precached by `sw.js`, so icons render offline.
- `/assets/*` is `immutable`: a changed sprite must ship under a new filename (`ui-v2.svg`), with `ICON_SPRITE` in `js/core.js`, the HTML pages and `PRECACHE` updated and `VERSION` bumped.
- `icon(name)` (in `js/core.js`) returns trusted markup through `rawHTML()` and only accepts `[a-z0-9-]` names. It is never used in the downloaded standalone patch sheet, which has to work without the site.

### Department mark (v1.18.0)
- The header and footer mark is inline SVG (`LOGO_MARK` in `js/layout.js`), coloured by `--logo-ink` and `--logo-gold` in `css/styles.css` for Light, Dark and Booth. It is `aria-hidden` and sits inside the Home link, so a screen reader hears only the department name. There is no preview dialog.
- `assets/favicon-v2.svg` is a separate, heavier cut for 16–32px browser tabs, on an indigo tile; `favicon-v2.png` is its fallback. The install icons (`icon-192-v2`, `icon-512-v2`, `icon-maskable-512-v2`) are the mark on a solid tile, because iOS fills transparency with black. The maskable one stays inside the 80% safe circle.
- `assets/og-image-v2.png` is the social card. The previous `og-image.png` is kept for one release because links already shared may still point at it.

### Home page motion (v1.18.0)
- **Reveal:** items marked `data-reveal` fade in once. The markup is visible; `attachReveal()` in `js/core.js` runs after `load` and hides only items below the window (or, on a deep link, below where the jump lands). The observer has threshold 0 and treats everything above the window as seen, so nothing can stay hidden. No JavaScript, a failed module or reduced motion: nothing is ever hidden. Add new reveals with `data-reveal`; never write `.rv` in markup.
- **Header:** `.topnav--progress` draws the 2px reading progress as a pseudo-element just below the header, driven by `animation-timeline: scroll()`. It sits in the header's own layer (z-index 100): below the skip link, the toast and every `<dialog>`, and clear of the focus rings inside the header. When the header hides, it stays at the top edge of the window. `.is-scrolled` firms up the header background after 8px.
- The browser tests run with reduced motion by default; `tests/e2e/home.spec.mjs` turns motion on for the reveal tests.

### Portal module tabs
- The desktop rail is a WAI-ARIA tablist (`aria-orientation="vertical"`), with automatic activation: ↑/↓ and ←/→ move and switch, Home/End jump to the ends, and roving `tabindex` makes Tab enter on the selected module. The 7 `<section>`s are `role="tabpanel"` labelled by their tab (since v1.15.0; there were 10 before).
- The merged tools (Recording & Mastering, Reference) have a "Jump to" bar rendered from the module's `sections` in `data/modules.js`; a jump scrolls to the section and writes its id to the hash (`#ref-masking`), so the link can be shared.
- The mobile module grid is a menu of buttons, not tabs; the active one carries `aria-current="true"`.
### Removed pages (v1.11.0)
- `gallery.html` and `executives.html` were deleted. `vercel.json` `redirects` runs before static files, so `/gallery.html` answers 307 → `/` and `/executives.html` answers 307 → `/#leadership`. With the service worker in place, a navigation `fetch` returns an opaque redirect that the browser follows; it is never cached. Offline, either path gets the worker's "You're offline" page.

### Downloads
- `downloadBlob(blob, filename)` in `js/core.js` handles every file export and revokes the `blob:` URL 10 s later (revoking straight after `click()` can cancel the download in Safari and Firefox).

---

## 6. ES Modules, Shared Layout & PortalState (Phase 3 Batch A)

### Module layout (zero build)
```text
js/theme-init.js        classic, synchronous, in <head>: theme before first paint (only classic script)
js/version.js           APP_VERSION (sw.js VERSION must be 'agcm-v' + APP_VERSION)
js/core.js              $, store, html/rawHTML/escapeHTML, icon, downloadBlob, toast, attachReveal
js/layout.js            header + footer template, LOGO_MARK, NAV_LINKS, active link
js/site.js              renderLayout() first, then theme switch, nav auto-hide, hero meter, SW registration
js/pages/home.js        home page entry (imports site.js): venues, pillar tabs, setup request, leadership, scroll reveal
js/portal/main.js       portal entry + shared state / render coordinator (imports site.js first)
js/portal/helpers.js    helpers shared by main.js and the tool modules (pad2, fault text, page templates, confirmAction…)
js/portal/modules/*.js  one controller per tool: planner, rig-patch, channels, soundcheck,
                        recording-mastering, reference, gear
js/portal/rig-editor.js active-rig bar + Rig Editor UI (created by modules/rig-patch.js)
js/portal/schema.js     validators shared by saved state and JSON backups (schemaVersion 2)
js/portal/migrate.js    pre-v1.9 keys → document, v1 → v2 upgrade, validateBackup()
js/portal/state.js      PortalState (+ rig helpers and the v1-shaped compatibility view)
data/modules.js         portal tool registry (rail, mobile bar, section jump bars, legacy hash routes)
data/site.js            site identity, contact email + privacy screen (imported by js/layout.js)
data/rigs/agcm-default.js  built-in rig preset (agcm-rig v1): channels, ports, buses, outputs, DCAs, faults, EQ/patch presets, PA, recording, venues, crew
js/rig/schema.js        validateRig(): the agcm-rig v1 schema
js/rig/derive.js        deriveRig(): live patch, stagebox map, fault summary, bus/output routing (deep-frozen)
js/rig/tokens.js        {ch:…} {port:…} {bus:…} {out:…} {dca:…} {fault:…} {rig:…} placeholders and resolveContent()
js/rig/presets.js       built-in rig registry, saved-preset helpers, "agcm-rig" preset file export/import
data/hardware.js        compatibility layer: DEFAULT_RIG plus the legacy RIG/FAULTS/SNAKE_MAP/… shape
data/content/*.js       defaults, eq-guides, checklists, strategies, sops, roles, leadership
```
- Each page has one `<script type="module" src="…">` and a `<link rel="modulepreload">` for every module in its static import graph, so the graph downloads in parallel (no import waterfall). Modules are deferred and run before `DOMContentLoaded`, in strict mode, with no globals. Only static, relative imports are used: no bare specifiers, query strings or `import()`.
- **CSP:** module scripts are ordinary same-origin scripts under `script-src 'self'`; no policy change was needed. Module requests are CORS-mode same-origin requests, which the service worker handles like any other `.js`.
- **Data before render:** `data/hardware.js` runs `deriveRig()` on `data/rigs/agcm-default.js` once when it is first imported and re-exports the result (`DEFAULT_RIG`) plus the legacy shape the home page reads. The portal (`js/portal/main.js`) no longer uses that legacy shape: it reads the ACTIVE rig from `PortalState.activeRig()` and calls each content module's `buildContent(rig)` itself, and re-renders the rig-dependent parts (channel buttons and groups, EQ band rack, stagebox grid, patch presets, colour-tape cards, `data-cfg-tpl` text) when the active rig changes. Content files (`checklists`, `strategies`, `sops`, `defaults`, `eq-guides`) are templates: every channel, port, bus, output, DCA, fault and rig name is a `{token}`, and each module's `buildContent(rig)` resolves them, so text, presets and patch sheets always match the rig. Their named exports are `buildContent(DEFAULT_RIG)`; `TEMPLATES` keeps the raw text.

### Portal: 7 tools, one coordinator (v1.15.0)
- **Tools:** Planner (`#planner`), Rig & Patch (`#patch`), Channels (`#channels`), Soundcheck (`#checklist`), Recording & Mastering (`#recording`: `#rec-capture`, `#rec-mastering`), Reference (`#reference`: `#ref-audio`, `#ref-masking`, `#ref-calculators`, `#ref-strategies`) and Gear (`#gear`). They replace the 10 modules of v1.14 (Mixing & Mastering + Recording & Editing merged; Audio Reference, Frequency Masking, Venue Calculators and the strategy vault merged; the measured RMS / peak chart moved into Channels).
- **Coordinator (`js/portal/main.js`):** loads `PortalState`, derives the active rig, builds content and `CFG`, creates one controller per tool from `js/portal/modules/` in registry order, and passes each a shared `ctx` (`portalState`, `toast`, live getters `rig` / `content` / `CFG` / `rigSignature` / `currentView`, plus `getActiveEvent()`, `switchView()`, `applyRigChange()` and `loadChannelEditor()`). It owns navigation and hash routing, the `[data-cfg-tpl]` text, backup export/restore, print sheets, the privacy screen, and one delegated listener per event type.
- **Tool contract:** a controller returns `{ id, init?, readState?, readPrefs?, renderRig?, render?, onShow?, onThemeChange?, exportState?, printHeader?, actions?, inputActions?, changeActions? }`. `readState` / `readPrefs` re-read the tool's own PortalState sections and preferences; `renderRig` redraws what comes from the rig; `render` redraws saved data; `exportState` returns the sections a JSON backup needs; `printHeader(kind, …)` returns the print-only header for a sheet it owns (patch → rig-patch, cues → planner) or `null`. Action tables are merged by name; a name defined twice is logged as an error.
- **Lifecycle:** load → every `readState`; start → `init`, `[data-cfg-tpl]` + every `renderRig`, privacy screen, every `render`, then the first view. Another tab saving, a restored backup or a Rig Editor save re-derives the rig and runs `readState` (and `readPrefs` where relevant), `renderRig` (only when the rig changed) and `render` on every tool.
- **Routing:** `resolvePortalRoute(id)` in `data/modules.js` maps a module id, an in-page section id or a legacy id (`LEGACY_PORTAL_ROUTES`: `mastering`, `mixing`, `editing`, `forensics`, `audio-reference`, `matrix`, `masking`, `calculators`, `strategies`, `sop`, `soundcheck`, `rig`, `eq`) to `{ view, section }`. The first view comes from the hash, then the saved `view` preference, then the Planner; an unknown hash keeps the current view, so no link opens a blank panel. `schema.js` maps a legacy saved `view` to its new module instead of dropping it.

- **Page text (`data-cfg-tpl`):** `fillTemplate()` in `js/portal/helpers.js` fills `{name}` from `CFG` and the fault summary, and rig tokens such as `{ch:lead-vocal}` or `{port:lead-vocal}` from the active rig ("—" when a custom rig has no such channel). It runs on load and after every rig change; values are escaped when the element is `data-cfg-html`. Tagged elements hold text only. `scripts/check-data.mjs` rejects channel and port numbers typed by hand in the page.
- **Removals (v1.16.1):** `confirmAction({ title, body, label, onConfirm })` in `js/portal/helpers.js` is the one confirmation for removing a cue, bus, output, DCA, crew role or template and for resetting either checklist. It fills the native `#modal-confirm` dialog; `onConfirm` runs only from the confirm button and looks its target up again by id, because another tab may have redrawn the page meanwhile. Deleting a plan keeps its own dialog; deleting a rig or a channel keeps its inline confirmation.

### Rig engine (`agcm-rig` v1)
- **Preset** (`data/rigs/*.js`): pure data validated by `validateRig()` in `js/rig/schema.js`. `channels[]` lists every console channel 1..N with a stable `id` (token reference, e.g. `lead-vocal`, `bv1`, `open-18`), its saved-state `key` (legacy ids such as `lv`, `ch11`: never change them) and the stagebox `port` patched to it (`homePort` when deliberately soft-patched elsewhere). `faults` names dead stagebox inputs, broken faders and faulty bus ids. Preset text may use tokens; `deriveRig()` resolves them.
- **Derivation** (`deriveRig()` in `js/rig/derive.js`): a channel on a dead port loses it (`port: null`, `blockedPort`); an open slot stays open, any other channel is flagged `rerouted` and a warning is returned (`data/hardware.js` logs it as `[AGCM config]`, which fails `check-data`). It also builds the per-port stagebox map (ACTIVE/SPARE/DEAD), healthy/spare/active port lists, open console channels, direct-run and soft-patch text, bus labels and routing, DCA channel numbers, patch presets as channel numbers, `channelGroups` (from the optional `channels[].group` label, in rig order; ungrouped channels go under "Other") and `console.eqBands` (optional, 1–8, default 4; every `eqPresets[].eq` has at most that many bands and saved EQ edits carry exactly that many values). The result is deep-frozen.
- **Tokens** (`js/rig/tokens.js`): `{ch:bv1..bv6}` → `22–27`, `{ch:kick-in|pad}` → `01`, `{port:playback}` → `29`, `{port:playback|home}` → `32`, `{bus:subs}` → `MIX 1` (`|name`, `|num`, `{bus:all}`), `{out:subs}` → `C` (`|name`, `{out:all}`), `{dca:bv}` → `BV DCA` (`|ch`), `{fault:deadPorts}`, `{rig:pa.dsp.short}` (`|bullets` for lists). An unresolvable token is left visible and reported as `[AGCM tokens]`, never dropped.
- **Crew roles:** `crewRoles[]` carry a stable `id` (`foh-engineer`, `mic-runner`, …); service-plan crew assignments are keyed by it (`roleId`).
- **Presets** (`js/rig/presets.js`): built-in presets (`BUILT_IN_RIGS`, today only `agcm-default`) live in code and are never copied into saved state. Saved presets always have `builtIn: false`; a built-in id or `builtIn: true` can never be saved over, imported over or deleted (`duplicateRigPreset()` makes an editable copy). Preset files are `{ "format": "agcm-rig", "formatVersion": 1, "exportedAt", "preset": {…} }`; import is strict (any schema error rejects the file, a newer `formatVersion` is refused) and never overwrites: a taken id becomes `my-rig-2`, a taken name `My Rig (2)`.
- **Tests:** `scripts/test-rig.mjs` checks the preset against the schema and against the real rig it was migrated from, `deriveRig()` on the default and edited rigs, every token type, the compatibility layer, and that every content module resolves with zero placeholders and contains no hard-coded channel/port/bus/output numbers.

### Shared header and footer
- Pages ship `<header class="topnav" data-layout="header">` and `<footer class="foot" data-layout="footer">` shells holding only a `<noscript>` fallback. `renderLayout()` fills them once and marks them `data-rendered`.
- **No layout shift:** `.topnav` reserves its `min-height` (56 px desktop, 107 px for the two-row mobile header, 149 px under 360 px). It is a minimum, not a fixed height, so the nav pills never clip. The portal's rail and mobile label reserve their height with `:empty` until they are rendered. The `<noscript>` content is shown only under `@media (scripting: none)`.
- The portal keeps its steady top bar through `<body data-steady-nav>`, which `js/site.js` reads; the layout code does not touch it.

### PortalState (`agcm_portal_state`)
- One JSON document: `{ stateVersion: 2, schemaVersion: 2, app, appVersion, savedAt, …sections }`. The sections are exactly the backup sections (`rigs`, `rigState`, `eventsList`, `activeEventId`, `planChecks`, `recCheckedItems`, `customStrategies`, `gearInventory`, `masteringState`, `calcState`, `recCalcState`, `handoverNotes`) plus `prefs` (view, channel, EQ ghost, filters, before/after key, Audition preset). An export is the same document with `exportedAt`.
- **Rigs:** `rigs = { activeRigId: "agcm-default", presets: {} }` (saved presets only). `rigState[rigId] = { selectedChannels: [channel id…], eqOverrides: { [channel id]: { hpf, gains, freqs, qs } } }`, so each rig keeps its own patch selection and EQ edits. Channel ids are checked against that rig's own channel list and the recording track count against the active rig's channel count, never a fixed 1–32.
- **Plans:** every plan has a `rigId`, every cue a stable `id` and every crew row a `roleId`. Missing ones are filled deterministically (cue `cue-N`, roleId from the rig's crew role with the same label, else the label slugged); malformed or duplicate ones reject a backup and are replaced on load.
- **Soundcheck ticks (v1.17.0):** `planChecks = { [plan id]: { [checklist item id]: boolean } }`, owned by Soundcheck. `checkedItems`, the one flat set of earlier versions, is import-only (`IMPORT_ONLY_KEYS`): `validateSections()` ends by moving it to the open plan (`activeEventId`, else the first plan; a backup without plans uses the plan open now), so startup, v0/v1 upgrades, pre-v1.9 keys and backups all take the same path. `planChecks` wins if both are present, and ticks of plans that no longer exist are pruned there and on every save. A plan keeps its ticks until they are reset. The recording checklist (`recCheckedItems`) is still one set for the device.
- **Compatibility view:** until the portal UI is rig-aware, `get/set/exportDocument` still accept `selectedServiceChannels` (channel numbers) and `channelEqOverrides` (legacy keys) and map them to `rigState` of the active rig. Nothing is stored under those names.
- **Validation:** `schema.js` has one validator per section; `rigs` is validated first so the rest can check against it. Loading uses lenient mode (invalid fields are dropped and reported; the original document is kept once in `agcm_sanitize_backup_v1`). Import uses strict mode (any error rejects the whole backup). A bad preference only ever produces a warning.
- **Saves (three-way merge, v1.17.0):** `update(patch)` re-reads the stored document, merges the patched sections into it (`merge3()` in `state.js`), skips the write when nothing changed, and verifies the write by reading it back. *Base* is what the caller last read or wrote (`seen`, recorded by `get()` and `update()`; a default passed to `get()` as the fallback counts as read), *mine* is the patch, *theirs* is the stored copy. No clocks, revision numbers or schema change.

  | Both tabs… | Result |
  | --- | --- |
  | change different plans, fields, cues, crew rows, ticks, gear items, strategies, channels | both kept |
  | change the same field | last save wins; `onConflict(cb)` → `#merge-notice` (`role="status"`) in the tab that saved last |
  | delete an item / edit it | the edited item stays, in its original position (a plan with the ticks the editing tab holds) |
  | send different cues live | the saving tab's cue stays `LIVE NOW`, the other becomes `Done` |
  | restore a backup / edit | the backup replaces its sections, never merged |

  Items are matched by `id` (crew by `roleId`). Rig presets and lists with a repeated id are kept or replaced whole. `prefs` and the active rig never raise a notice. `setPref()`, `setRigState()` and the rig actions build their patch from `latest()`, so that is their base.
- **Open plan (v1.17.0):** each tab has its own (`openPlanId()`, `sessionStorage` key `agcm_open_plan_v1`). The stored `activeEventId` is only the plan opened last on the device: a new tab starts there and a backup records the exporting tab's plan. When the open plan is gone, the first plan opens.
- **Failed saves (v1.16.1, merge base v1.17.0):** if storage is full or blocked, the portal keeps working from memory. The changed sections are listed in `unsaved`, each with the stored value it was based on, and `latest()` merges them onto the stored copy wherever it is read back (saves, rig actions, another tab's save). So neither an unsaved edit nor what another tab wrote in between is lost; the base moves forward each time the stored copy is taken in, and a restored backup stays marked as "replace". Every later save retries them, and an export always includes them. `onSaveStatus(cb)` reports each change between saved and not saved; `js/portal/main.js` then shows or hides `#save-alert` (`role="alert"`, on every tool) and changes the Planner's save label.
- **Other tabs:** a `storage` event on `agcm_portal_state` reloads the state and re-renders. While a text or number field has focus, the refresh waits until it loses focus, so typing is never overwritten; a save made meanwhile is still merged, because its base is what that field's tool last read.
- **Known limits with several tabs:**
  - *A tab still running v1.16* does not know `planChecks`: each time it saves, it writes the document without that section and every plan's ticks are lost (flat ticks made in that tab move to the open plan). Plans and other data are safe. Reload old tabs after the update.
  - *`localStorage` has no lock.* Read, merge and write are one synchronous step, but browsers may run two tabs in separate processes, so two saves in the same few milliseconds can still both read the old copy, and the later write wins. The Web Locks API is asynchronous and would need every save to be; for a crew clicking in two tabs this is accepted.
  - Two tabs that each add the last allowed plan (50) or cue (100) can go one over; the extra one is dropped on the next load.
- **Not in PortalState:** `agcm_theme` (read by `theme-init.js` before any module runs) and `agcm_portal_auth_v1` (privacy-screen unlock: never exported or restored), and `agcm_open_plan_v1` (`sessionStorage`: the plan open in this tab).

### Migration (`migrate.js`, runs on every portal load)
1. If `agcm_portal_state` is valid, use it. A **v1 document** is first upgraded to v2: its raw text is appended to `agcm_legacy_backup_v1` (reason `schema-v1-to-v2`) → `selectedServiceChannels` (numbers) and `channelEqOverrides` (legacy keys, e.g. `ch11` → `snare-top`, `ch28` → `snare-bottom`) become `rigState["agcm-default"]` by channel id, plans get `rigId: "agcm-default"`, cue ids and roleIds → the v2 document is written and read back. If the backup cannot be written the v1 document is left alone; if the v2 write fails it is put back. Old keys found next to a document (a tab still on v1.8) are appended to `agcm_legacy_backup_v1` and removed, never merged.
2. Otherwise, if old keys exist: append their **raw** values to `agcm_legacy_backup_v1` → build the document (v1 shape, then upgraded to v2) (old key names map to sections; `agcm_note_*` wins over `note-*`; the checklist filter `SDU` becomes `CRITICAL`) → write it and read it back → only then remove the old keys. Any failed step removes nothing (and removes a half-written document), so the move is retried on the next load.
3. An unreadable `agcm_portal_state` is copied into the backup before it is rebuilt.
- The backup keeps up to 20 entries, never drops the first, and skips an entry identical to the last. Running the migration twice is a no-op.
- Old JSON backups (no `schemaVersion`, or `schemaVersion: 1` from v1.8–v1.12) are upgraded to v2 and restore through Import JSON; they keep the saved rigs and merge into `rigState` rig by rig. `schemaVersion` above 2 is rejected. A document written by a newer portal is backed up (`newer-schema-vN`) before this portal cleans it.

### Service worker and modules
- Every module of every active page is precached; one missing file would break the whole graph offline. `scripts/check-release.mjs` fails if any is missing, if a page's `modulepreload` list differs from its graph, if `VERSION` does not equal `'agcm-v' + APP_VERSION`, or if a module sits at a path that `agcm-v1.8.0` or earlier cached as a classic script (`OLD_CLASSIC_PATHS`). Archived pages (`ARCHIVED_PAGES`, empty since v1.11.0) are exempt from the precache rule only.
- **Mixed caches:** all modules have new paths, so a v1.8.0 worker can never answer a module import with a stale classic file. On lie-fi an old worker may still serve its own saved v1.8.0 page with its own saved classic scripts, which is consistent; the next good load picks up v1.9.0, and any old keys that copy writes are handled by step 1 of the migration.

### Testing
- `node scripts/check-release.mjs` and `node scripts/test-state.mjs` (Node's built-in test runner; a fake localStorage with quota, failure and read-back faults): pre-v1.9 migration, v1 → v2 upgrade, two-tab merges and unsaved retries, `planChecks` migration, multi-rig isolation, backups and preset files. `node scripts/check-data.mjs` also validates `agcm-default` against `js/rig/schema.js` and fails on any unresolved content token.
- Browser checks need a local server that applies `vercel.json` headers (CSP, `no-cache` on `sw.js`) so the service worker and CSP behave as in production. Keep such a server outside the repository.
