/* index.html — the "Department Modules" cards are rendered from data/modules.js (the same registry as
   the portal's rail and mobile module bar), so labels and icons can never drift apart. */
import '../site.js';
import { $, $$, html, icon, attachReveal } from '../core.js';
import { PORTAL_MODULES, PORTAL_PATH } from '../../data/modules.js';

const grid = $('[data-render="portal-modules"]');
if (grid) {
  grid.innerHTML = String(html`${PORTAL_MODULES.map(m => html`
    <a class="module m-${m.tone} rv" href="${PORTAL_PATH}#${m.id}">
      <div class="module-icon" aria-hidden="true">${icon(m.icon)}</div>
      <div class="kicker${m.tone === 'blue' ? '' : ' ' + m.tone}">${m.kicker}</div>
      <h3>${m.title}</h3>
      <p>${m.desc}</p>
    </a>`)}`);
  const count = $('[data-render="portal-module-count"]');
  if (count) count.textContent = String(PORTAL_MODULES.length);
  attachReveal($$('.module.rv', grid));
}
