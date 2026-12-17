/* =========================================================
   AGCM – KNUST Technical Department  |  js/layout.js
   Shared site header (brand, primary nav, theme switch) and footer, rendered from ONE template.
   Every page ships empty shells: <header class="topnav" data-layout="header"> and
   <footer class="foot" data-layout="footer">. css/styles.css reserves their min-height (desktop
   and the 2-row mobile header), so filling them causes no layout shift. A <noscript> nav inside the
   header shell keeps the links usable without JavaScript.
   The portal's steady top bar is <body data-steady-nav>, read by js/site.js; nothing here changes it.
   ========================================================= */
import { html, icon } from './core.js';
import { APP_VERSION } from './version.js';
import { PORTAL_PATH } from '../data/modules.js';
import { SITE } from '../data/site.js';

// Two-part site: the public department page and the crew's portal. Leadership and the setup
// request are sections of the home page (/#leadership, /#request), not separate pages.
export const NAV_LINKS = Object.freeze([
  { href: '/', slug: 'index', icon: 'house', label: 'Home' },
  { href: PORTAL_PATH, slug: 'foh-portal', icon: 'audio-lines', label: 'Crew Portal' }
]);

const THEME_SEGMENTS = [
  { mode: 'light', icon: 'sun', icoClass: 'theme-ico-sun', label: 'Light', aria: 'Light theme' },
  { mode: 'dark', icon: 'moon', icoClass: 'theme-ico-moon', label: 'Dark', aria: 'Dark theme' },
  { mode: 'booth', icon: 'contrast', icoClass: 'theme-ico-booth', label: 'Booth',
    aria: 'Booth theme (dim, low-glare for a dark FOH desk)', title: 'Booth: dim, low-glare for a dark FOH desk' }
];

export const CONTACT_EMAIL = SITE.contactEmail;

/* Which primary link is current? Supports .html and clean URLs. A 404 at any other path matches none
   (so a 404 under /tools/ does not light up "Crew Portal"). */
export function activeSlug(pathname) {
  if (/\/tools\/foh-portal(\.html)?$/.test(pathname)) return 'foh-portal';
  const last = pathname.replace(/\/$/, '').split('/').pop() || 'index';
  const slug = last.replace(/\.html$/, '');
  return NAV_LINKS.some(l => l.slug === slug) ? slug : null;
}

export function headerHTML(pathname) {
  const current = activeSlug(pathname);
  return html`
  <div class="tn-brand">
    <button type="button" class="logo-btn" id="logo" aria-label="View AGCM-KNUST Technical Department logo larger">
      <picture><source srcset="/assets/logo-88.webp" type="image/webp"><img src="/assets/logo-88.png" width="44" height="38" alt="AGCM-KNUST Technical Department logo"></picture>
    </button>
    <a href="/" class="tn-home-link">
      <span class="brand-title">AGCM - KNUST</span>
      <span class="brand-sub">Technical Department</span>
    </a>
  </div>
  <nav class="tn-tabs" aria-label="Primary Navigation">
    ${NAV_LINKS.map(l => {
      const on = l.slug === current;
      return html`<a class="nav-pill${on ? ' active' : ''}" href="${l.href}"${on ? html` aria-current="page"` : ''}>${icon(l.icon)}<span>${l.label}</span></a>`;
    })}
  </nav>
  <div class="tn-r"><div class="theme-switch" role="radiogroup" aria-label="Colour theme">${THEME_SEGMENTS.map(s =>
    html`<button type="button" class="theme-seg theme-seg-${s.mode}" role="radio" aria-checked="false" data-theme-target="${s.mode}" aria-label="${s.aria}"${s.title ? html` title="${s.title}"` : ''}>${icon(s.icon, s.icoClass)}<span>${s.label}</span></button>`
  )}</div></div>`;
}

export function footerHTML() {
  return html`
  <span class="foot-brand"><picture><source srcset="/assets/logo-88.webp" type="image/webp"><img class="foot-crest" src="/assets/logo-88.png" width="44" height="38" alt="" loading="lazy" decoding="async"></picture><span>AGCM - KNUST Technical Department • Live Sound, Multitrack Recording, Mastering &amp; Venue Operations</span></span>
  <span class="foot-r"><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a><span class="foot-ver" title="Site version">v${APP_VERSION}</span></span>`;
}

/* Fill the shells. Idempotent: a shell is filled once and then marked. */
export function renderLayout(doc = document) {
  const pathname = doc.defaultView ? doc.defaultView.location.pathname : '/';
  const header = doc.querySelector('[data-layout="header"]');
  if (header && !header.hasAttribute('data-rendered')) {
    header.innerHTML = String(headerHTML(pathname));
    header.setAttribute('data-rendered', '');
  }
  const footer = doc.querySelector('[data-layout="footer"]');
  if (footer && !footer.hasAttribute('data-rendered')) {
    footer.innerHTML = String(footerHTML());
    footer.setAttribute('data-rendered', '');
  }
}
