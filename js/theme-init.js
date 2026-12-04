/* AGCM-KNUST — first-paint bootstrap.
   Loaded synchronously in <head> (no defer/async) on every page so the saved theme
   applies before first paint (no light/dark flash). Kept as an external file so the
   Content-Security-Policy can use script-src 'self' with no 'unsafe-inline'. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  try {
    root.dataset.theme = localStorage.getItem('agcm_theme') === 'dark' ? 'dark' : 'light';
  } catch (e) { /* storage blocked: keep the light default */ }

  // Promote the non-blocking Google Fonts stylesheet (loaded as media="print") once the DOM is ready.
  document.addEventListener('DOMContentLoaded', function () {
    var gf = document.getElementById('gfont-css');
    if (gf) gf.media = 'all';
  });
})();
