import { syntheticMatch } from '../fixtures/syntheticMatch';
import { test, expect, startedMatch, openApp, resume } from './fixtures';

test.use({ timezoneId: 'UTC', locale: 'en-US', deviceScaleFactor: 1, reducedMotion: 'reduce' });

test('home at desktop viewport @visual', async ({ isolatedPage: page }) => {
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await openApp(page, startedMatch());
  await expect(page).toHaveScreenshot('home.png');
});

test('live at tablet viewport @visual', async ({ isolatedPage: page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await openApp(page, startedMatch());
  await resume(page);
  await expect(page).toHaveScreenshot('live-tablet.png');
});

test('team sheet at phone viewport @visual', async ({ isolatedPage: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await openApp(page, startedMatch());
  await resume(page);
  await page.locator('[data-open-team="own"]').click();
  await expect(page.locator('[data-live-team="own"]')).toBeVisible();
  await expect(page).toHaveScreenshot('team-sheet-phone.png');
});

test('detail analysis at desktop viewport @visual', async ({ isolatedPage: page }) => {
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
  await openApp(page, startedMatch());
  await resume(page);
  await page.locator('[data-nav="detail"]').click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveScreenshot('detail.png');
});

for (const { name, width, height, tab } of [
  { name: 'quick-phone', width: 390, height: 844, tab: 'quick' },
  { name: 'set-break-landscape', width: 844, height: 390, tab: 'break' },
  { name: 'lineup-tablet', width: 1024, height: 768, tab: 'lineup' },
  { name: 'set-start-phone', width: 320, height: 568, tab: 'start' },
]) {
  test(name + ' @visual', async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date('2026-01-01T12:00:00Z'));
    await openApp(page, syntheticMatch({ scouted: true, points: 115 }), 'de');
    await resume(page);
    if (tab === 'quick') {
      await page.locator('[data-nav="quick"]').click();
      await expect(page.locator('[data-quick-blocks]')).toBeVisible();
    } else {
      await page.locator('[data-manual-end-set]').click();
      await page.getByRole('dialog').getByRole('button').last().click();
      await expect(page.locator('[data-pause="setBreak"]')).toBeVisible();
      if (tab === 'lineup' || tab === 'start') {
        await page.locator('[data-break-tab="lineup"]').click();
        await expect(page.locator('[data-lineup-team="own"]')).toBeVisible();
      }
      if (tab === 'start') {
        await page.locator('[data-lineup-confirm]').click();
        await expect(page.locator('[data-lineup-team="opponent"]')).toBeVisible();
        await page.locator('[data-lineup-confirm]').click();
        await expect(page.locator('[data-start-set]')).toBeEnabled();
      }
    }
    await expect(page).toHaveScreenshot(name + '.png');
  });
}
