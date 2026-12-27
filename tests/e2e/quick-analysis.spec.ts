import { syntheticMatch } from '../fixtures/syntheticMatch';
import { expect, openApp, resume, test } from './fixtures';

const shown = (page: import('@playwright/test').Page) =>
  page.locator('[data-block]').evaluateAll((blocks) => blocks.map((block) => block.getAttribute('data-block')));

for (const scouted of [true, false]) {
  test(`quick blocks ${scouted ? 'with' : 'without'} opponent scouting fit every size`, async ({
    isolatedPage: page,
  }) => {
    await openApp(page, syntheticMatch({ scouted, points: 115 }), 'de');
    await resume(page);
    await page.locator('[data-nav="quick"]').click();
    expect(await shown(page)).toEqual(
      scouted
        ? ['hitting', 'serving', 'setter', 'reception', 'history']
        : ['hitting', 'serving', 'reception', 'rotations', 'history'],
    );
    await expect(page.locator('[data-hint="# +"]')).toHaveCount(scouted ? 1 : 0);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [820, 1180],
      [1024, 768],
      [1194, 834],
    ]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const cut = await page
        .locator('[data-block]')
        .evaluateAll((blocks) =>
          blocks.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.getAttribute('data-block')),
        );
      expect(cut).toEqual([]);
    }
  });
}

test('shows and hides blocks, remembers the choice and opens detail', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 30 }));
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  const choose = page.locator('[data-quick-choose]');
  const option = (name: string) => page.locator('[data-quick-choices]').getByRole('button', { name, exact: true });
  await choose.click();
  await expect(choose).toHaveAttribute('aria-expanded', 'true');
  await option('Hitting efficiency').click();
  await expect(option('Hitting efficiency')).toHaveAttribute('aria-pressed', 'false');
  await option('Their attack').click();
  await choose.click();
  expect(await shown(page)).toEqual(['serving', 'setter', 'reception', 'history', 'theirs']);

  await page.reload();
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  expect(await shown(page)).toEqual(['serving', 'setter', 'reception', 'history', 'theirs']);

  await page.getByRole('button', { name: 'Reception: open detail' }).click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
});
