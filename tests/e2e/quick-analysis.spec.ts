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

test('moves blocks by dragging and by keyboard and remembers the order', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 30 }));
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  await expect(page.locator('[data-move]')).toHaveCount(0);
  await page.locator('[data-quick-choose]').click();

  const grip = (id: string) => page.locator(`[data-move="${id}"]`);
  const hold = async (id: string) => {
    const box = (await grip(id).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
  };
  await hold('setter');
  await page.locator('[data-block="hitting"]').hover({ force: true });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await shown(page)).toEqual(['hitting', 'serving', 'setter', 'reception', 'history']);

  await hold('setter');
  await page.locator('[data-block="hitting"]').hover({ force: true });
  await page.mouse.up();
  expect(await shown(page)).toEqual(['setter', 'hitting', 'serving', 'reception', 'history']);

  await grip('setter').press('ArrowRight');
  await expect(grip('setter')).toBeFocused();
  const moved = ['hitting', 'setter', 'serving', 'reception', 'history'];
  expect(await shown(page)).toEqual(moved);

  await page.reload();
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  expect(await shown(page)).toEqual(moved);

  // Phone: the first block reaches the end of the list because the page scrolls along.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-quick-choose]').click();
  await grip('hitting').scrollIntoViewIfNeeded();
  await hold('hitting');
  await page.mouse.move(195, 838, { steps: 5 });
  await expect(page.locator('[data-block="history"]')).toBeInViewport({ ratio: 0.9 });
  await page.locator('[data-block="history"]').hover({ force: true });
  await page.mouse.up();
  expect(await shown(page)).toEqual(['setter', 'serving', 'reception', 'history', 'hitting']);
});

test('back in the analysis leads one screen back', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 30 }));
  await resume(page);
  const back = page.locator('[data-screen-back]');
  await expect(back).toHaveCount(0); // during a set Undo is the way back
  await page.locator('[data-nav="quick"]').click();
  await page.getByRole('button', { name: 'Reception: open detail' }).click();
  await back.click();
  await expect(page.locator('[data-nav="quick"]')).toHaveAttribute('aria-current', 'page');
  await back.click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');

  await page.getByRole('button', { name: /Our timeout/ }).click();
  await page.locator('[data-timeout-sheet] [data-nav="detail"]').click();
  await back.click();
  await expect(page.locator('[data-timeout-sheet]')).toBeVisible();
  await back.click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
});
