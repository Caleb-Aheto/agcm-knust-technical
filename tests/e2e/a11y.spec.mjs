/* axe WCAG A / AA scan of every Crew Portal tool in every theme, on a desktop and a phone. */
import { test, expect, openPortal, goToTool, openSubtab, openRigEditor, axeFindings, sidewaysOverflow, PHONE, DESKTOP } from './fixtures.mjs';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const TOOLS = ['planner', 'patch', 'channels', 'checklist', 'recording', 'gear'];
const SUBTABS = ['ref-audio', 'ref-masking', 'ref-calculators', 'ref-strategies'];
const EDITOR_TABS = ['console', 'channels', 'buses', 'dcas', 'crew', 'templates'];

/* Every screen of the portal, in two groups so that they run in parallel. Each runs check(name) per screen. */
const SCREENS = {
  tools: async (page, check) => {
    await openPortal(page);
    for (const tool of TOOLS) { await goToTool(page, tool); await check(tool); }
    for (const id of SUBTABS) { await openSubtab(page, id); await check(id); }
  },
  'rig editor and confirm dialog': async (page, check) => {
    await openPortal(page);
    await openRigEditor(page);
    for (const id of EDITOR_TABS) {
      await page.locator(`#re-tab-${id}`).click();
      await expect(page.locator('#re-panel')).toHaveAttribute('aria-labelledby', `re-tab-${id}`);
      await check(`rig editor: ${id}`);
    }
    await goToTool(page, 'planner');
    await page.locator('[data-action="remove-cue"]').first().click();
    await expect(page.locator('#modal-confirm')).toBeVisible();
    await check('confirm dialog');
  }
};

for (const theme of ['light', 'dark', 'booth']) {
  for (const [device, viewport] of Object.entries({ desktop: DESKTOP, phone: PHONE })) {
    test.describe(`${theme}, ${device}`, () => {
      test.use({ theme, viewport });
      for (const [group, eachScreen] of Object.entries(SCREENS)) {
        test(`${group}: no WCAG A / AA findings`, async ({ page }) => {
          const found = [];
          await eachScreen(page, async name => {
            (await axeFindings(page, { tags: TAGS })).forEach(f => found.push(`${name}: ${f}`));
          });
          expect(found).toEqual([]);
        });
      }
    });
  }
}

test.describe('phone', () => {
  test.use({ viewport: PHONE });
  for (const [group, eachScreen] of Object.entries(SCREENS)) {
    test(`${group}: no sideways overflow at 375px`, async ({ page }) => {
      const found = [];
      await eachScreen(page, async name => (await sidewaysOverflow(page)).forEach(f => found.push(`${name}: ${f}`)));
      expect(found).toEqual([]);
    });
  }
});

test.describe('privacy screen', () => {
  test.use({ unlocked: false });
  test('has no WCAG A / AA findings', async ({ page }) => {
    await page.goto('/tools/foh-portal.html');
    await expect(page.locator('#portal-auth-gate')).toBeVisible();
    expect(await axeFindings(page, { tags: TAGS })).toEqual([]);
  });
});
