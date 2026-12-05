# System Architecture — AGCM - KNUST Technical Department Portal

## 1. High-Level Overview

The **AGCM - KNUST Technical Department Portal** is designed as an offline-first single-page web application (`index.html`) paired with a relational backend blueprint (`backend/schema.sql`) for future multi-engineer synchronization.

```text
+-------------------------------------------------------+
|              Client SPA (index.html)                  |
|  HTML5  |  Tailwind CSS  |  ES6 JavaScript Canvas     |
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
|                (backend/schema.sql)                   |
+-------------------------------------------------------+
```

---

## 2. Core Modules

### 2.1 Full 32-Channel PreSonus StudioLive 32SX Vault
- Stores per-channel input labels, phantom power (+48V), high-pass filter (HPF) settings, and gain staging references.
- Supports quick recall across Sunday 1st/2nd Services, Thursday Indece Dining Hall services, Feast of Talents, and Anointed Theatre Ministry.

### 2.2 Smart Stagebox Auto-Patch Allocator
- Automatically maps stage inputs to healthy AudioLink stagebox ports and StudioLive 32SX faders.
- **Fault-Bypass Rules** (single source of truth: `deadSnakePorts`, `brokenFaderCh` and `brokenMix` in `data/config.js`; everything else, including the snake grid, patch presets, patch sheets, the WhatsApp list and checklist text, is derived from those values):
  - **Dead AudioLink Ports:** `18, 19, 20, 21, 30, 31, 32` (ports 18–21 and 30–32)
  - **Broken Console Fader:** `Fader 18`
  - **Faulty Console Output:** `MIX 2`
  - With the current list, Port 29 (Playback) is soft-patched to Ch 32, Port 28 is a spare, and console Ch 18–21 and 29–31 stay open.
  - `backend/schema.sql` seeds the same list; update both together when the rig changes.

### 2.3 KNUST Great Hall DX2496 Acoustic Calculators
- Uses the KNUST Great Hall dimensions (**48.1m x 28.0m**) to calculate speaker delay times, delay-tower alignment, and DX2496 crossover/EQ parameters.
- Interactive ES6 JavaScript Canvas visualizes stage coverage and delay zones across 7 campus venues.

---

## 3. Data Persistence & Backend Blueprint

- **Field Mode (Current):** All configurations persist locally in `LocalStorage` so sound engineers can operate reliably inside campus halls with limited or no internet connectivity.
- **Backend Blueprint:** `backend/schema.sql` defines the normalized PostgreSQL tables (`venues`, `service_schedules`, `hardware_faults`, `channel_patches`) intended for a Java Spring Boot service layer.

---

## 4. Offline Shell, Themes & Print (Phase 2 Batch A)

### Service worker (`/sw.js`, scope `/`)
- **Precache on install** (`PRECACHE` list, fetched with `cache: 'reload'`): all 5 pages including `/` and `/index.html`, both stylesheets, all `js/` and `data/` files, the manifest, the Inter font, logos and icons. If any entry fails, the new worker does not install and the previous one keeps working.
- **Network first** for pages, CSS, JS and data (navigation timeout 3.5 s, others 3 s). Successful responses refresh the cache; a timeout, network error or 5xx falls back to the saved copy. `/` and `/index.html` satisfy each other offline. Unknown pages offline get a small "You're offline" page linking to the portal.
- **Slow-network ("lie-fi") guard:** after a timeout or network error, the worker answers from the saved copy at once for 30 s (`DEGRADED_WINDOW_MS`) instead of making every file wait for its own timeout behind stalled connections. The network request still runs in the background and refreshes the cache. A fast success ends the window.
- **Cache first** for `/assets/*` (served `immutable` by `vercel.json`).
- **Never handled:** non-GET requests, other origins (Spotify, Telegram), `/sw.js` itself, and any same-origin path that is not a page, `/assets/` or a `.css`/`.js`/`.webmanifest` file (for example robots.txt, sitemap.xml or future API routes).
- **Updates:** `sw.js` is served `Cache-Control: no-cache` and registered with `updateViaCache: 'none'`, so browsers re-check it on each navigation (and `js/app.js` re-checks when a long-open tab becomes visible). New workers `skipWaiting()` and `clients.claim()`; this is safe because network-first never pins a page to an older release. `activate` deletes every `agcm-*` cache except the current `VERSION`.
- **"Offline — showing saved copy" toast:** `js/app.js` attaches its message listener first, then asks the worker (`agcm-page-status?`) whether this page came from cache; the worker only ever answers, so the reply cannot race the listener. `navigator.onLine` and the `offline`/`online` events cover the rest.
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
- `css/styles.css` holds the site-wide `@media print` base (A4, light tokens, no nav/footer/toasts). `css/portal.css` holds the patch and cue sheets, keyed on `<html data-print="patch|cues">`, which `printSheet()` in `js/portal.js` sets before `window.print()` and clears on `afterprint`.
- `js/app.js` switches the live theme to Light on `beforeprint` and restores it on `afterprint`, because many dark-mode rules hard-code light text colours.
- While the privacy screen is on, the workspace is never printed.

## 5. Icons, Tabs & Gallery (Phase 2 Batch B)

### Icon sprite
- `assets/icons/ui-v1.svg` holds 34 `<symbol id="i-NAME" viewBox="0 0 24 24">` copied from Lucide (ISC). The symbols carry no paint attributes; `.ico` in `css/styles.css` sets `fill: none; stroke: currentColor; stroke-width: 2`, which inherits into the `<use>` shadow tree, so one sprite works in every theme and in print.
- Same-origin `<use href="/assets/icons/ui-v1.svg#…">` needs no CSP change. The sprite is precached by `sw.js`, so icons render offline.
- `/assets/*` is `immutable`: a changed sprite must ship under a new filename (`ui-v2.svg`), with `ICON_SPRITE` in `js/app.js`, the HTML pages and `PRECACHE` updated and `VERSION` bumped.
- `icon(name)` (in `js/app.js`) returns trusted markup through `rawHTML()` and only accepts `[a-z0-9-]` names. It is never used in the downloaded standalone patch sheet, which has to work without the site.

### Portal module tabs
- The desktop rail is a WAI-ARIA tablist (`aria-orientation="vertical"`), with automatic activation: ↑/↓ and ←/→ move and switch, Home/End jump to the ends, and roving `tabindex` makes Tab enter on the selected module. The 10 `<section>`s are `role="tabpanel"` labelled by their tab.
- The mobile module grid is a menu of buttons, not tabs; the active one carries `aria-current="true"`.
- Gallery category filters are toggle buttons (`aria-pressed`) in a labelled `role="group"`.

### Gallery (archived)
- `vercel.json` `redirects` runs before static files, so `/gallery.html` answers 307 → `/`. With the service worker in place, a navigation `fetch` returns an opaque redirect that the browser follows; it is never cached. Offline, `/gallery.html` gets the worker's "You're offline" page.

### Downloads
- `downloadBlob(blob, filename)` in `js/app.js` handles every file export and revokes the `blob:` URL 10 s later (revoking straight after `click()` can cancel the download in Safari and Firefox).
