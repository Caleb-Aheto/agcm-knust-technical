# AGCM - KNUST Technical Department

Official website and internal FOH audio engineering portal for the **Assemblies of God Campus Ministry (AGCM KNUST) Technical Department** (*"...in His Service"*).

- **Production Site (Vercel)**: https://agcm-knust-technical.vercel.app
- **Department Email**: agcmtechnicaldepartment2021@gmail.com
- **Telegram Audio Archive**: https://t.me/agcmknust_tg
- **Spotify Podcast (*Dunamis Pod AGCM KNUST*)**: https://open.spotify.com/show/7yP4q9iGgVjvg5EUyvI6Ou

## Project Structure

- `index.html` — The public site, one page: hero, core audio pillars (What We Do), the sound-reinforcement & recording showcase (`#showcase`, rig figures and venues from the rig via `data/hardware.js`, Spotify player), the event setup request form (`#request`), weekly services, Leadership & Contact (`#leadership`, `data/content/leadership.js`) and a single Crew Portal link.
- `404.html` is the only other public page. `executives.html` and `gallery.html` were removed in v1.11.0; `vercel.json` redirects `/executives.html` to `/#leadership` and `/gallery.html` to `/` so old shared links still land somewhere useful.
- `404.html` — Custom 404 page (`noindex, nofollow`).
- `tools/foh-portal.html` — The Crew Portal: internal 7-tool audio engineering workspace (`noindex, nofollow`). The tools, their order, icons, labels and in-page sections come from `data/modules.js`, which builds the portal's desktop rail, mobile module bar and section jump bars. Every channel, port, bus and fault shown comes from the **active rig** (built-in `agcm-default` or an editable preset made in the Rig Editor):
  1. `#planner` — Planner (service plans, crew roster, live cue sheet)
  2. `#patch` — Rig & Patch (active-rig bar + Rig Editor, stagebox and console patch, event channel selector, patch sheet downloads)
  3. `#channels` — Channels (channel strip, parametric EQ with Gain, Freq & Q for the rig's EQ band count, measured reference levels)
  4. `#checklist` — Soundcheck
  5. `#recording` — Recording & Mastering: `#rec-capture` (PreSonus Capture recording + Adobe Audition post-production) and `#rec-mastering` (live FOH mixing + broadcast loudness simulator)
  6. `#reference` — Reference: `#ref-audio` (Audio Reference Lab), `#ref-masking` (Frequency Masking), `#ref-calculators` (Venue Calculators) and `#ref-strategies` (Strategy Vault)
  7. `#gear` — Gear (mic colour-tape standard, swap recovery, equipment log, handbooks)

  Hashes of the old 10-module layout still work: `#mastering`/`#mixing` → `#rec-mastering`, `#forensics` → `#ref-audio`, `#matrix`/`#masking` → `#ref-masking`, `#calculators` → `#ref-calculators`, `#sop` → `#gear` (full list: `LEGACY_PORTAL_ROUTES` in `data/modules.js`). A saved "last module" preference from the old layout opens the module that holds it now.
- `css/styles.css` & `css/portal.css` — Zero-CDN stylesheets using the Royal Indigo & Ministry Gold palette (WCAG AA compliant Light / Dark / Booth themes, print sheets, reduced-motion safe).
- `js/` — Native ES modules (`<script type="module">`), no build step and no bundler:
  - `js/version.js` — `APP_VERSION`, the one release number (must match `VERSION` in `sw.js`; see **Release Checks & Tests**).
  - `js/core.js` — Shared helpers: escaping `html` template, `icon()`, `store` (safe localStorage), `downloadBlob()`, `toast()`.
  - `js/layout.js` — The shared header (brand, nav, theme switch) and footer, rendered from one template on every page.
  - `js/site.js` — Site-wide behaviour: theme control, logo lightbox, nav auto-hide, offline toast and service-worker registration.
  - `js/pages/home.js` — The home page: showcase figures, the setup-request form (it composes an email; the form never submits) and Leadership & Contact. `404.html` loads `js/site.js` directly.
  - `js/portal/` — The Crew Portal: `main.js` (the shared state / render coordinator: active rig, navigation and hash routing, delegated events, backup, print, privacy screen), `modules/` (one controller per tool: `planner.js`, `rig-patch.js`, `channels.js`, `soundcheck.js`, `recording-mastering.js`, `reference.js`, `gear.js`), `helpers.js` (small shared helpers), `rig-editor.js` (active-rig bar and Rig Editor UI), `state.js` (`PortalState`), `schema.js` (schemaVersion 2 validation shared by saved state and JSON backups) and `migrate.js` (the move from the old storage keys, the v1 → v2 upgrade and backup restore).
- `js/theme-init.js` — Tiny synchronous `<head>` script on every page that applies the saved theme (or the device's light/dark preference on a first visit) before first paint. It is the only classic (non-module) script, kept external so the CSP needs no `'unsafe-inline'` scripts.
- `data/` — Editable content as ES modules: `rigs/agcm-default.js` (the built-in rig preset: console, stagebox, channels, buses, outputs, DCAs, faults, EQ/patch presets, PA, recording, venues, crew), `hardware.js` (compatibility layer that derives it for the portal), `site.js` (site identity and privacy screen), `modules.js` (portal module registry) and `content/` (SOPs, strategies, checklists, EQ guides, default plans and gear, roles, leadership).
- `js/rig/` — The rig engine: `schema.js` (agcm-rig v1 validation), `derive.js` (`deriveRig()`: live patch, faults, routing) and `tokens.js` (`{ch:…}`, `{port:…}`, `{bus:…}`, `{out:…}`, `{dca:…}` placeholders used by the content templates) and `presets.js` (built-in rigs, saved presets, `agcm-rig` preset file export/import).
- `scripts/` — Developer-only Node checks (`check-release.mjs`, `test-state.mjs`, `test-rig.mjs`, `check-data.mjs`, `check-html.mjs`). Not deployed.
- `docs/` — `ARCHITECTURE.md` and `database-schema-blueprint.sql` (a PostgreSQL blueprint for a possible future sync service; nothing in the site uses it). Not deployed.
- `sw.js` & `manifest.webmanifest` — Offline support and "Add to Home Screen" install (opens the Crew Portal). See **Offline & Install** below.
- `assets/` — `logo-88` / `logo-224` (WebP + PNG fallback) for the nav and home crest, `logo-952.webp` for the lightbox, `og-image.png` (1200×630) for social previews, plus favicons. `assets/icons/` holds the install icons (192, 512 and a maskable 512) made from `logo.png`, the original master, plus `ui-v1.svg`, the UI icon sprite (Lucide, ISC; see **Icons** below). `assets/fonts/` holds the self-hosted Inter variable font (Latin subset) and its SIL Open Font License.
- `vercel.json` — Security headers (including the Content-Security-Policy) and caching. `.vercelignore` keeps `docs/`, `scripts/`, SQL and Markdown files out of the deployment.

## Editing Data Files (No Code Changes Needed)

Every data file is an ES module: keep the `export const …` line and edit the values inside it.

1. **Rig: Console, Channels, Outputs, Venues & Faults (`data/rigs/agcm-default.js`)**: console, AudioLink stagebox, the 32-channel input list (each channel's stagebox `port`), buses (MIX 1–8), outputs (A–H), DCAs, EQ and patch presets, PA, recording settings, venues and crew roles. `faults.deadInputs` (plus `faults.brokenFaders` and `faults.faultyBuses`) is the **single source of truth** for broken hardware: healthy ports, the snake grid, open console channels, patch presets, patch sheets, WhatsApp lists and checklist text are all derived from it. Do not edit `data/hardware.js`; it only re-exports the derived rig. Content text in `data/content/` writes rig numbers as tokens (`Ch {ch:lead-vocal}`, `Ports {port:bv1..bv6}`, `{bus:subs} → Out {out:subs}`), never as literals; `node scripts/test-rig.mjs` fails on a literal or an unresolved token.
2. **Site Identity, Contact & Privacy Screen (`data/site.js`)**: the site URL, department name, `contactEmail` (the only place the department address is written in code: footer, Leadership contact and setup requests all read it), the setup-request email subject, and the privacy-screen settings (`accessGate`). The pages' `<noscript>` fallbacks repeat the address as plain text; `scripts/check-html.mjs` fails if they drift.
3. **Portal Tools (`data/modules.js`)**: label, title, icon, colour, description and optional in-page `sections` of each of the 7 tools, plus `LEGACY_PORTAL_ROUTES` for old hashes. Order here is the order everywhere (rail, mobile bar, arrow keys). Each `id` must match a `<section id="view-…">` in `tools/foh-portal.html`, each section `id` an element inside it, and each tool has a controller in `js/portal/modules/` (registered in `FACTORIES` in `js/portal/main.js`).
4. **Portal Content (`data/content/`)**: `sops.js` (department documents), `strategies.js` (mixing strategies and Audition presets), `checklists.js` (soundcheck and recording checklists), `eq-guides.js` (channel EQ guides, before/after data, frequency zones), `defaults.js` (default crew roles, plans and gear log).
5. **Leadership (`data/content/leadership.js`)**: the core heads shown on the home page (Technical Heads and Console Heads). Update `LEADERSHIP_YEAR` or edit `name`, `portfolio`, `group` and `photo` (`"assets/people/name.webp"`) in `LEADERS`. Empty `photo: ""` renders an Indigo/Gold initials avatar.
6. **Role Handover Duties (`data/content/roles.js`)**: update constitutional duties per office. Handover notes are still saved per device and included in portal backups; a portal handover view is planned for a later phase.

After adding, removing or renaming a file under `js/` or `data/`, run the release check (see **Release Checks & Tests**).

## Portal Privacy Screen (Not Access Control)

- `tools/foh-portal.html` shows a **shared-device privacy screen** until a crew screen code is entered. Lifting it lasts 12 hours on that device; the **Hide** button in the portal header turns it back on.
- **What it is not:** it is checked entirely in the browser, and this repository is public. Every portal file — including `data/site.js` and the code's hash — can be downloaded by anyone. Treat all portal content as public, and never store passwords, phone numbers or other private data in it.
- The screen code is shared with crew in person. It is never written in this repository.

## Navigation Sync & Renaming the Site / Repo

- **One header, one footer**: the top bar and footer of every page are rendered by `js/layout.js`. To add, rename or remove a nav link, edit `NAV_LINKS` there; the active link is worked out from the URL. Each page also has a short `<noscript>` copy of the nav and footer inside its empty `<header data-layout="header">` / `<footer data-layout="footer">` shell; update those too when links change. `css/styles.css` reserves the header's `min-height` (one row on desktop, two rows on mobile), so rendering it causes no layout shift.
- **Rotating the Privacy-Screen Code**: The portal trims and lowercases the code before hashing, so hash it the same way. Use a passphrase of 12+ characters (the hash is public, so short codes can be guessed offline). Paste the 64-character hex result into `accessGate.passcodeHash` in `data/site.js`; devices that lifted the screen with the old code are re-screened automatically.
  - PowerShell (the code is typed, not saved in history): `$c=(Read-Host 'New code').Trim().ToLower(); -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($c)) | ForEach-Object { $_.ToString('x2') })`
  - Python: `python3 -c "import hashlib,getpass; print(hashlib.sha256(getpass.getpass().strip().lower().encode()).hexdigest())"`
- **Renaming the GitHub Repo & Vercel Domain**:
  1. Rename the repository in GitHub (**Settings → General → Repository name**, e.g. `agcm-knust-tech`) and update the project domain in Vercel (**Settings → Domains**, e.g. `agcm-knust-tech.vercel.app`).
  2. Replace `https://agcm-knust-technical.vercel.app` with your new domain across `index.html`, `404.html`, `tools/foh-portal.html`, `sitemap.xml`, `robots.txt`, `data/site.js`, and `README.md`.

## Hosting, Paths & Security Headers

- **Vercel is the only host.** All pages use root-relative paths (`/css/...`, `/js/...`, `/assets/...`), so the custom 404 page renders correctly at any depth. Pages will not work if opened straight from disk (browsers refuse ES modules from `file://`) — test locally through a server, e.g. `python -m http.server 8000` and open `http://localhost:8000/`. That server does not apply `vercel.json` (CSP, the executives/gallery redirects, `no-cache` on `sw.js`), so check those on a Vercel preview deployment.
- **Content-Security-Policy** (in `vercel.json`): `script-src 'self'` with no inline scripts or `on*=` handler attributes anywhere — add new behaviour in `js/` files, never inline. Fonts are self-hosted (`font-src 'self'`), the service worker and manifest are same-origin (`worker-src 'self'`, `manifest-src 'self'`), and the only third party is the Spotify embed (`frame-src https://open.spotify.com`). `img-src` allows `data:` for the portal's local photo preview.
- **Styles are same-origin only** (`style-src 'self'`, no `'unsafe-inline'`): no `style="…"` attributes, `<style>` blocks or `setAttribute('style', …)` in any page, template or script — use a class in `css/styles.css` or `css/portal.css`. Values that really are computed at runtime (meter levels, progress bars) are written through the CSS object model, which CSP allows: put `data-pct="42"` on the element and call `applyStyleVars(container)` from `js/core.js`, or `el.style.setProperty('--pct', pct + '%')`. The one embedded stylesheet is in the **Download Patch Sheet** file, which is saved to the device and opened from disk, never served. `scripts/check-html.mjs` fails the build on any of these.
- **Asset caching:** `/assets/*` is served `immutable` for one year. When replacing an image, save it under a **new file name** and update the references; overwriting an existing file leaves returning visitors on the old copy.
- New third-party embeds (YouTube, forms, analytics) need a matching CSP entry in `vercel.json`, or the browser will block them.

## Offline & Install (Service Worker)

- **What works offline:** every page, the Crew Portal, every ES module each page imports, the CSS, the font, logos and icons are saved on first visit. Plans, patches and notes were already stored in the browser (localStorage) and are never touched by the service worker.
- **Always fresh when online:** pages, CSS, JS and data are fetched from the network first (3–3.5 s timeout) and only fall back to the saved copy when the network fails, times out or returns a server error. On a connected-but-dead network, one timeout switches to saved copies for 30 s so the portal stays quick. A toast says "Offline — showing saved copy" when that happens. Files in `/assets/` are cache-first because they are immutable.
- **Releasing:** no step is needed for normal content changes. When you add, remove or rename a file in `PRECACHE` (any new module counts), or want to purge old caches, bump `APP_VERSION` in `js/version.js` **and** `VERSION` in `sw.js` to match, then run `node scripts/check-release.mjs`. A missing precache file makes the new worker fail to install, and a missing module breaks a whole page offline.
- **Never reuse an old script path for a module:** workers up to `agcm-v1.8.0` cached `/js/app.js`, `/js/portal.js`, `/data/config.js`, `/data/roles.js`, `/data/executives.js` and `/data/gallery.js` as classic scripts. On weak Wi-Fi an old worker could answer a module import at one of those paths with the stale classic file, so new modules always get new paths (`check-release` enforces this).
- **Install:** "Add to Home Screen" / "Install app" opens `/tools/foh-portal.html` full-screen. iOS uses `assets/icons/icon-192.png`.
- **Kill switch:** if the worker ever misbehaves, replace `sw.js` with the snippet in `docs/ARCHITECTURE.md` (section 4) and deploy; it deletes every cache and unregisters itself on each device's next visit.
- **Local testing:** the worker also runs on `http://localhost`. Use DevTools → Application → Service Workers → "Update on reload" / "Unregister" while developing.

## Themes & Printing

- **Light / Dark / Booth:** the switch in the top bar cycles three themes (arrow keys work too). A first visit follows the device's light/dark setting until a theme is picked. **Booth** is a dim, low-glare dark mode with an amber accent for a dark FOH desk; it is never chosen automatically.
- **Print / Save PDF:** the Patch module and the Service Planner's cue sheet each have a **Print / Save PDF** button (the top banner's button prints the sheet for the module you are on). Sheets print in a light, ink-friendly layout with the hardware-fault guardrails, broken-port markers and channel-to-port tables; navigation, buttons and inputs are left out.

## Icons

- Every UI icon comes from one sprite, `assets/icons/ui-v1.svg` (34 icons from [Lucide](https://lucide.dev), ISC License in `assets/icons/LICENSE-lucide.txt`). Markup: `<svg class="ico" aria-hidden="true" focusable="false"><use href="/assets/icons/ui-v1.svg#i-house"/></svg>`; in JS use `icon('house')` from `js/core.js`.
- Icons are drawn with `stroke: currentColor` from `.ico` in `css/styles.css`, so they follow the text colour in Light, Dark and Booth. They are decorative: the button text or `aria-label` names the control.
- **Adding an icon:** `/assets/` is served `immutable`, so never edit `ui-v1.svg` in place. Build `ui-v2.svg` with the new symbol, update every reference (`ICON_SPRITE` in `js/core.js`, the HTML pages, `PRECACHE` in `sw.js`) and bump `APP_VERSION` and `VERSION`.
- The downloaded standalone patch sheet never uses sprite icons: it must work when opened from a phone's Downloads folder.
- WhatsApp copy text keeps its emojis (📍 ⏰ ❌): it is a chat message, not page UI.

## Event Setup Requests

- The `#request` form on the home page never submits: CSP `form-action 'self'` would block a form posting to `mailto:`, and a plain submit would put the visitor's details into a URL. `js/pages/home.js` checks the required fields, then opens the visitor's email app with a pre-filled message to `SITE.contactEmail` (or copies the same text for WhatsApp). The fieldset is disabled until that script runs, and a `<noscript>` line gives the address instead.
- Venue options come from `venues.list` in `data/rigs/agcm-default.js` (via `data/hardware.js`), plus "Other venue".

## Removed Pages (v1.11.0)

- `executives.html` (full 15-officer roster) and the archived `gallery.html` were deleted with their modules and data; both are in git history. `vercel.json` keeps temporary (307) redirects for old links: `/executives.html` → `/#leadership`, `/gallery.html` → `/`.
- Never reuse `/data/executives.js` or `/data/gallery.js` for a module (see `OLD_CLASSIC_PATHS`).

## Saved Portal Data (PortalState)

- Everything the portal saves on a device (plans, cue sheets, checklist ticks, gear log, strategies, channel picks, EQ overrides, calculators, handover notes and view preferences) lives in **one** localStorage entry, `agcm_portal_state`. It has the same shape and the same validation as a **Backup JSON** export, plus a `stateVersion`. The privacy-screen unlock (`agcm_portal_auth_v1`) and the theme (`agcm_theme`) stay separate and are never exported.
- **Upgrading from v1.8 or earlier:** on first load the portal copies the old keys (`agcm_events_v4`, `sdu_*`, `agcm_note_*`, …) into `agcm_portal_state`. It first saves their raw values in `agcm_legacy_backup_v1`, then writes the new entry and reads it back, and only then removes the old keys. If storage is full or blocked, nothing is removed and the move is retried on the next load. Old keys that reappear later (for example from a tab still running the old version) are added to the backup and removed, never merged.
- **Two tabs:** each save replaces only the sections it changed, and other open tabs update when a save happens.
- **Recovery:** `agcm_legacy_backup_v1` keeps up to 20 raw snapshots (the first migration is never dropped). To rerun the move from the first snapshot, open DevTools on the portal and run:

  ```js
  const e = JSON.parse(localStorage.getItem('agcm_legacy_backup_v1')).entries[0];
  Object.entries(e.keys).forEach(([k, v]) => localStorage.setItem(k, v));
  localStorage.removeItem('agcm_portal_state'); location.reload();
  ```

  Export a **Backup JSON** first if the current state matters. Old backups (with or without `schemaVersion`) still restore through **Import JSON**.

## Release Checks & Tests

Run these before every release (Node 24, as in CI; Node 22.22+ also works. No install needed: `npx` fetches the pinned validator):

```bash
node scripts/check-release.mjs   # versions match, every active page's module graph is precached, modulepreload lists match
node scripts/test-state.mjs      # PortalState: migration, multi-tab saves, backup restore
node scripts/test-rig.mjs        # rig engine: agcm-default schema + migration accuracy, deriveRig faults/ports, tokens, zero unresolved placeholders in content
node scripts/check-data.mjs      # dead ports, broken fader, faulty mix and open channels agree across data/rigs/agcm-default.js, docs/ARCHITECTURE.md, docs/database-schema-blueprint.sql
node scripts/check-html.mjs      # local links/assets/icons exist, ids and ARIA references resolve, CSP lint (no inline styles/scripts), one contact email
npx --yes html-validate@11.25.0 "*.html" "tools/*.html"   # HTML validity (rules in .htmlvalidate.json)
```

`.htmlvalidate.json` uses the recommended preset with two style settings: `doctype-style` enforces the lowercase `<!doctype html>` every page uses, and `void-style` is off because the pages mix `<meta>` and `<input ... />`; both spellings are valid HTML and parse identically, so the rule would only force churn. Everything else (button types, ARIA use, nesting, duplicate attributes…) is enforced; the one inline exception (`#snake-grid` keeps `role="list"`) carries its reason in a comment.

GitHub Actions runs the same checks, plus `node --check` on every `.js`/`.mjs` file, on every pull request and on every push to `main` (`.github/workflows/ci.yml`). Neither `.github/` nor `.htmlvalidate.json` is deployed (see `.vercelignore`).

## Deploying Updates

Push to `main` on GitHub to trigger an automatic Vercel deployment:

```bash
git add .
git commit -m "Update site content"
git push origin main
```
