---
name: agcm-portal-ui
description: UI, accessibility and state rules for the AGCM Crew Portal. Use when changing tools/foh-portal.html, js/portal/, css/portal.css or css/styles.css, or when reviewing portal markup, themes, focus, dialogs, contrast or mobile layout.
---

# Crew Portal UI

Commands and repo-wide invariants are in `CLAUDE.md`. Reuse the helpers below (`js/portal/helpers.js`, `js/core.js`) instead of writing new ones.

## Styling

- No `style=""`, `<style>` or `setAttribute('style')`. For computed values, use `data-pct` + `applyStyleVars()`, or `el.style.setProperty()`. The one allowed `<style>` is in the downloaded patch sheet (`modules/rig-patch.js`).
- Use the tokens at the top of `css/styles.css`: `--control-border` (field edges, slider grooves), `--blue` (fill under white text), `--blue-ink` (accent text, focus ring), `--text-*`, `--bg-*`. The EQ graph uses `--eq-label`, `--eq-node-ink` and `--eq-hpf` on `.eq-scope` (`css/portal.css`); the canvas reads them in `drawEQCurve()`.
- A new colour needs a value in Light (`:root`), Dark (`html[data-theme=dark]`) and Booth (`html[data-tone=booth]`). Booth is also `data-theme=dark`, so component overrides need `html[data-theme][data-tone=booth]` to win.
- Contrast: text at least 4.5:1, control edges and graphics at least 3:1, in every theme. Do not fade text with `opacity`; use a muted token.

## Accessibility

- Every control has a visible label, `aria-label` or `aria-labelledby`. A placeholder is not a label.
- Redraw with `keepFocus(root, redraw, fallback)` so keyboard focus survives. It matches controls by `id`, or action + `data-arg`, so keep those stable. The Rig Editor restores focus itself in `render()`.
- A save from another tab redraws through `applyExternalChange()` (`main.js`), which waits while a field has focus. Keep that wait.
- Tabs (module rail, Reference, Rig Editor): arrow keys, Home and End move and select; only the open tab has `tabindex="0"`; `aria-selected`, `aria-controls` / `aria-labelledby` stay in step.
- Removals and resets use `confirmAction({ title, body, label, onConfirm })`, the shared native `<dialog>`. In `onConfirm`, look the target up again by id: another tab may have redrawn the page.
- Dialog forms use `requireFields()` / `showFieldError()`. Never remove a focus outline.

## State and rig facts

- Channel, port, bus and stagebox text comes from the active rig: `data-cfg-tpl` tokens in HTML, `ctx.rig` / `ctx.CFG` in tools. Redraw it in `renderRig()`; draw saved data in `render()`.
- Keep `#save-alert` (`role="alert"`, failed save) and `#merge-notice` (`role="status"`, same field changed in two tabs) working on every tool. Never show "saved" while a save is failing.

## Before you finish

1. Look at the change in Light, Dark and Booth, at desktop width and 375px.
2. At 375px, check for cut-off content. `#portal-workspace-col` has `overflow-x: clip`, so a spill is hidden and `scrollWidth` does not show it; use `sidewaysOverflow()` in `tests/e2e/fixtures.mjs`. Wide tables scroll inside `.table-scroll`. Touch targets are at least 44px.
3. On the EQ graph, a vertical swipe must scroll the page (`touch-action: pan-y pinch-zoom`) and dragging a node must not.
4. Run the checks in `CLAUDE.md`, including Playwright. Add a new tool or tab to the lists in `tests/e2e/a11y.spec.mjs`. axe does not measure 3:1 non-text contrast or canvas text, so check those by hand.
