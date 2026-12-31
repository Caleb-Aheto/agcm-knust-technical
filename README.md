<div align="center">

<h1>AGCM-KNUST Technical · Crew Portal</h1>

<p><b>Public site and offline-first FOH audio engineering portal for the AGCM-KNUST Technical Department.</b><br/>
Zero build, zero framework: native ES modules, a rig-driven data model, strict CSP.</p>

[![CI](https://img.shields.io/github/actions/workflow/status/Caleb-Aheto/agcm-knust-technical/ci.yml?branch=main&style=flat-square&labelColor=0d1117&label=CI&logo=githubactions&logoColor=white)](https://github.com/Caleb-Aheto/agcm-knust-technical/actions/workflows/ci.yml)
[![Site](https://img.shields.io/website?url=https%3A%2F%2Fagcm-knust-technical.vercel.app&style=flat-square&labelColor=0d1117&label=site&up_message=online&logo=vercel&logoColor=white)](https://agcm-knust-technical.vercel.app)
![Version](https://img.shields.io/badge/version-1.18.0-6366f1?style=flat-square&labelColor=0d1117)

![JavaScript](https://img.shields.io/badge/JavaScript-ES%20modules-F7DF1E?style=flat-square&labelColor=0d1117&logo=javascript&logoColor=F7DF1E)
![HTML5](https://img.shields.io/badge/HTML5-validated-E34F26?style=flat-square&labelColor=0d1117&logo=html5&logoColor=white)
![Build](https://img.shields.io/badge/build-none-22c55e?style=flat-square&labelColor=0d1117)
![PWA](https://img.shields.io/badge/PWA-offline--first-5A0FC8?style=flat-square&labelColor=0d1117&logo=pwa&logoColor=white)
![CSP](https://img.shields.io/badge/CSP-no%20inline-0ea5e9?style=flat-square&labelColor=0d1117)
![WCAG](https://img.shields.io/badge/WCAG-AA-a855f7?style=flat-square&labelColor=0d1117)

<p>
<a href="https://agcm-knust-technical.vercel.app">Live site</a> ·
<a href="https://agcm-knust-technical.vercel.app/tools/foh-portal.html">Crew Portal</a> ·
<a href="docs/ARCHITECTURE.md">Architecture</a> ·
<a href="CHANGELOG.md">Changelog</a>
</p>

</div>

---

## Problem

The department mixes live sound for weekly services and events across several campus venues on a PreSonus StudioLive 32SX with an AudioLink stagebox. The rig has known hardware faults (dead stagebox inputs, a broken fader, a faulty mix bus). Patch lists, cue sheets, EQ starting points and soundcheck routines used to live in chat threads and in the heads of a few engineers. Each time a port died, every document that mentioned it silently went stale. Venue connectivity is unreliable, so a cloud-only tool would fail when it is needed most.

The Crew Portal makes the **rig definition the single source of truth**. Every patch sheet, checklist, SOP and EQ guide is derived from it, and the whole workspace runs offline on a phone or laptop at the desk.

## Core capabilities

| Area | Detail |
|---|---|
| **7-tool Crew Portal** | Planner (service plans, crew roster, live cue sheet) · Rig & Patch · Channels (parametric EQ, measured reference levels) · Soundcheck · Recording & Mastering (Capture + Audition workflow, broadcast loudness simulator) · Reference (frequency masking, venue delay calculators, strategy vault) · Gear |
| **Rig engine** | `agcm-rig` v1 schema → `deriveRig()` computes live patch, stagebox map, open channels and bus routing from declared faults. Content is written with tokens, so a dead port updates every document at once. |
| **Rig Editor** | Duplicate the built-in rig, edit console, channels, buses, DCAs, crew roles and templates. Pure editor operations keep cross-references consistent. Presets import and export as strict-validated JSON. |
| **Versioned local state** | `PortalState`: one `localStorage` document (`schemaVersion 2`), per-section validators, lossless migrations with rolling backups, multi-tab sync, verified writes. |
| **Offline shell** | Service worker precaches every page and module graph. Network-first with a 3–3.5 s timeout, a 30 s "lie-fi" degraded window, and cache-first for immutable assets. |
| **Field outputs** | Print/PDF patch and cue sheets, standalone patch-sheet download, CSV, WhatsApp-ready text, full JSON backup and restore. |
| **Hardened delivery** | `script-src 'self'` and `style-src 'self'` with no inline scripts or styles, self-hosted fonts, immutable asset caching, all enforced by CI lint. |
| **Themes** | Light / Dark / **Booth** (low-glare amber for a dark FOH desk), WCAG AA contrast, reduced-motion safe. |

## Architecture

```mermaid
flowchart TD
    subgraph DATA["data/ · editable ES modules"]
        RIG["rigs/agcm-default.js<br/>channels · ports · buses · faults"]
        CNT["content/*.js<br/>SOPs · checklists · EQ guides<br/>written with rig tokens"]
        MOD["modules.js<br/>tool registry + legacy routes"]
    end

    subgraph ENGINE["js/rig/ · rig engine"]
        VAL["schema.js<br/>validateRig()"]
        DER["derive.js<br/>deriveRig()"]
        TOK["tokens.js<br/>resolveContent()"]
    end

    subgraph PORTAL["tools/foh-portal.html · Crew Portal"]
        MAIN["portal/main.js<br/>state and render coordinator"]
        TOOLS["7 tool controllers<br/>planner · rig-patch · channels · soundcheck<br/>recording-mastering · reference · gear"]
        ED["Rig Editor<br/>pure editor operations"]
    end

    STATE[("PortalState<br/>localStorage · schemaVersion 2")]
    SW["sw.js<br/>precache + network-first"]
    OUT["Print / PDF · CSV · WhatsApp text<br/>JSON backup · agcm-rig preset files"]

    RIG --> VAL --> DER
    DER --> TOK
    CNT --> TOK
    TOK --> MAIN
    MOD --> MAIN
    MAIN --> TOOLS
    TOOLS <--> STATE
    ED -->|"validated preset"| STATE
    STATE -->|"active rig"| DER
    TOOLS --> OUT
    SW -.->|"serves cached shell offline"| PORTAL
```

Design notes: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) covers the tool controller contract, PortalState migration steps, the service-worker strategy and a kill switch.

## Local quickstart

**Requires:** any static file server (Python 3 shown), plus Node 22.22+ for the checks (CI uses Node 24). The site has nothing to install; only the optional browser tests do.

```bash
git clone https://github.com/Caleb-Aheto/agcm-knust-technical.git
cd agcm-knust-technical

python3 -m http.server 8000
# Site:   http://localhost:8000/
# Portal: http://localhost:8000/tools/foh-portal.html
```

Optional container serve (same behaviour, no Python needed):

```bash
docker run --rm -p 8000:80 -v "$PWD":/usr/share/nginx/html:ro nginx:alpine
```

> [!NOTE]
> Opening the HTML from `file://` does not work because browsers refuse ES modules there. Local servers also do not apply `vercel.json` (CSP, redirects, `no-cache` on `sw.js`), so verify those on a Vercel preview deployment. During development, use DevTools → Application → Service Workers → *Update on reload*.

## Quality gates

Run before every release. CI runs the same set on every pull request and every push to `main`.

```bash
node scripts/check-release.mjs   # APP_VERSION == sw.js VERSION, module graph fully precached, modulepreload lists match
node scripts/test-state.mjs      # PortalState: migrations, multi-tab saves, backup restore
node scripts/test-rig.mjs        # rig schema, deriveRig faults/ports, tokens, zero unresolved placeholders
node scripts/check-data.mjs      # hardware faults agree across rig, ARCHITECTURE.md and SQL blueprint; no hand-typed channel numbers in the portal page
node scripts/check-html.mjs      # links, icons, ids/ARIA refs, CSP lint (no inline styles/scripts)
npx --yes html-validate@11.25.0 "*.html" "tools/*.html"
```

Browser smoke and accessibility tests (Playwright + axe, a separate CI job). Their packages stay in `tests/e2e/`; the site itself has no dependencies:

```bash
cd tests/e2e
npm ci --ignore-scripts
npx playwright install --only-shell chromium
npx playwright test              # home page, scroll motion, PR regressions, axe WCAG A/AA in Light, Dark and Booth at 1280 and 375 px
```

The test server applies the `vercel.json` headers, so a CSP violation fails a test. A failed run leaves a report (`npx playwright show-report`); in CI it is the `playwright-failure` artifact.

CI also syntax-checks every browser module as an ES module (`node --input-type=module --check`), which catches module-only errors that a plain `node --check` misses.

## Release and deploy

1. Content-only change: edit `data/`, run the gates, push.
2. Adding, removing or renaming any precached file or module: bump `APP_VERSION` in `js/version.js` **and** `VERSION` in `sw.js` (`'agcm-v' + APP_VERSION`), then run `node scripts/check-release.mjs`.
3. Pushing to `main` triggers an automatic Vercel deployment.

Replacing an image under `/assets/` (served `immutable`) requires a **new filename**.

## Security model

- **Strict CSP** in `vercel.json`. The only third party is the Spotify embed (`frame-src`). Any new embed needs an explicit CSP entry.
- **The portal privacy screen is not access control.** It is a client-side, shared-device screen in a public repository. Treat all portal content as public, and never store credentials, phone numbers or personal data in it.
- The event setup-request form never submits. It composes an email client-side, so no visitor data goes into URLs or to a server.

## Project structure

```text
agcm-knust-technical/
├── index.html                  public site: how we serve, pillars, setup request, leadership
├── 404.html
├── tools/foh-portal.html       Crew Portal (noindex)
├── css/                        styles.css · portal.css (themes, print sheets)
├── js/
│   ├── theme-init.js           pre-paint theme (the only classic script)
│   ├── version.js              APP_VERSION, must match sw.js VERSION
│   ├── core.js · layout.js · site.js
│   ├── pages/home.js
│   ├── rig/                    schema · derive · tokens · presets · editor
│   └── portal/                 main · state · schema · migrate · rig-editor · helpers
│       └── modules/            planner · rig-patch · channels · soundcheck ·
│                               recording-mastering · reference · gear
├── data/
│   ├── rigs/agcm-default.js    built-in rig preset (agcm-rig v1)
│   ├── hardware.js · site.js · modules.js
│   └── content/                sops · strategies · checklists · eq-guides · defaults · roles · leadership
├── assets/                     favicon, install icons, social card, Lucide sprite, self-hosted Inter
├── scripts/                    Node checks and tests (not deployed)
├── tests/e2e/                  Playwright + axe browser tests, own package.json (not deployed)
├── docs/                       ARCHITECTURE.md · database-schema-blueprint.sql (not deployed)
├── sw.js · manifest.webmanifest
├── vercel.json                 CSP, security headers, cache policy, redirects
└── .github/workflows/ci.yml
```

## Roadmap

- [x] ES-module architecture with shared layout and versioned `PortalState` + migrations
- [x] Offline shell: service worker, install to home screen, lie-fi guard, kill switch
- [x] Light / Dark / Booth themes and print-ready patch and cue sheets
- [x] v1.13: Portal rendered entirely from the active rig
- [x] v1.14: Rig Editor, custom rigs, preset import/export, token fallbacks
- [x] v1.15: 10 → 7 tools, portal split into per-tool controllers, legacy route mapping
- [ ] Portal handover view for role duties (notes are already saved and included in backups)
- [ ] Real authentication before any non-public data enters the portal
- [ ] Sync service: Spring Boot + PostgreSQL per `docs/database-schema-blueprint.sql`
- [ ] Add a LICENSE

## Contact

AGCM-KNUST Technical Department · agcmtechnicaldepartment2021@gmail.com ·
[Telegram audio archive](https://t.me/agcmknust_tg) ·
[Dunamis Pod on Spotify](https://open.spotify.com/show/7yP4q9iGgVjvg5EUyvI6Ou)
