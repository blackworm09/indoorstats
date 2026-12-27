import type { Page } from '@playwright/test';
import { point } from '../fixtures/game';
import { syntheticMatch } from '../fixtures/syntheticMatch';
import { expect, liveMatch, openApp, resume, test } from './fixtures';

const blocks = (page: Page) =>
  page
    .locator('[data-pause] [data-block]')
    .evaluateAll((list) => list.map((block) => block.getAttribute('data-block')));

async function fitsEverySize(page: Page) {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [820, 1180],
    [1194, 834],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const cut = await page
      .locator('[data-pause] header, [data-pause] [data-block]')
      .evaluateAll((list) => list.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    expect(cut).toEqual([]);
  }
}

for (const scouted of [true, false]) {
  test(`timeout and set break open their sheet ${scouted ? 'with' : 'without'} opponent scouting`, async ({
    isolatedPage: page,
  }) => {
    await openApp(page, syntheticMatch({ scouted, points: 115 }), 'de');
    await resume(page);

    await page.getByRole('button', { name: 'Eigene Auszeit' }).click();
    await expect(page.locator('[data-pause="timeout"]')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Auszeit' })).toBeFocused();
    await expect(page.locator('[data-nav="home"]')).toHaveCount(0);
    expect(await blocks(page)).toEqual(
      scouted ? ['hitting', 'setter', 'serving', 'reception'] : ['hitting', 'reception', 'serving', 'rotations'],
    );
    await fitsEverySize(page);
    await page.getByRole('button', { name: 'Zurück zu Live' }).click();
    await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');

    await page.locator('[data-manual-end-set]').click();
    await page.getByRole('dialog').getByRole('button').last().click();
    await expect(page.locator('[data-pause="setBreak"]')).toBeVisible();
    expect(await blocks(page)).toEqual(
      scouted
        ? ['hitting', 'serving', 'setter', 'reception', 'theirs', 'rotations', 'history']
        : ['hitting', 'serving', 'reception', 'rotations', 'points', 'history'],
    );
    await fitsEverySize(page);
    await page.getByRole('button', { name: 'Zurück zu Live' }).click();
    await expect(page.locator('[data-own-lineup], [data-set-preparation]')).toBeVisible();
  });
}

test('the timeout sheet leads to quick and detail and does not come back', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 30 }));
  await resume(page);
  await page.getByRole('button', { name: 'Their timeout' }).click();
  await page.locator('[data-pause]').getByRole('button', { name: 'Quick', exact: true }).click();
  await expect(page.locator('[data-pause]')).toHaveCount(0);
  await expect(page.locator('[data-nav="quick"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('[data-nav="track"]').click();

  await page.getByRole('button', { name: 'Their timeout' }).click();
  await page.getByRole('button', { name: 'Reception: open detail' }).click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('[data-nav="home"]').click();
  await page.locator('[data-resume-btn]').click();
  await expect(page.locator('[data-pause]')).toHaveCount(0);
});

test('the end of the match opens detail without a set break sheet', async ({ isolatedPage: page }) => {
  const state = liveMatch();
  const sets = [1, 2, 3].flatMap((set) => Array.from({ length: 25 }, (_, i) => point(`s${set}-${i}`, 'own', set)));
  state.events = sets;
  state.setHistory = [1, 2].map(() => ({ own: 25, opponent: 0 }));
  state.sets = { own: 2, opponent: 0 };
  state.lineups = { 1: state.lineups[1], 2: state.lineups[1], 3: state.lineups[1] };
  state.resume = { ...state.resume!, set: 3 };
  await openApp(page, state);
  await resume(page);
  await page.locator('[data-set-end-confirm]').click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-pause]')).toHaveCount(0);
});
