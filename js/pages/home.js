/* =========================================================
   AGCM – KNUST Technical Department  |  js/pages/home.js  (index.html)
   • Showcase: rig figures and venues come from data/hardware.js, so the public page always matches
     the rig the crew uses. Hardware faults are deliberately never shown on the public site.
   • Event setup request: turns the form into a pre-filled email (mailto:) or copies it as text.
     CSP form-action 'self' would block a form posting to mailto:, so the form never submits; the
     email address comes from data/site.js.
   • Leadership & Contact: core heads from data/content/leadership.js.
   ========================================================= */
import '../site.js';
import { $, $$, html, escapeHTML, assetURL, attachReveal, toast } from '../core.js';
import { SITE } from '../../data/site.js';
import { RIG, CONSOLE_OUTPUTS } from '../../data/hardware.js';
import { LEADERSHIP_YEAR, LEADERS } from '../../data/content/leadership.js';

const mailtoHref = (subject, body = '') =>
  `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;

/* ── Showcase: rig figures + venues ── */
function renderShowcase() {
  const stats = $('[data-render="rig-stats"]');
  if (stats) {
    const tiles = [
      { value: String(RIG.channelCount), label: 'Console input channels' },
      { value: String(CONSOLE_OUTPUTS.length), label: 'Output mixes: mains, subs, delays, monitors' },
      { value: RIG.snakeSpec, label: `${RIG.snakeBrand} stage snake` },
      { value: String(RIG.venues.length), label: 'Campus venues served' }
    ].filter(t => t.value && t.value !== 'undefined');
    stats.innerHTML = String(html`${tiles.map(t => html`
      <div class="stat-tile"><dt>${t.label}</dt><dd>${t.value}</dd></div>`)}`);
  }
  const venues = $('[data-render="venues"]');
  if (venues && Array.isArray(RIG.venues) && RIG.venues.length) {
    venues.innerHTML = String(html`${RIG.venues.map(v => html`<li class="chip">${v}</li>`)}`);
  }
}

/* ── Event setup request ── */
function initSetupRequest() {
  const form = $('#setup-request');
  const fields = $('#setup-request-fields');
  if (!form || !fields) return;

  const venueSel = $('#rq-venue');
  const otherField = $('#rq-venue-other-field');
  const otherInput = $('#rq-venue-other');
  const status = $('#rq-status');

  // Venue options from the rig's venue list; "Other" stays last.
  if (venueSel && Array.isArray(RIG.venues)) {
    const other = venueSel.querySelector('option[value="__other"]');
    RIG.venues.forEach(v => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      venueSel.insertBefore(o, other);
    });
  }
  const syncOther = () => {
    const isOther = venueSel && venueSel.value === '__other';
    if (otherField) otherField.hidden = !isOther;
    if (otherInput) otherInput.required = !!isOther;
  };
  venueSel?.addEventListener('change', syncOther);
  syncOther();

  // Earliest selectable date is today (local time).
  const date = $('#rq-date');
  if (date) {
    const d = new Date();
    date.min = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  fields.disabled = false; // enabled only when this script runs (see index.html)

  const val = name => String(form.elements[name]?.value ?? '').trim();
  const setStatus = msg => { if (status) status.textContent = msg; };

  function buildRequest() {
    const venue = val('venue') === '__other' ? val('venueOther') : val('venue');
    const lines = [
      ['Name', val('name')],
      ['Phone / WhatsApp', val('phone')],
      ['Ministry or group', val('group')],
      ['Event', val('event')],
      ['Date', val('date')],
      ['Start time', val('time')],
      ['Venue', venue],
      ['Setup needed', val('setup')],
      ['Expected mics / instruments', val('inputs')]
    ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    const notes = val('notes');
    const body = `Hello ${SITE.departmentName},\n\nI would like to request sound support for an event.\n\n${lines.join('\n')}${notes ? `\n\nNotes:\n${notes}` : ''}\n\nThank you.`;
    const subject = `${SITE.setupRequestSubject}: ${val('event')}${val('date') ? ` (${val('date')})` : ''}`;
    return { subject, body };
  }

  function valid() {
    if (form.checkValidity()) return true;
    form.reportValidity();
    setStatus('Please fill in the required fields marked *.');
    return false;
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!valid()) return;
    const { subject, body } = buildRequest();
    window.location.href = mailtoHref(subject, body);
    setStatus(`Your email app should open with the request addressed to ${SITE.contactEmail}. If nothing happens, use Copy Request Text and send it by email or WhatsApp.`);
  });

  $('#rq-copy')?.addEventListener('click', async () => {
    if (!valid()) return;
    const { subject, body } = buildRequest();
    const text = `${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(text);
      toast('Request copied');
      setStatus(`Copied. Paste it into an email to ${SITE.contactEmail} or a WhatsApp message to the leadership.`);
    } catch (err) {
      setStatus('Copying is blocked in this browser. Please use Compose Request Email instead.');
    }
  });
}

/* ── Leadership & Contact ── */
const initials = fullName => {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0] ? parts[0].slice(0, 2) : 'AG').toUpperCase();
};

function renderLeadership() {
  const year = $('[data-render="leadership-year"]');
  if (year && LEADERSHIP_YEAR) year.textContent = LEADERSHIP_YEAR;

  const contact = $('#contact-leadership');
  if (contact) contact.href = mailtoHref(`${SITE.departmentName} - Enquiry`);

  const grid = $('[data-render="leaders"]');
  if (!grid) return;
  grid.innerHTML = String(html`${LEADERS.map(p => {
    const ini = initials(p.name);
    const avatar = p.photo
      ? html`<img src="${assetURL(p.photo)}" width="56" height="56" loading="lazy" decoding="async" alt="" data-initials="${ini}">`
      : html`<span class="leader-av__initials">${ini}</span>`;
    return html`
      <article class="leader-card rv">
        <div class="leader-av" aria-hidden="true">${avatar}</div>
        <div class="leader-info">
          <h3 class="leader-name">${p.name}</h3>
          <span class="leader-role">${p.portfolio}</span>
          <span class="leader-group">${p.group}</span>
        </div>
      </article>`;
  })}`);
  $$('.leader-av img', grid).forEach(img => {
    img.addEventListener('error', () => {
      img.parentNode.innerHTML = `<span class="leader-av__initials">${escapeHTML(img.dataset.initials || 'AG')}</span>`;
    }, { once: true });
  });
  attachReveal($$('.leader-card.rv', grid));
}

renderShowcase();
initSetupRequest();
renderLeadership();
