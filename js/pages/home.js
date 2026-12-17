/* =========================================================
   AGCM – KNUST Technical Department  |  js/pages/home.js  (index.html)
   • Hero signal path: stagebox → FOH console → outputs, with every figure read from the department rig
     (data/hardware.js → data/rigs/agcm-default.js), so the public page always matches the rig the crew
     uses. Hardware faults are deliberately never shown on the public site.
   • What We Do: the four pillars become a WAI-ARIA tab set (arrows / Home / End). Without JavaScript the
     tab strip stays hidden and all four panels read as a list.
   • Dunamis Pod: the Spotify player is created only when the visitor asks for it, so a visit never
     loads Spotify's scripts by default. The direct "Open on Spotify" link always works.
   • Event setup request: turns the form into a pre-filled email (mailto:) or copies it as text, with an
     inline message and aria-invalid on each missing required field. CSP form-action 'self' would block a
     form posting to mailto:, so the form never submits; the email address comes from data/site.js.
   • Leadership & Contact: core heads from data/content/leadership.js as a divider list. Rows use the
     CSS scroll-linked .reveal (css/styles.css), not the JS reveal.
   ========================================================= */
import '../site.js';
import { $, $$, html, escapeHTML, assetURL, toast, copyText } from '../core.js';
import { SITE } from '../../data/site.js';
import { DEFAULT_RIG, RIG } from '../../data/hardware.js';
import { LEADERSHIP_YEAR, LEADERS } from '../../data/content/leadership.js';

const mailtoHref = (subject, body = '') =>
  `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`;

const SPOTIFY_EMBED = 'https://open.spotify.com/embed/show/7yP4q9iGgVjvg5EUyvI6Ou?utm_source=generator';

/* ── Hero signal path + venues (rig data only, never faults) ── */
function renderSignalPath() {
  const R = DEFAULT_RIG;
  const set = (key, text) => { const el = $(`[data-rig="${key}"]`); if (el && text) el.textContent = text; };
  const n = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

  set('venue', R.venues.primary ? `Home venue · ${R.venues.primary}` : '');
  set('stagebox', `${R.stagebox.brand} ${R.stagebox.spec}`);
  set('stagebox-meta', `${n(R.stagebox.inputCount, 'stage input')} · ${n(R.stagebox.outputPorts.length, 'return')}`);
  set('console', R.console.full);
  set('console-meta', `${n(R.console.channelCount, 'channel')} · ${n(R.buses.length, 'mix')} · ${n(R.dcas.length, 'DCA')}`);

  const outs = $('[data-rig="outputs"]');
  if (outs) {
    // "Front Fills / IEMs (Depending on event/service)" → "Front Fills / IEMs": the card has room for names only.
    outs.innerHTML = String(html`${R.outputs.map(o => html`<li><span class="sp-port">${o.port}</span><span>${String(o.name).replace(/\s*\(.*\)\s*$/, '')}</span></li>`)}`);
  }

  const specs = $('[data-rig="specs"]');
  if (specs) {
    const rec = R.recording || {};
    const rate = rec.sampleRateHz ? `${rec.bitDepth ? rec.bitDepth + '-bit / ' : ''}${rec.sampleRateHz / 1000} kHz` : '';
    const rows = [
      { label: 'Inputs', value: String(R.console.channelCount) },
      { label: 'Output mixes', value: String(R.buses.length) },
      { label: 'Capture', value: rate },
      { label: 'Venues', value: String(R.venues.list.length) }
    ].filter(r => r.value);
    specs.innerHTML = String(html`${rows.map(r => html`<div><dt>${r.label}</dt><dd class="num">${r.value}</dd></div>`)}`);
  }

  const venues = $('[data-render="venues"]');
  if (venues && Array.isArray(RIG.venues) && RIG.venues.length) {
    venues.innerHTML = String(html`${RIG.venues.map(v => html`<li class="chip">${v}</li>`)}`);
  }
}

/* ── What We Do: pillar tabs (automatic activation, roving tabindex) ── */
function initPillarTabs() {
  const list = $('.pillar-tabs');
  if (!list) return;
  const tabs = $$('[role="tab"]', list);
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  if (panels.some(p => !p)) return;
  panels.forEach((p, i) => {
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', tabs[i].id);
    p.tabIndex = 0;
  });
  const select = (i, focus) => {
    tabs.forEach((t, j) => {
      const on = i === j;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      panels[j].hidden = !on;
    });
    if (focus) tabs[i].focus();
  };
  list.addEventListener('click', e => {
    const t = e.target.closest('[role="tab"]');
    if (t) select(tabs.indexOf(t), false);
  });
  list.addEventListener('keydown', e => {
    const i = tabs.indexOf(e.target.closest('[role="tab"]'));
    if (i < 0) return;
    const last = tabs.length - 1;
    const next = { ArrowRight: i === last ? 0 : i + 1, ArrowDown: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, ArrowUp: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(next, true);
  });
  list.hidden = false;
  document.querySelector('.pillars')?.classList.add('is-tabbed');
  select(0, false);
}

/* ── Dunamis Pod: click to load the Spotify player ── */
function initPodPlayer() {
  const btn = $('[data-action="load-pod"]');
  const stage = $('[data-render="pod-stage"]');
  if (!btn || !stage) return;
  btn.hidden = false;
  btn.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.className = 'spotify-embed';
    frame.src = SPOTIFY_EMBED;
    frame.title = 'Dunamis Pod AGCM KNUST on Spotify';
    frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    stage.replaceChildren(frame);
    stage.classList.add('is-loaded');
    btn.remove();
    frame.focus();
  }, { once: true });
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
    if (otherInput) {
      otherInput.required = !!isOther;
      if (!isOther) clearError(otherInput);
    }
  };
  venueSel?.addEventListener('change', syncOther);

  // Earliest selectable date is today (local time).
  const date = $('#rq-date');
  if (date) {
    const d = new Date();
    date.min = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  fields.disabled = false; // enabled only when this script runs (see index.html)

  const val = name => String(form.elements[name]?.value ?? '').trim();
  const setStatus = msg => { if (status) status.textContent = msg; };

  /* Inline errors: one message per invalid field, tied to it by aria-describedby. */
  function messageFor(el) {
    const label = form.querySelector(`label[for="${el.id}"]`)?.firstChild?.textContent.trim() || 'This field';
    if (el.validity.valueMissing) return `${label} is required.`;
    if (el.validity.rangeUnderflow && el.type === 'date') return 'Choose today or a later date.';
    if (el.validity.rangeUnderflow || el.validity.rangeOverflow) return `Enter a number from ${el.min} to ${el.max}.`;
    return el.validationMessage || `Check ${label.toLowerCase()}.`;
  }
  function showError(el) {
    const id = `${el.id}-err`;
    let msg = document.getElementById(id);
    if (!msg) {
      msg = document.createElement('p');
      msg.id = id;
      msg.className = 'field-err';
      el.closest('.field')?.append(msg);
    }
    msg.textContent = messageFor(el);
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-describedby', id);
  }
  function clearError(el) {
    if (!el) return;
    document.getElementById(`${el.id}-err`)?.remove();
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
  }
  syncOther();
  form.addEventListener('input', e => { if (e.target.matches('[aria-invalid="true"]') && e.target.checkValidity()) clearError(e.target); });
  form.addEventListener('change', e => { if (e.target.matches('[aria-invalid="true"]') && e.target.checkValidity()) clearError(e.target); });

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
    const controls = $$('input, select, textarea', form).filter(el => el.willValidate);
    controls.forEach(clearError);
    const bad = controls.filter(el => !el.checkValidity());
    if (!bad.length) return true;
    bad.forEach(showError);
    bad[0].focus();
    setStatus(`Please fix ${bad.length} field${bad.length === 1 ? '' : 's'} marked above.`);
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
    if (await copyText(`${subject}\n\n${body}`)) {
      toast('Request copied');
      setStatus(`Copied. Paste it into an email to ${SITE.contactEmail} or a WhatsApp message to the leadership.`);
    } else {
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

  // Without JavaScript the button falls back to the request form; with it, it opens an enquiry email.
  const contact = $('#contact-leadership');
  if (contact) contact.href = mailtoHref(`${SITE.departmentName} - Enquiry`);

  const list = $('[data-render="leaders"]');
  if (!list) return;
  list.innerHTML = String(html`${LEADERS.map(p => {
    const ini = initials(p.name);
    const avatar = p.photo
      ? html`<img src="${assetURL(p.photo)}" width="48" height="48" loading="lazy" decoding="async" alt="" data-initials="${ini}">`
      : html`<span class="leader-av__initials">${ini}</span>`;
    return html`
      <li class="leader-row reveal">
        <span class="leader-av" aria-hidden="true">${avatar}</span>
        <span class="leader-info">
          <span class="leader-name">${p.name}</span>
          <span class="leader-role">${p.portfolio}</span>
        </span>
        <span class="leader-group">${p.group}</span>
      </li>`;
  })}`);
  $$('.leader-av img', list).forEach(img => {
    img.addEventListener('error', () => {
      img.parentNode.innerHTML = `<span class="leader-av__initials">${escapeHTML(img.dataset.initials || 'AG')}</span>`;
    }, { once: true });
  });
}

renderSignalPath();
initPillarTabs();
initPodPlayer();
initSetupRequest();
renderLeadership();
