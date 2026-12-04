# AGCM - KNUST Technical Department

Official website and internal FOH audio engineering portal for the **Assemblies of God Campus Ministry (AGCM KNUST) Technical Department** (*"...in His Service"*).

- **Production Site (Vercel)**: https://agcm-knust-technical.vercel.app
- **Department Email**: agcmtechnicaldepartment2021@gmail.com
- **Telegram Audio Archive**: https://t.me/agcmknust_tg
- **Spotify Podcast (*Dunamis Pod AGCM KNUST*)**: https://open.spotify.com/show/7yP4q9iGgVjvg5EUyvI6Ou

## Project Structure

- `index.html` — Public homepage (hero CTAs, core audio pillars, weekly service schedule, Spotify player, and the 10 Department Module cards).
- `executives.html` — Public executive roster grouped by team (`data/executives.js`).
- `gallery.html` — Public setup and crew gallery with swipeable lightbox (`data/gallery.js`).
- `404.html` — Custom 404 page (`noindex, nofollow`).
- `tools/foh-portal.html` — Internal 10-module audio engineering workspace (`noindex, nofollow`):
  1. `#planner` — Service Planner
  2. `#channels` — Channels (32-input Fat Channel & full 4-band Parametric EQ with Gain, Freq & Q)
  3. `#checklist` — Soundcheck
  4. `#patch` — Patch (AudioLink 32×8 Snake & Console Patch)
  5. `#mastering` — Mixing & Mastering
  6. `#recording` — Recording & Editing (PreSonus Capture 32-track USB recording + Adobe Audition post-production)
  7. `#matrix` — Frequency Masking (Octave Allocation & Complementary EQ)
  8. `#forensics` — Audio Reference
  9. `#calculators` — Venue Calculators
  10. `#sop` — Gear
- `css/styles.css` & `css/portal.css` — Zero-CDN stylesheets using the Royal Indigo & Ministry Gold palette (WCAG AA compliant, light/dark themes, reduced-motion safe).
- `js/app.js` & `js/portal.js` — Shared navigation, theme, swipeable lightbox, and portal logic.
- `js/theme-init.js` — Tiny synchronous `<head>` script on every page that applies the saved theme before first paint (kept external so the CSP needs no `'unsafe-inline'` scripts).
- `assets/` — `logo-88` / `logo-224` (WebP + PNG fallback) for the nav and home crest, `logo-952.webp` for the lightbox, `og-image.png` (1200×630) for social previews, plus favicons. `logo.png` is the original master and is no longer referenced by the pages.
- `vercel.json` — Security headers (including the Content-Security-Policy) and caching. `.vercelignore` keeps `backend/`, `docs/` and Markdown files out of the deployment.

## Editing Data Files (No Code Changes Needed)

1. **Console, Venues, Faults & Privacy Screen (`data/config.js`)**: Edit `window.PORTAL_CONFIG` to update console model (`Console`), primary venue (`Great Hall`), campus venues, the privacy-screen hash, or the hardware faults. `deadSnakePorts` is the **single source of truth** for broken AudioLink ports: healthy ports, the snake grid, open console channels, patch presets, patch sheets, WhatsApp lists and checklist text are all derived from it.
2. **Executive Roster (`data/executives.js`)**: Update `window.EXEC_YEAR` or edit `name`, `portfolio`, `group`, and `photo` (`"assets/people/name.webp"`) in `window.EXECS`. Empty `photo: ""` automatically renders an Indigo/Gold initials avatar.
3. **Gallery (`data/gallery.js`)**: Add image paths to `photo` (`"assets/photos/setup.webp"`) in `window.GALLERY_ITEMS` (one-line edit).
4. **Role Handover Duties (`data/roles.js`)**: Update constitutional duties per office. Handover notes are still saved per device and included in portal backups; the stand-alone notes page (`leads.html`) was retired in Phase 1 Batch B, and a portal handover view is planned for a later phase.

## Portal Privacy Screen (Not Access Control)

- `tools/foh-portal.html` shows a **shared-device privacy screen** until a crew screen code is entered. Lifting it lasts 12 hours on that device; the **Hide** button in the portal header turns it back on.
- **What it is not:** it is checked entirely in the browser, and this repository is public. Every portal file — including `data/config.js` and the code's hash — can be downloaded by anyone. Treat all portal content as public, and never store passwords, phone numbers or other private data in it.
- The screen code is shared with crew in person. It is never written in this repository.

## Navigation Sync & Renaming the Site / Repo

- **Navigation Sync Checklist**: Because `<header class="topnav">` is statically rendered in all 5 HTML files for instant paint and zero layout shift, any top-bar navigation link change should be applied to `index.html`, `executives.html`, `gallery.html`, `404.html`, and `tools/foh-portal.html`.
- **Rotating the Privacy-Screen Code**: The portal trims and lowercases the code before hashing, so hash it the same way. Use a passphrase of 12+ characters (the hash is public, so short codes can be guessed offline). Paste the 64-character hex result into `accessGate.passcodeHash` in `data/config.js`; devices that lifted the screen with the old code are re-screened automatically.
  - PowerShell (the code is typed, not saved in history): `$c=(Read-Host 'New code').Trim().ToLower(); -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($c)) | ForEach-Object { $_.ToString('x2') })`
  - Python: `python3 -c "import hashlib,getpass; print(hashlib.sha256(getpass.getpass().strip().lower().encode()).hexdigest())"`
- **Renaming the GitHub Repo & Vercel Domain**:
  1. Rename the repository in GitHub (**Settings → General → Repository name**, e.g. `agcm-knust-tech`) and update the project domain in Vercel (**Settings → Domains**, e.g. `agcm-knust-tech.vercel.app`).
  2. Replace `https://agcm-knust-technical.vercel.app` with your new domain across `index.html`, `executives.html`, `gallery.html`, `tools/foh-portal.html`, `sitemap.xml`, `robots.txt`, `data/config.js`, and `README.md`.

## Hosting, Paths & Security Headers

- **Vercel is the only host.** All pages use root-relative paths (`/css/...`, `/js/...`, `/assets/...`), so the custom 404 page renders correctly at any depth. Pages will not style correctly if opened straight from disk — test locally through a server, e.g. `python -m http.server 8000` and open `http://localhost:8000/`.
- **Content-Security-Policy** (in `vercel.json`): `script-src 'self'` with no inline scripts or `on*=` handler attributes anywhere — add new behaviour in `js/` files, never inline. Allowed third parties: Google Fonts (`fonts.googleapis.com` styles, `fonts.gstatic.com` fonts) and the Spotify embed (`frame-src https://open.spotify.com`). `img-src` allows `data:` for the generated gallery placeholders and the portal's local photo preview.
- **Temporary exception:** `style-src` still includes `'unsafe-inline'` because the portal uses inline `style=` attributes. It will be removed in **Phase 3e** once those move into CSS classes. (JSON cannot hold comments, so this note lives here and in `CHANGELOG.md`.)
- **Asset caching:** `/assets/*` is served `immutable` for one year. When replacing an image, save it under a **new file name** and update the references; overwriting an existing file leaves returning visitors on the old copy.
- New third-party embeds (YouTube, forms, analytics) need a matching CSP entry in `vercel.json`, or the browser will block them.

## Deploying Updates

Push to `main` on GitHub to trigger an automatic Vercel deployment:

```bash
git add .
git commit -m "Update site content"
git push origin main
```
