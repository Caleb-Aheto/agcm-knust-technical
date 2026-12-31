/* Public home page. */
import { test, expect, axeFindings, sidewaysOverflow, PHONE } from './fixtures.mjs';

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} theme`, () => {
    test.use({ theme });
    test('home page loads cleanly with no serious axe findings', async ({ page }) => {
      await page.goto('/', { waitUntil: 'load' });
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('footer.foot')).toBeVisible();
      expect(await axeFindings(page, { impacts: ['serious', 'critical'] })).toEqual([]);
    });
  });
}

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
