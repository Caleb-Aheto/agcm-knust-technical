/* executives.html — 15 officers grouped by team (no rank numbers, no public admin controls). */
import '../site.js';
import { $, $$, escapeHTML, assetURL, attachReveal } from '../core.js';
import { EXEC_YEAR, EXECS } from '../../data/content/executives.js';

const exg = $('#ex-grid');
if (exg) {
  const yearBadge = $('#exec-year-badge');
  if (yearBadge && EXEC_YEAR) yearBadge.textContent = EXEC_YEAR;

  const getInitials = fullName => {
    const parts = String(fullName || '').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (parts[0] ? parts[0].slice(0, 2) : 'EX').toUpperCase();
  };

  let currentGroup = '';
  let out = '';
  EXECS.forEach(ex => {
    const grp = ex.group || 'Department Leadership';
    if (grp !== currentGroup) {
      currentGroup = grp;
      out += `<h2 class="grp">${escapeHTML(grp)}</h2>`;
    }
    const nameEsc = escapeHTML(ex.name);
    const portEsc = escapeHTML(ex.portfolio || 'Executive Officer');
    const initialsEsc = escapeHTML(getInitials(ex.name));
    const avHtml = ex.photo
      ? `<img src="${escapeHTML(assetURL(ex.photo))}" width="56" height="56" loading="lazy" decoding="async" alt="${nameEsc}" data-initials="${initialsEsc}">`
      : `<span class="ex-av-initials" aria-hidden="true">${initialsEsc}</span>`;
    out += `
      <article class="ex-card rv">
        <div class="ex-av" title="${nameEsc} (${portEsc})">${avHtml}</div>
        <div class="ex-info">
          <h3 class="ex-name">${nameEsc}</h3>
          <span class="ex-port-badge">${portEsc}</span>
        </div>
      </article>`;
  });
  exg.innerHTML = out;
  $$('.ex-av img', exg).forEach(img => {
    img.addEventListener('error', () => {
      const init = img.getAttribute('data-initials') || 'EX';
      img.parentNode.innerHTML = `<span class="ex-av-initials" aria-hidden="true">${escapeHTML(init)}</span>`;
    }, { once: true });
  });
  attachReveal($$('.ex-card.rv', exg));
}
