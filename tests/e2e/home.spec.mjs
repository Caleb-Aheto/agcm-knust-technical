/* Public home page. */
import { test, expect, axeFindings, sidewaysOverflow, PHONE, PORTAL } from './fixtures.mjs';

for (const theme of ['light', 'dark', 'booth']) {
  test.describe(`${theme} theme`, () => {
    test.use({ theme });
    test('home page loads cleanly with no serious axe findings', async ({ page }) => {
      await page.goto('/', { waitUntil: 'load' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
      if (theme === 'booth') await expect(page.locator('html')).toHaveAttribute('data-tone', 'booth');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('footer.foot')).toBeVisible();
      expect(await axeFindings(page, { impacts: ['serious', 'critical'] })).toEqual([]);
    });
  });
}

test('the hero says what the crew does, with no rig details', async ({ page }) => {
  await page.goto('/');
  const card = page.getByRole('complementary', { name: 'How we serve' });
  await expect(card.getByRole('heading', { level: 3 })).toHaveText(['In the room', 'Beyond the hall', 'Across campus']);
  await expect(page.locator('.hero')).not.toContainText(/audiolink|console|stagebox|signal path|mix(es)?\b|DCA|\d/i);
  expect(await page.locator('[data-render="venues"] .chip').count()).toBeGreaterThan(1);
});

test('leadership shows the Technical Head and Vice Technical Head only', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#leadership .leader-role')).toHaveText(['Technical Head', 'Vice Technical Head']);
  await expect(page.locator('#leadership')).not.toContainText(/console/i);
});

for (const [name, path] of Object.entries({ home: '/', portal: PORTAL })) {
  test(`the logo is a decorative part of the Home link (${name})`, async ({ page }) => {
    await page.goto(path);
    const link = page.getByRole('banner').getByRole('link', { name: 'AGCM - KNUST Technical Department', exact: true });
    await expect(link).toHaveAttribute('href', '/');
    await expect(link.locator('svg.logo-mark')).toHaveAttribute('aria-hidden', 'true');
    await expect(link.locator('svg.logo-mark')).toHaveAttribute('focusable', 'false');
    await expect(page.locator('#lm')).toHaveCount(0);
  });
}

/* The suite runs with reduced motion (playwright.config.mjs). These turn it on. */
const REVEAL = '[data-reveal]';
const hiddenItems = page => page.locator(REVEAL).evaluateAll(els => els.filter(el => getComputedStyle(el).opacity !== '1').map(el => el.className));
const hiddenOnScreenOrAbove = page => page.locator(REVEAL).evaluateAll(els =>
  els.filter(el => el.classList.contains('rv') && !el.classList.contains('in') && el.getBoundingClientRect().top < innerHeight).map(el => el.className));

test.describe('scroll reveal, motion on', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('only items below the window start hidden, and scrolling shows every one', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await expect.poll(async () => (await hiddenItems(page)).length).toBeGreaterThan(0);
    expect(await hiddenOnScreenOrAbove(page)).toEqual([]);
    for (const el of await page.locator(REVEAL).all()) {
      await el.evaluate(n => n.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await expect(el).toHaveCSS('opacity', '1');
    }
    await expect(page.locator('.rv')).toHaveCount(0);
  });

  test('jumping to the end leaves nothing hidden on the way', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('.rv').first()).toBeAttached();
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect.poll(() => hiddenItems(page)).toEqual([]);
  });

  test('a tall item on a phone appears as soon as its edge does', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/', { waitUntil: 'load' });
    const form = page.locator('#setup-request');
    await expect(form).toHaveClass(/\brv\b/);
    await form.evaluate(n => scrollTo({ top: n.getBoundingClientRect().top + scrollY - innerHeight + 30, behavior: 'instant' }));
    await expect(form).toHaveCSS('opacity', '1');
  });

  for (const id of ['request', 'leadership']) {
    test(`a deep link to #${id} never hides the target or anything above it`, async ({ page }) => {
      // Record every element that gets .rv, from before any page script runs.
      await page.addInitScript(() => {
        window.__hidden = [];
        new MutationObserver(ms => ms.forEach(m => { if (m.target.classList?.contains('rv')) window.__hidden.push(m.target); }))
          .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
      });
      await page.goto(`/#${id}`, { waitUntil: 'load' });
      await expect(page.locator(`#${id}`)).toBeInViewport();
      await page.waitForTimeout(300);
      const wrong = await page.evaluate(target => {
        const end = document.getElementById(target);
        return window.__hidden.filter(el => end.contains(el) || el.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING).map(el => el.className);
      }, id);
      expect(wrong).toEqual([]);
    });
  }

  test('the progress line hangs below the header and stays at the top when the header hides', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    const line = () => page.locator('.topnav').evaluate(nav => {
      const s = getComputedStyle(nav, '::after');
      return { content: s.content, height: s.height, bottom: s.bottom, clicks: s.pointerEvents, scale: new DOMMatrix(s.transform).a, navBottom: Math.round(nav.getBoundingClientRect().bottom) };
    });
    expect(await line()).toMatchObject({ content: '""', height: '2px', bottom: '-3px', clicks: 'none', scale: 0 });
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await expect(page.locator('.topnav')).toHaveClass(/\bis-scrolled\b/);
    await expect.poll(async () => (await line()).navBottom).toBe(0);
    expect((await line()).scale).toBeCloseTo(1, 1);
  });
});

test('reduced motion: nothing is hidden and there is no progress line', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  await expect(page.locator('.leader-card')).toHaveCount(2);
  await page.waitForTimeout(200);
  await expect(page.locator('.rv')).toHaveCount(0);
  expect(await hiddenItems(page)).toEqual([]);
  expect(await page.locator('.topnav').evaluate(nav => getComputedStyle(nav, '::after').content)).toBe('none');
});

test.describe('home.js blocked, motion on', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' }, expectedProblem: /ERR_FAILED.*\/js\/pages\/home\.js/ });
  test('every section still shows', async ({ page }) => {
    let blocked = 0;
    await page.route('**/js/pages/home.js', route => { blocked++; return route.abort(); });
    await page.goto('/', { waitUntil: 'load' });
    expect(blocked).toBeGreaterThan(0);
    await expect(page.locator('.pillar-panel')).toHaveCount(4);
    for (const panel of await page.locator('.pillar-panel').all()) await expect(panel).toBeVisible();
    await expect(page.locator('.serve__item')).toHaveCount(3);
    expect(await hiddenItems(page)).toEqual([]);
  });
});

test.describe('phone', () => {
  test.use({ viewport: PHONE });
  test('home page has no sideways overflow at 375px', async ({ page }) => {
    await page.goto('/', { waitUntil: 'load' });
    await expect(page.locator('footer.foot')).toBeVisible();
    expect(await sidewaysOverflow(page)).toEqual([]);
  });
});

test.describe('theme switch', () => {
  test.use({ theme: null });
  test('a picked theme is applied and kept after a reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('radio', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Dark theme' })).toHaveAttribute('aria-checked', 'true');
  });
});
