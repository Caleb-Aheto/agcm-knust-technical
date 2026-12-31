/* Shared fixtures and helpers.
   Every test fails if any page in it logs a console error, throws, or makes a failed or third-party request.
   Options: test.use({ theme: 'light' | 'dark' | 'booth' | null, unlocked: boolean, expectedProblem: RegExp | null }).
   expectedProblem is for a test that breaks something on purpose: matching problems do not fail it. */
import fs from 'node:fs';
import { test as base, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export { expect };
export const PORTAL = '/tools/foh-portal.html';
export const PHONE = { width: 375, height: 812 };
export const DESKTOP = { width: 1280, height: 900 };

/* The privacy screen is not access control: its hash is public in data/site.js. The tests start with an
   unlocked session built from that hash, so no passcode is needed here and the portal code is unchanged. */
const siteConfig = fs.readFileSync(new URL('../../data/site.js', import.meta.url), 'utf8');
const gateHash = (siteConfig.match(/passcodeHash:\s*"([0-9a-f]{64})"/) || [])[1];
if (!gateHash) throw new Error('data/site.js: passcodeHash not found');

export const test = base.extend({
  theme: ['light', { option: true }],
  unlocked: [true, { option: true }],
  expectedProblem: [null, { option: true }],
  context: async ({ context, baseURL, theme, unlocked, expectedProblem }, use) => {
    const problems = [];
    const origin = new URL(baseURL).origin;
    await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== origin, route => {
      problems.push(`third-party request: ${route.request().url()}`);
      return route.abort();
    });
    context.on('console', msg => { if (msg.type() === 'error') problems.push(`console error: ${msg.text()} (${msg.location().url})`); });
    context.on('weberror', e => problems.push(`page error: ${e.error().stack || e.error()}`));
    context.on('response', r => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
    await context.addInitScript(({ theme, gate }) => {
      if (location.protocol !== 'http:') return; // about:blank has no storage
      if (theme && !localStorage.getItem('agcm_theme')) localStorage.setItem('agcm_theme', theme);
      if (gate) localStorage.setItem('agcm_portal_auth_v1', gate);
    }, { theme, gate: unlocked ? JSON.stringify({ hash: gateHash, exp: Date.now() + 3_600_000 }) : null });
    await use(context);
    const unexpected = problems.filter(p => !expectedProblem || !expectedProblem.test(p));
    expect(unexpected, 'console errors, page errors and bad requests').toEqual([]);
  }
});

/* Open the portal on a tool or a section (#ref-calculators). */
export async function openPortal(page, tool = 'planner') {
  await page.goto(`${PORTAL}#${tool}`);
  await expect(page.locator('section.active-view, .active-view').first()).toBeVisible();
}
export async function goToTool(page, tool) {
  await page.evaluate(id => { location.hash = id; }, tool);
  await expect(page.locator(`#view-${tool}`)).toHaveClass(/active-view/);
}
export async function openSubtab(page, id) {
  await page.evaluate(hash => { location.hash = hash; }, id);
  await expect(page.locator(`#subtab-${id}`)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(`#${id}`)).toBeVisible();
}
/* The built-in rig is read-only: the Rig Editor opens on a copy of it. */
export async function openRigEditor(page) {
  await goToTool(page, 'patch');
  await page.getByRole('button', { name: 'Duplicate to Customize' }).click();
  await expect(page.locator('#re-tab-console')).toBeVisible();
}
export const storedState = page => page.evaluate(() => JSON.parse(localStorage.getItem('agcm_portal_state')));

/* axe-core results as short readable lines. */
export async function axeFindings(page, { tags, impacts }) {
  // A fading toast has no fixed contrast: wait until it is gone instead of excluding it.
  await expect(page.locator('#toast')).not.toHaveClass(/\bon\b/);
  let axe = new AxeBuilder({ page }).options({ resultTypes: ['violations'] }); // passes are not reported: faster
  if (tags) axe = axe.withTags(tags);
  const { violations } = await axe.analyze();
  return violations.filter(v => !impacts || impacts.includes(v.impact)).flatMap(v => v.nodes.map(n =>
    `[${v.impact}] ${v.id}: ${n.target.join(' ')} - ${(n.failureSummary || v.help).split('\n').slice(1).join(' ').trim()}`));
}

/* Visible elements that stick out of the window sideways. The page and the portal workspace use
   overflow-x: clip, which hides a spill from scrollWidth, so element edges are measured instead. Content
   inside a box that scrolls or hides its own overflow (tables, tab strips, ellipsis text) is fine. */
export const sidewaysOverflow = page => page.evaluate(() => {
  const width = document.documentElement.clientWidth;
  const contained = el => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) return true;
    }
    return false;
  };
  const out = [...document.body.querySelectorAll('*')].filter(el => {
    if (el.closest('svg') !== null && el.tagName !== 'svg') return false;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && (r.right > width + 1 || r.left < -1) && !contained(el);
  }).map(el => {
    const r = el.getBoundingClientRect();
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${el.getAttribute('class') || ''} spans ${Math.round(r.left)}..${Math.round(r.right)} of ${width}`;
  });
  if (document.documentElement.scrollWidth > width) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${width}`);
  return out;
});
