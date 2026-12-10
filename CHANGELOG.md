# Changelog — AGCM KNUST Technical Department Website

All updates preserve the existing structure, Royal Indigo & Ministry Gold palette, WCAG AA contrast, zero-build/zero-framework setup, and exact data in `data/content/leadership.js` and `data/content/roles.js` (`data/content/executives.js` and `data/content/gallery.js` until v1.11.0; `data/executives.js`, `data/gallery.js` and `data/roles.js` before v1.9.0).

## [Unreleased] — Refactor Batch 1 (Two-Part Site: Public Page + Crew Portal) — v1.11.0

- **One public page:** `index.html` now carries everything a visitor needs: hero, What We Do, a new **Sound Reinforcement & Recording showcase** (`#showcase`: console inputs, output mixes, stage snake and venue count, plus the venue list, all read from `data/hardware.js`, never the fault list; the Dunamis Pod player moved here), a new **Event Setup Request** form (`#request`), weekly services, a compact **Leadership & Contact** section (`#leadership`) and one **Crew Portal** link in place of the 10 module cards.
- **Event Setup Request:** name, contact, group, event, date, time, venue (from the rig's venue list or "Other"), setup type, expected inputs and notes. `js/pages/home.js` validates the required fields and opens the visitor's email app with a pre-filled message (or copies it for WhatsApp). The form never submits (CSP `form-action 'self'` blocks `mailto:` posts, and a plain submit would put personal details into a URL); its fieldset stays disabled without JavaScript.
- **Leadership:** only the Technical Heads and Console Heads are shown, from the new `data/content/leadership.js`. The Contact Leadership button opens an email to the department.
- **Removed `executives.html`** with `js/pages/executives.js` and `data/content/executives.js`, and the archived **gallery** (`gallery.html`, `js/pages/gallery.js`, `data/content/gallery.js`) with its styles. `vercel.json` redirects `/executives.html` → `/#leadership` (`/gallery.html` → `/` stays), so old shared links still work. `ARCHIVED_PAGES` is now empty.
- **Two-link navigation:** Home and Crew Portal (header, every `<noscript>` nav, the 404 page and the service worker's offline page).
- **One contact address:** `SITE.contactEmail` and `SITE.setupRequestSubject` in `data/site.js` feed the footer (`js/layout.js` now imports `data/site.js`, so every page preloads it), the leadership contact and setup requests. `scripts/check-html.mjs` gains check 6: no other served script spells out the address, and every `mailto:` in a page matches it.
- **Database blueprint moved:** `backend/schema.sql` → `docs/database-schema-blueprint.sql` (still not deployed, not read by the site); `scripts/check-data.mjs`, `data/hardware.js`, `.vercelignore` and the docs point at the new path.
- **Sitemap** lists only `/`.
- **Release:** `APP_VERSION` `1.11.0`, service worker `agcm-v1.11.0` (`PRECACHE` drops the executives page and modules and adds `/data/content/leadership.js`).

## [Unreleased] — Phase 3 Batch B (Semantic CSS, Strict CSP & CI) — v1.10.0

- **Semantic CSS instead of copied utilities:** The hand-copied Tailwind utility subset in `css/portal.css` is replaced by named classes for layout (`stack-*`, `cluster*`, `row-*`, `grid-*`), text roles (`view-title`, `caption`, `micro-label`…), tones (`tone-*`, which follow the theme), chips, buttons and components (`meter-track`, `check-item`, `port-badge`, `portal-modal`…). Every value is unchanged, so Light, Dark and Booth contrast and the printed sheets look the same; a computed-style comparison of every portal module, every page, all three themes, print and mobile against v1.9.0 found no differences apart from the fixes below.
- **Utilities that never worked now do:** the 7-zone frequency map uses 7 columns on wide screens (`lg:grid-cols-7` was missing), the recording checklist progress bar is visible (`w-40` was missing, so it was 0 px wide), live console-output cards get the intended emerald left edge (`border-l-emerald-600` was missing, so they showed the default accent), and slot purposes in the recording plan align right from 640 px.
- **Strict Content-Security-Policy:** `style-src` is now `'self'` (no `'unsafe-inline'`). All `style=` attributes are gone from the pages, the portal templates, the gallery placeholder bars, the Spotify embed and the service worker's offline page. Meter and progress widths are set through the CSS object model (`data-pct` + `applyStyleVars()` in `js/core.js`, or `--pct`), modals and filtered channel buttons use the `hidden` attribute, and the EQ canvas cursor is a class. The downloadable patch sheet keeps its own small stylesheet (it is opened from disk) but no longer uses inline style attributes.
- **CI:** `.github/workflows/ci.yml` runs on every pull request and every push to `main`: `node --check` on all scripts, `check-release`, `test-state`, the new `check-data` (dead ports, broken fader, faulty mix and open channels must agree across `data/hardware.js`, `docs/ARCHITECTURE.md` and `backend/schema.sql`), the new `check-html` (local links, assets, icon ids, ARIA references, CSP lint) and a pinned `html-validate`.
- **Removed** the unused legacy `js/app.js` (replaced by ES modules in v1.9.0; its path stays reserved in `scripts/check-release.mjs`).
- **Release:** `APP_VERSION` `1.10.0`, service worker `agcm-v1.10.0`.

## Phase 3 Batch A (ES Modules, Data Split & One Saved State) — v1.9.0

- **Native ES modules, still zero build:** Every page now loads one `<script type="module">` entry (`js/pages/home.js`, `js/pages/executives.js`, `js/portal/main.js`, or `js/site.js` on the 404 page) plus a `modulepreload` hint for each module it imports, so nothing waits on an import chain. `js/app.js` became `js/core.js` (helpers), `js/layout.js` (header/footer) and `js/site.js` (theme, lightbox, nav, service worker). `js/portal.js` moved to `js/portal/main.js`. `js/theme-init.js` stays a tiny classic `<head>` script, so there is still no theme flash. The CSP is unchanged.
- **One module registry:** `data/modules.js` lists the portal's 10 modules once. It builds the home page's module cards, the portal's desktop rail and the mobile module bar and grid, so labels, icons and order can no longer drift apart.
- **One header and footer:** The top bar and footer come from one template in `js/layout.js` instead of five hand-synced copies. The header space is reserved (one row on desktop, two on mobile, as a minimum height so pills never clip), so the bar does not shift when it renders. The active link is worked out from the URL, a 404 under `/tools/` lights nothing, the portal keeps its steady top bar, and each page has a `<noscript>` nav. The footer shows the release number.
- **The 86 KB `data/config.js` is split:** rig and faults are in `data/hardware.js` (which works out healthy ports and fault text once), site identity and the privacy screen are in `data/site.js`, and content is in `data/content/` (SOPs, strategies, checklists, EQ guides, defaults). Roles, executives and gallery data moved to `data/content/` as modules; the old classic files were deleted. The output was compared with the old file and is identical apart from the renames below.
- **Cleanup:** removed the unused handover-tab code from the portal and an unused roles lookup. Legacy `sdu_*` names are gone from the code: the soundcheck filter is now **Critical** (`CRITICAL`, saved `SDU` filters convert automatically), and the checklist's dead-port item reads its port ranges from `deadSnakePorts`.
- **One release number:** `APP_VERSION` in `js/version.js` (`1.9.0`); `sw.js` `VERSION` must equal `agcm-v` + `APP_VERSION`.
- **One saved state:** The portal's ~20 localStorage keys are now one versioned document, `agcm_portal_state`, with the same sections and validation as Backup JSON (plus the recording calculator and view preferences). Saves change only their own section, are skipped when nothing changed, and are checked by reading them back. Other open tabs update automatically, but never while you are typing in a field. The privacy-screen unlock and the theme stay in their own keys.
- **Safe one-time migration:** On first load the old keys are copied raw into `agcm_legacy_backup_v1`, the new document is written and verified, and only then are the old keys removed. If storage is full or blocked, nothing is removed and the move is retried next time. Running it twice does nothing. Old keys written later by a tab still on v1.8 are backed up and removed, never merged. An unreadable saved document is backed up before it is rebuilt. Old JSON backups (with and without `schemaVersion`) still restore. Recovery steps are in `README.md`.
- **Service worker `agcm-v1.9.0`:** Precaches every module of every active page (39 files). All modules use new paths, so an older worker on weak Wi-Fi can never answer a module import with a stale classic file.
- **Release checks:** `node scripts/check-release.mjs` fails the release if the versions differ, a page's module graph is not fully precached, a `modulepreload` list is wrong, a module uses an old classic path or a bare/dynamic import, or a page has an inline script. The archived gallery page is exempt from the precache rule only. `node scripts/test-state.mjs` runs 17 tests on migration, storage faults, multi-tab saves and backup restore. `scripts/` is not deployed.

## [Unreleased] — Phase 2 Batch B (Visual Craft, Accessibility & Polish)

- **One icon set instead of emojis:** Every UI emoji (navigation, theme switch, portal rail, mobile module bar and grid, home-page pillars and modules, buttons, close buttons, broken-port markers, gallery placeholders) is now a stroke icon from one shared sprite, `assets/icons/ui-v1.svg` (34 Lucide icons, ISC License). Icons follow the text colour in Light, Dark and Booth, are hidden from screen readers, and work offline. The CSP is unchanged. The downloaded patch sheet, CSV and data text now say plain "BROKEN"; only the WhatsApp copy text keeps emojis. The portal's "Backup JSON" button shows a clipboard icon, because it copies to the clipboard.
- **Keyboard-friendly module rail:** The portal's module rail now works like proper tabs: arrow keys (up/down or left/right), Home and End switch modules, and Tab lands on the selected module. Each module is labelled as its tab's panel. The mobile module grid marks the current module.
- **Gallery filters are toggle buttons:** They are announced as pressed/not pressed instead of as tabs, and keyboard focus stays on the filter you pressed.
- **Gallery hidden until real photos exist:** The Gallery link is gone from the nav, the home page and `sitemap.xml`. `/gallery.html` redirects (temporarily) to the home page, so old links never 404. The page and its data stay in the repo, ready to return.
- **Close buttons named:** The portal's dialog close buttons are now labelled "Close dialog" for screen readers.
- **Downloads release memory:** Every export (patch CSV, printable patch sheet, SOP documents, handover notes) goes through one helper that frees its temporary `blob:` URL after the download starts.
- **Steady top bar in the portal:** The top bar no longer slides away while you scroll the Audio Portal; it still auto-hides on the other pages.
- **Mobile module bar fits:** The label reads "Module 9 / 10" instead of "Active Module (9 / 10)", so it no longer wraps or squeezes the module name.
- **Installed app colour:** The manifest's `theme_color` is now the dark neutral `#070913`, so Android's system bar in the installed app no longer stays indigo in Dark and Booth.
- **Service worker `agcm-v1.8.0`:** Precaches the icon sprite and no longer precaches the archived gallery page and data.

## [Unreleased] — Phase 2 Batch A (FOH Field Kit & Console Usability)

- **Dark-mode contrast fixed:** The dark accent was `#6366f1`, which failed WCAG AA both under white button text (4.47:1, hover 2.98:1) and as text on dark cards (3.6–4.1:1). The accent is now two tokens: `--blue` for fills (`#4f46e5`, 6.3:1 with white; hover `#4338ca`) and `--blue-ink` for accent text, links and focus rings (`#a5b4fc`, 6.8–9.1:1). Kickers, pills, group labels, avatars, footer links and the portal's `.text-blue-*` use `--blue-ink`.
- **Light / Dark / Booth themes:** The two-way switch is now a three-segment control (keyboard: arrow keys, Home/End). **Booth** is a dim, low-glare dark mode with an amber accent for a dark FOH desk; every text pair still passes AA. First-time visitors follow the device's light/dark setting until they pick a theme; Booth is never automatic. `js/theme-init.js` applies all three before first paint and also sets the browser bar colour. Visitors who used the old switch keep their saved Light or Dark choice.
- **Print / Save PDF:** New buttons on the Patch module, the cue sheet and the portal banner print a clean, ink-friendly A4 sheet: service details, hardware-fault guardrails, the 32-port snake grid (broken ports marked FAULT with a red outline that also survives black-and-white printing), outputs and the channel-to-port table, or the crew list and cue table. Navigation, buttons and inputs are hidden, table headers repeat on each page, and rows never split. Any theme prints in the light palette. The workspace is not printed while the privacy screen is on.
- **Offline & installable:** Inter is now self-hosted (`assets/fonts/inter-var-latin-v4.woff2`, the same 48 KB Latin variable file Google Fonts served, SIL OFL 1.1), so the CSP no longer allows Google Fonts. A `manifest.webmanifest` with 192/512/maskable icons lets crews install the portal, and a service worker (`sw.js`) keeps the site and portal working when venue Wi-Fi or data drops. Pages, CSS, JS and data are network-first, so online visitors always get the live release; `/assets/` is cache-first. A toast says "Offline — showing saved copy" when the saved copy is used. `vercel.json` serves `sw.js` with `no-cache`, adds `worker-src 'self'`, and sets the manifest's content type. Release steps and a kill switch are in `README.md` and `docs/ARCHITECTURE.md`.
- **Slow-network guard:** When venue Wi-Fi is connected but not delivering ("lie-fi"), the first timeout or network error makes the service worker answer from the saved copy for the next 30 seconds instead of making every file wait for its own timeout. In local testing the portal became usable in about 4 s instead of about 10 s. Any fast network response ends the window early. The worker only handles pages, `/assets/`, and `.css`/`.js`/`.webmanifest` files. Anything else (robots.txt, sitemap.xml, future API routes) goes straight to the network and is never cached.
- **Further AA contrast fixes found by the audit:** Emerald buttons and the recording pillar badge now use `#047857` (5.5:1 with white; it was 3.8:1). Amber colour-tape labels use dark text (6.6:1). The cue sheet's "Remove" button no longer shows the browser's grey button face in dark themes. Booth's slate chips sit on Booth's own elevated grey. Booth's component overrides now outrank the dark-theme rules, so pills, avatars and port badges really turn amber, and photos and meters are dimmed.
- **No accidental module changes mid-service:** Swiping left/right now only changes portal modules on the mobile module bar. Scrolling or touching the patch grid, cue list or any other content can no longer switch tabs.

## [Unreleased] — Phase 1 Batch B (Hosting, CSP & Image Weight)

- **Vercel-only hosting cleanup:** Added `.vercelignore` so `backend/`, `docs/` and Markdown files are no longer deployed. Removed the orphaned `leads.html` and its only asset, `assets/logo-lg.png`. Handover notes remain in portal backups.
- **Root-relative paths:** All pages, including `404.html` and the portal, now load `/css`, `/js` and `/assets` from the site root, so the 404 page is styled at any URL depth. In `js/app.js`, `ROOT` is now `/`, data-file photo paths resolve from the root, and the nav no longer marks "Audio Portal" active on 404s under `/tools/`.
- **Content-Security-Policy:** The inline theme bootstrap moved into `js/theme-init.js`, so no HTML file contains an inline script or `on*=` handler. `vercel.json` now sends a CSP with `script-src 'self'`, Google Fonts, the Spotify `frame-src`, `img-src 'self' data:`, `object-src 'none'`, `base-uri`/`form-action 'self'` and `frame-ancestors 'self'`. `style-src` keeps `'unsafe-inline'` temporarily for the portal's inline `style=` attributes; this will be removed in Phase 3e.
- **Lighter logos and a real social card:** The pages no longer load the 268 KB `logo.png` everywhere. The nav uses `logo-88` (2.2 KB WebP), the home crest uses `logo-224` (6.9 KB WebP), and each has a PNG fallback via `<picture>`. The lightbox uses `logo-952.webp` (25 KB). A dedicated 1200×630 `og-image.png` with `summary_large_image` Twitter cards replaces the logo in link previews. `sitemap.xml` `lastmod` was updated.

## [Unreleased] — Phase 1 Batch A (Security & Patch Correctness)

- **Privacy screen, honestly labelled:** The portal gate is now described in the UI, `README.md` and `data/config.js` as a shared-device privacy screen, not access control. The old code was removed from `README.md` and from a hard-coded fallback in `js/portal.js`, and the hash was rotated.
- **Escape-by-default rendering:** Added an `html` tagged template (`js/app.js`) that escapes every interpolated value. Every `innerHTML` render in `js/portal.js` and the downloadable patch sheet now use it.
- **Validated backups:** JSON restore is all-or-nothing, with a schema check and an error list. Exports carry `schemaVersion: 1`; backups without a version import as legacy. Saved browser state is cleaned on load: invalid fields are dropped, not wiped. Patch CSV cells are protected against spreadsheet formula injection.
- **Single source of truth for faults:** `deadSnakePorts` in `data/config.js` drives the healthy ports, snake grid, open channels, presets, patch sheets, WhatsApp list and checklist text. `docs/ARCHITECTURE.md` and `backend/schema.sql` were corrected to match the rig (ports 18–21 & 30–32, fader 18, MIX 2).
- **Patch grids no longer clip:** Port cards stack the port and channel badges, and channel names wrap, so "Ch 10" and "FAULT" stay readable at every width.

---

## [1.6.0] — 2026-11-18 (Official Domain & Repository Migration)

### 1. Canonical Domain & Repository Rename (`agcm-knust-technical` → `https://agcm-knust-technical.vercel.app`)
- Updated all canonical URLs, OpenGraph (`og:url`, `og:image`), and Twitter Card (`twitter:image`) URLs across `index.html`, `executives.html`, `gallery.html`, `404.html`, and `tools/foh-portal.html` to `https://agcm-knust-technical.vercel.app`.
- Updated `sitemap.xml`, `robots.txt`, `data/config.js` (`siteUrl`), and `README.md` to reference `https://agcm-knust-technical.vercel.app`.

---

## [1.5.0] — 2026-11-18 (Deep-Dive Review Polish)

- **Non-Blocking Google Fonts**: Upgraded all 5 HTML pages to load `Inter` via `<link rel="preload" as="style">` + `<link id="gfont-css" rel="stylesheet" media="print">` promoted to `media="all"` on `DOMContentLoaded` (with `<noscript>` fallback) and **0 inline `on*` attributes**.
- **SEO & Canonical Hygiene**: Removed `<link rel="canonical">` and `<meta property="og:url">` from `404.html`, removed `<link rel="canonical">` from `tools/foh-portal.html`, and added `<lastmod>2026-11-18</lastmod>` to `sitemap.xml`.
- **Passcode Hint & Header Hardening**: Removed the plaintext passcode from `accessGate.hint` in `data/config.js` and `#portal-gate-input` placeholder in `tools/foh-portal.html`, and added `Permissions-Policy` to `vercel.json`.

---

## [1.4.0] — 2026-11-18

- **Professional `"Console"` Terminology**: Replaced all `"32SX"` occurrences with **Console** across `data/config.js`, `tools/foh-portal.html`, `js/portal.js`, and `README.md`.
- **`Port #` Badges & Official Master Patch**: Formatted port badges as **`Port 01`** – **`Port 32`** and implemented the full **Physical AudioLink Patch List (Inputs 1–32 + Outputs A–H)** and **Console Patch List (Inputs 1–32 + Outputs MIX 1–8)**.

---

## [1.3.0] — 2026-11-18

- **10 Workspace Tools Cap**: Removed the `#handover` tab and `"Use ← / → keys to switch"` hint.
- **Renamed `Patch` & `Frequency Masking`**: Set `#view-patch` to **AudioLink & Console Patch** (zero `"stagebox"` references) and `#view-matrix` to **Frequency Masking & Instrument Pocket Guide** with a 7-band 20 Hz–20 kHz allocation map.
- **Full-Width Enlarged 4-Band EQ & Concentric Switch**: Expanded `#eq-curve-canvas` across 100% of the card width with bottom 4-column controls, aligned concentric curves on `.theme-switch`, and highlighted the 4 Core Audio Pillars on `index.html`.
