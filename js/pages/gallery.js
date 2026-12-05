/* gallery.html — ARCHIVED (redirected to / by vercel.json, not precached; see data/content/gallery.js).
   Category filter + lightbox on clickable photos. */
import { openModalImage } from '../site.js';
import { $, $$, escapeHTML, icon, assetURL, attachReveal, prefersReducedMotion } from '../core.js';
import { GALLERY_ITEMS } from '../../data/content/gallery.js';

const galGrid = $('#gal-grid');
if (galGrid) {
  const calm = prefersReducedMotion();
  let activeCat = 'ALL';
  const filterWrap = $('#gal-filters');
  const cats = ['ALL', 'FOH & Console', 'Campus Venues', 'Ministry & Events', 'Crew & Setup'];

  const buildGalleryPlaceholderSVG = it => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#1e1b4b"/>
            <stop offset="55%" stop-color="#312e81"/>
            <stop offset="100%" stop-color="#4338ca"/>
          </linearGradient>
        </defs>
        <rect width="960" height="540" rx="28" fill="url(#bg)"/>
        <g stroke="#f59e0b" stroke-width="6" stroke-linecap="round" opacity="0.85">
          <line x1="380" y1="220" x2="380" y2="180"/><line x1="405" y1="220" x2="405" y2="145"/>
          <line x1="430" y1="220" x2="430" y2="165"/><line x1="455" y1="220" x2="455" y2="120"/>
          <line x1="480" y1="220" x2="480" y2="100"/><line x1="505" y1="220" x2="505" y2="135"/>
          <line x1="530" y1="220" x2="530" y2="160"/><line x1="555" y1="220" x2="555" y2="150"/>
          <line x1="580" y1="220" x2="580" y2="185"/>
        </g>
        <text x="480" y="295" text-anchor="middle" fill="#fde68a" font-family="Inter, sans-serif" font-size="20" font-weight="800">${escapeHTML(it.venue.toUpperCase())}</text>
        <text x="480" y="345" text-anchor="middle" fill="#ffffff" font-family="Inter, sans-serif" font-size="30" font-weight="800">${escapeHTML(it.title)}</text>
        <text x="480" y="395" text-anchor="middle" fill="#cbd5e1" font-family="Inter, sans-serif" font-size="17" font-weight="600">AGCM - KNUST Technical Department • ${escapeHTML(it.cat)}</text>
      </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };

  const renderGallery = () => {
    if (filterWrap) {
      filterWrap.innerHTML = cats.map(c =>
        `<button type="button" class="ch-btn${c === activeCat ? ' active' : ''}" aria-pressed="${c === activeCat}" data-cat="${escapeHTML(c)}">
          ${c === 'ALL' ? 'All Categories' : escapeHTML(c)}
        </button>`
      ).join('');
      $$('button', filterWrap).forEach(b => b.onclick = () => {
        activeCat = b.dataset.cat;
        renderGallery();
        // The buttons are re-rendered: keep keyboard focus on the one just pressed.
        const again = $$('button', filterWrap).find(x => x.dataset.cat === activeCat);
        if (again) again.focus();
      });
    }

    const items = GALLERY_ITEMS.filter(x => activeCat === 'ALL' || x.cat === activeCat);
    const playlist = items.map(it => ({
      src: it.photo ? assetURL(it.photo) : buildGalleryPlaceholderSVG(it),
      title: `${it.title} (${it.venue})`,
      alt: it.title
    }));

    galGrid.innerHTML = items.map((it, idx) => {
      const titleEsc = escapeHTML(it.title);
      const venueEsc = escapeHTML(it.venue);
      const descEsc  = escapeHTML(it.desc);
      const catEsc   = escapeHTML(it.cat);
      const hasPhoto = Boolean(it.photo);
      return `
        <article class="gal-card has-photo rv" tabindex="0" role="button" aria-label="View in lightbox: ${titleEsc}" data-idx="${idx}">
          <div class="gal-thumb">
            ${hasPhoto
              ? `<img src="${escapeHTML(assetURL(it.photo))}" width="640" height="360" loading="lazy" decoding="async" alt="${titleEsc}">`
              : `<div class="gal-placeholder-art">
                   <span class="gal-icon" aria-hidden="true">${icon(it.icon)}</span>
                   <div class="gal-eq-bars" aria-hidden="true">
                     <i style="height:45%"></i><i style="height:80%"></i><i style="height:60%"></i><i style="height:100%"></i><i style="height:70%"></i><i style="height:90%"></i><i style="height:50%"></i>
                   </div>
                   <span class="gal-venue-pill">${venueEsc}</span>
                 </div>`}
            <span class="gal-tag">${catEsc}</span>
          </div>
          <div class="gal-body">
            <div class="kicker">${venueEsc}</div>
            <h2>${titleEsc}</h2>
            <p class="sm text-sec">${descEsc}</p>
          </div>
        </article>`;
    }).join('');

    $$('.gal-card', galGrid).forEach(card => {
      const idx = parseInt(card.dataset.idx || '0', 10);
      const openCard = () => openModalImage(playlist[idx].src, playlist[idx].alt, playlist, idx);
      card.onclick = openCard;
      card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCard(); } };
    });

    if (!calm) {
      galGrid.classList.remove('tab-anim');
      void galGrid.offsetWidth;
      galGrid.classList.add('tab-anim');
    }
    attachReveal($$('.gal-card.rv', galGrid));
  };
  renderGallery();
}
