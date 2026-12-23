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
