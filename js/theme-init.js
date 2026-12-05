/* AGCM-KNUST — first-paint bootstrap.
   Loaded synchronously in <head> (no defer/async) on every page so the theme applies before first paint
   (no light/dark flash). Kept as an external file so the Content-Security-Policy can use script-src 'self'
   with no 'unsafe-inline'.

   Themes: 'light' | 'dark' | 'booth'. Booth is the dim FOH-desk variant and is rendered as
   data-theme="dark" + data-tone="booth", so every html[data-theme=dark] rule still applies.
   With no saved choice the page follows prefers-color-scheme (light or dark; Booth is never automatic).
   window.agcmApplyTheme is the single place that writes these attributes; js/site.js reuses it. */
(function () {
  var root = document.documentElement;
  var THEME_COLORS = { light: '#3730a3', dark: '#070913', booth: '#000000' };
  root.classList.add('js');

  function systemTheme() {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
    catch (e) { return 'light'; }
  }

  function apply(mode) {
    if (mode !== 'dark' && mode !== 'booth') mode = 'light';
    root.setAttribute('data-theme', mode === 'light' ? 'light' : 'dark');
    if (mode === 'booth') root.setAttribute('data-tone', 'booth');
    else root.removeAttribute('data-tone');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[mode]);
    return mode;
  }

  var saved = null;
  try { saved = localStorage.getItem('agcm_theme'); } catch (e) { /* storage blocked: follow the system */ }
  if (saved !== 'light' && saved !== 'dark' && saved !== 'booth') saved = null;

  window.agcmSystemTheme = systemTheme;
  window.agcmApplyTheme = apply;
  apply(saved || systemTheme());
})();
