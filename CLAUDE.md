# AGCM-KNUST Technical: public site + Crew Portal

Static HTML and native ES modules: no build, no framework, no runtime dependencies. Vercel serves the repo root with a strict CSP (`vercel.json`), and `sw.js` makes the site work offline.

- Pages: `index.html`, `404.html`, `tools/foh-portal.html` (Crew Portal, entry `js/portal/main.js`, one controller per tool in `js/portal/modules/`).
- Design and data flow: `docs/ARCHITECTURE.md` (§6: portal, rig engine, PortalState). Setup and release: `README.md`. History: `CHANGELOG.md`.
- Portal UI work (markup, CSS, rendering, dialogs, focus): use the `agcm-portal-ui` skill.

## Git

Git is manual. Never commit, push, tag, or open a PR or issue unless explicitly told to. Leave changes in the working tree, report them, and stop for review.

## Checks

Node 22.22+ (CI uses 24). From the repo root:

```bash
node scripts/check-release.mjs   # versions, PRECACHE, module graph, modulepreload
node scripts/test-state.mjs      # PortalState: migrations, merges, backups
node scripts/test-rig.mjs        # rig schema, deriveRig, tokens
node scripts/check-data.mjs      # hardware faults agree everywhere, no hand-typed rig numbers
node scripts/check-html.mjs      # links, icons, ids/ARIA refs, CSP lint
npx --yes html-validate@11.25.0 "*.html" "tools/*.html"
```

ES-module syntax, as in CI (Bash; a plain `node --check` misses module-only errors). No output means it passed:

```bash
git ls-files -co --exclude-standard 'js/*.js' 'data/*.js' | grep -v '^js/theme-init.js$' |
  while read -r f; do node --input-type=module --check < "$f" || echo "FAIL $f"; done
for f in sw.js js/theme-init.js scripts/*.mjs tests/e2e/*.mjs; do node --check "$f" || echo "FAIL $f"; done
```

Browser smoke + axe (starts its own server with the `vercel.json` headers):

```bash
cd tests/e2e
npm ci --ignore-scripts && npx playwright install --only-shell chromium   # first time only
npx playwright test              # one file: npx playwright test portal.spec.mjs
```

## Invariants

- **No root `package.json`.** Test packages stay in `tests/e2e/`. Browser code uses static relative imports only.
- **Release sync.** When served files change, bump `APP_VERSION` (`js/version.js`) and `VERSION` (`sw.js`, `'agcm-v' + APP_VERSION`) together. A new, renamed or removed module also changes `PRECACHE` and each page's `modulepreload` list. Docs, test or CI-only changes: no bump.
- **`/assets/` is immutable.** A changed asset needs a new filename.
- **Rig facts come from the active rig.** Never type a channel, port, bus or stagebox name by hand. Use tokens (`{ch:lead-vocal}`, `{port:playback}`; full list in `js/rig/tokens.js`) in `data/content/` and `data-cfg-tpl`, and `ctx.rig` / `ctx.CFG` in tool code. `CFG.snakeBrand` is user-editable text: only insert it through the escaping `html` template (`js/core.js`), never `rawHTML()`.
- **Hardware faults** live in `data/rigs/agcm-default.js`; `docs/ARCHITECTURE.md` and `docs/database-schema-blueprint.sql` repeat them, so update all three.
- **Saved state goes through `PortalState`** (`js/portal/state.js`), never `localStorage` directly:
  - `update()` is a three-way merge. Its base is what the caller last read with `get(key, fallback)`, so pass the default as `fallback` and save only what changed.
  - Failed saves stay in `unsaved` and are overlaid by `latest()`. Do not bypass either.
  - Soundcheck ticks are `planChecks`, per plan. `checkedItems` is import-only: never write it.
  - Rig presets are kept or replaced whole, never merged field by field.
- **CSP:** no inline styles, scripts or `on*=` handlers. Do not loosen `vercel.json`.
- The portal privacy screen is not access control: treat all portal content as public.
