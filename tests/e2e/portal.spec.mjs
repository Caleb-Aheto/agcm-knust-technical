/* Crew Portal regressions from PR 1A (data safety), PR 1B (two tabs) and PR 2 (keyboard and focus). */
import { test, expect, openPortal, goToTool, openRigEditor, storedState, PORTAL, PHONE, DESKTOP } from './fixtures.mjs';

const planIn = (doc, id) => doc.eventsList.find(e => e.id === id);

test('the sidebar heading reads "Workspace Tools", without a count', async ({ page }) => {
  await openPortal(page);
  await expect(page.locator('.portal-rail-head .kicker')).toHaveText('Workspace Tools');
});

test.describe('privacy screen', () => {
  test.use({ unlocked: false });
  test('hides the workspace, and neither Esc nor a wrong code lifts it', async ({ page }) => {
    await page.goto(PORTAL);
    const gate = page.locator('#portal-auth-gate');
    await expect(gate).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(gate).toBeVisible();
    await page.locator('#portal-gate-input').fill('not the screen code');
    await page.keyboard.press('Enter');
    await expect(page.locator('#portal-gate-error')).toContainText('did not match');
    await expect(page.locator('body')).toHaveClass(/portal-locked/);
  });
});

test('recording guide names the channels of the active rig', async ({ page }) => {
  await openPortal(page, 'recording');
  const { lead, bv4 } = await page.evaluate(async () => {
    const { DEFAULT_RIG } = await import('/data/hardware.js');
    const ch = id => DEFAULT_RIG.channels.find(c => c.id === id).ch;
    return { lead: ch('lead-vocal'), bv4: ch('bv4') };
  });
  await expect(page.locator('#rec-capture')).toContainText(`Verify Ch ${lead} (LV) and Ch ${bv4} (BV 4) show distinct waveforms`);
  expect(await page.locator('main').textContent()).not.toMatch(/\{(ch|port|rig|dca|fault):/);
});

test('a failed save raises the alert, and the backup still holds the unsaved edit', async ({ page }) => {
  await openPortal(page);
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    window.storageFull = true;
    Storage.prototype.setItem = function (key, value) {
      if (window.storageFull && this === localStorage) throw new DOMException('Storage is full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
    navigator.clipboard.writeText = async text => { window.copied = text; };
  });
  const alert = page.locator('#save-alert');
  await expect(alert).toBeHidden();

  await page.locator('#ev-notes').fill('Typed while storage was full');
  await expect(alert).toBeVisible();
  await expect(page.locator('#planner-save-label')).toHaveText('Not saved');
  await alert.getByRole('button', { name: 'Backup JSON' }).click();
  await expect.poll(() => page.evaluate(() => window.copied)).toBeTruthy();
  const backup = JSON.parse(await page.evaluate(() => window.copied));
  expect(planIn(backup, 'ev_sunday').notes).toBe('Typed while storage was full');

  // Space again: the next save of any field also writes the edit that failed.
  await page.evaluate(() => { window.storageFull = false; });
  await page.locator('#ev-time').fill('Call: 07:00 AM');
  await expect(alert).toBeHidden();
  await expect(page.locator('#planner-save-label')).toHaveText('Auto-saved per event');
  expect(planIn(await storedState(page), 'ev_sunday')).toMatchObject({ notes: 'Typed while storage was full', time: 'Call: 07:00 AM' });
});

test('typing a tempo is left alone, and a blank field goes back to the last tempo', async ({ page }) => {
  await openPortal(page, 'ref-calculators');
  const bpm = page.locator('#calc-bpm');
  await bpm.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('120');
  await expect(bpm).toHaveValue('120');
  await expect(page.locator('#bpm-quarter')).toHaveText('500 ms');
  await page.keyboard.press('Tab');
  await expect(bpm).toHaveValue('120');

  await bpm.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await expect(bpm).toHaveValue('');
  await page.keyboard.press('Tab');
  await expect(bpm).toHaveValue('120');
});

for (const [device, viewport] of Object.entries({ desktop: DESKTOP, phone: PHONE })) {
  test.describe(device, () => {
    test.use({ viewport });
    test('the confirm dialog is centred, Esc cancels it and the button confirms', async ({ page }) => {
      await openPortal(page);
      const removeButtons = page.locator('[data-action="remove-cue"]');
      const dialog = page.locator('#modal-confirm');
      const before = await removeButtons.count();

      await removeButtons.first().click();
      await expect(dialog).toBeVisible();
      const box = await dialog.boundingBox();
      expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(2);
      expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(2);
      await expect(page.locator('#modal-confirm-cancel')).toBeFocused();

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(removeButtons).toHaveCount(before);
      await expect(removeButtons.first()).toBeFocused();

      await removeButtons.first().click();
      await page.locator('#modal-confirm-ok').click();
      await expect(dialog).toBeHidden();
      await expect(removeButtons).toHaveCount(before - 1);
    });
  });
}

test.describe('two tabs', () => {
  /* Tab B has its field focused before tab A saves, so B still shows the older copy when it saves. */
  async function openTwoTabs(context, focusInB) {
    const a = await context.newPage();
    const b = await context.newPage();
    await openPortal(a);
    await openPortal(b);
    await b.locator(focusInB).focus();
    return { a, b };
  }
  const savedIn = (page, field) => expect.poll(async () => planIn(await storedState(page), 'ev_sunday')[field]);

  test('edits to different fields are both kept, without a notice', async ({ context }) => {
    const { a, b } = await openTwoTabs(context, '#ev-time');
    await a.locator('#ev-notes').fill('Notes from tab A');
    await savedIn(b, 'notes').toBe('Notes from tab A');
    await b.locator('#ev-time').fill('Time from tab B');
    await savedIn(a, 'time').toBe('Time from tab B');

    expect(planIn(await storedState(a), 'ev_sunday')).toMatchObject({ notes: 'Notes from tab A', time: 'Time from tab B' });
    await a.locator('#ev-notes').blur();
    await expect(a.locator('#ev-time')).toHaveValue('Time from tab B');
    await b.locator('#ev-time').blur();
    await expect(b.locator('#ev-notes')).toHaveValue('Notes from tab A');
    await expect(a.locator('#merge-notice')).toBeEmpty();
    await expect(b.locator('#merge-notice')).toBeEmpty();
  });

  test('the same field changed in both tabs keeps the last save and says so', async ({ context }) => {
    const { a, b } = await openTwoTabs(context, '#ev-name');
    await a.locator('#ev-name').fill('Name from tab A');
    await savedIn(b, 'name').toBe('Name from tab A');
    await b.locator('#ev-name').fill('Name from tab B');

    const notice = b.locator('#merge-notice');
    await expect(notice).toContainText('Also changed in another tab');
    await expect(notice).toContainText('Plan name (Name from tab B)');
    await savedIn(a, 'name').toBe('Name from tab B');
    await notice.getByRole('button', { name: 'Dismiss' }).click();
    await expect(notice).toBeEmpty();
  });

  test('soundcheck ticks belong to the plan open in each tab', async ({ context }) => {
    const { a, b } = await openTwoTabs(context, '#event-selector');
    await b.locator('#event-selector').selectOption('ev_midweek');
    await goToTool(a, 'checklist');
    await goToTool(b, 'checklist');
    await expect(a.locator('#checklist-plan-name')).toHaveText('Sunday Main Service');
    await expect(b.locator('#checklist-plan-name')).toHaveText('Midweek Word & Worship');

    const boxes = page => page.locator('#checklist-phases-container input[type="checkbox"]');
    await boxes(a).nth(0).check();
    await expect(a.locator('#checklist-progress-text')).toContainText(/^1 \//);
    await expect.poll(async () => Object.keys((await storedState(b)).planChecks || {})).toEqual(['ev_sunday']);
    await expect(b.locator('#checklist-progress-text')).toContainText(/^0 \//);
    await boxes(b).nth(1).check();
    await expect(b.locator('#checklist-progress-text')).toContainText(/^1 \//);

    await expect.poll(async () => Object.keys((await storedState(a)).planChecks).sort()).toEqual(['ev_midweek', 'ev_sunday']);
    await expect(boxes(a).nth(0)).toBeChecked();
    await expect(boxes(a).nth(1)).not.toBeChecked();
  });
});

test('Rig Editor tabs follow the arrow keys, Home and End', async ({ page }) => {
  await openPortal(page);
  await openRigEditor(page);
  const isOpen = async id => {
    await expect(page.locator(`#re-tab-${id}`)).toBeFocused();
    await expect(page.locator(`#re-tab-${id}`)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#re-panel')).toHaveAttribute('aria-labelledby', `re-tab-${id}`);
    await expect(page.locator('.re-tabs [role="tab"][tabindex="0"]')).toHaveCount(1);
  };
  await page.locator('#re-tab-console').focus();
  for (const [key, id] of [['ArrowRight', 'channels'], ['ArrowLeft', 'console'], ['ArrowLeft', 'templates'], ['ArrowRight', 'console'], ['End', 'templates'], ['Home', 'console']]) {
    await page.keyboard.press(key);
    await isOpen(id);
  }
});

for (const theme of ['light', 'dark', 'booth']) {
  test.describe(`${theme} theme`, () => {
    test.use({ theme });
    test('sliders show the 2px keyboard focus ring', async ({ page }) => {
      await openPortal(page);
      for (const [screen, id] of [['channels', 'slider-hpf'], ['channels', 'slider-b1'], ['recording', 'slider-mast-drive'], ['ref-calculators', 'slider-bpm']]) {
        await page.evaluate(hash => { location.hash = hash; }, screen);
        const slider = page.locator(`#${id}`);
        await expect(slider).toBeVisible();
        await slider.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(slider).toBeFocused();
        await expect(slider).toHaveCSS('outline-style', 'solid');
        await expect(slider).toHaveCSS('outline-width', '2px');
        await expect(slider).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)');
      }
    });
  });
}

test('keyboard focus stays on the control after a soundcheck or cue redraw', async ({ page }) => {
  await openPortal(page, 'checklist');
  const step = page.locator('#checklist-phases-container input[type="checkbox"]').nth(2);
  await step.focus();
  await page.keyboard.press('Space');
  await expect(step).toBeChecked();
  await expect(step).toBeFocused();

  await goToTool(page, 'planner');
  const cue = page.locator('[data-action="cycle-cue"]').nth(1);
  const status = await cue.textContent();
  await cue.focus();
  await page.keyboard.press('Enter');
  await expect(cue).not.toHaveText(status);
  await expect(cue).toBeFocused();
});
