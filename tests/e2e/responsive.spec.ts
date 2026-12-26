import { test, expect, startedMatch, openApp, resume, expectScore } from './fixtures';

test.use({ hasTouch: true });

for (const [width, height] of [
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
]) {
  test('touch navigation and team sheet at ' + width + 'x' + height, async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page, startedMatch());
    await resume(page);
    await expectScore(page, 1, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const team = page.locator('[data-open-team="own"]');
    const target = await team.boundingBox();
    expect(target?.height).toBeGreaterThanOrEqual(44);
    expect(target?.width).toBeGreaterThanOrEqual(44);
    await team.tap();
    const sheet = page.locator('[data-live-team="own"]');
    await expect(sheet).toBeVisible();
    await page.setViewportSize({ width: height, height: width });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Close' }).tap();
    await expect(sheet).toBeHidden();
    await expectScore(page, 1, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(height);
    await page.locator('[data-nav="home"]').tap();
    await expect(page.locator('[data-resume-btn]')).toBeVisible();
  });
}
