import type { Page } from '@playwright/test';
import type { GameState } from '../../src/types';
import { syntheticMatch } from '../fixtures/syntheticMatch';
import { expect, openApp, resume, savedMatch, test } from './fixtures';

const position = (page: Page, number: number) => page.locator(`[data-lineup-pos="${number}"]`);
const tab = (page: Page, id: string) => page.locator(`[data-break-tab="${id}"]`);
const side = (page: Page, team: 'own' | 'opponent') => page.locator(`[data-break-side="${team}"]`);
const lineup = (page: Page) => page.locator('[data-lineup-pos]').allInnerTexts();

async function endSet(page: Page, scouted: boolean, lang: 'en' | 'de' = 'en', oppRoster?: GameState['oppRoster']) {
  const state = { ...syntheticMatch({ scouted, points: 115 }), ...(oppRoster ? { oppRoster } : {}) };
  state.players.push({ id: 'Gia', name: 'Gia', number: '15', role: 'opposite' });
  state.players.push({ id: 'Hana', name: 'Hana', number: '8', role: 'libero' });
  await openApp(page, state, lang);
  await resume(page);
  await page.locator('[data-manual-end-set]').click();
  await page.getByRole('dialog').getByRole('button').last().click();
  await expect(page.locator('[data-set-break="break"]')).toBeVisible();
}

test('our lineup first, then the team talk, then theirs when they step on court', async ({ isolatedPage: page }) => {
  await endSet(page, true);
  const start = page.locator('[data-start-set]');
  await expect(start).toBeDisabled();
  await tab(page, 'lineup').click();

  // Someone new comes in, two starters trade places, everyone moves one position.
  await position(page, 4).click();
  await page.locator('[data-lineup-player-card]').filter({ hasText: 'Gia' }).click();
  await expect(page.locator('[data-lineup-picker]')).toHaveCount(0);
  await position(page, 2).click();
  await page.locator('[data-lineup-player-card]').filter({ hasText: 'Edda' }).click();
  await expect(position(page, 4)).toContainText('Gia');
  await expect(position(page, 5)).toContainText('Bea');
  await page.locator('[data-lineup-rotate="1"]').click();
  await expect(page.locator('[data-lineup-rotation]')).toHaveText('R6');

  // The libero follows the two middles.
  await page.locator('[data-lineup-libero]').click();
  await page.locator('[data-lineup-player-card]').filter({ hasText: 'Hana' }).click();
  await expect(page.locator('[data-libero-replaced]')).toHaveCount(2);
  await page.locator('[data-lineup-libero]').click();
  const ours = await lineup(page);

  // Nothing is lost before it is confirmed.
  for (const id of ['break', 'quick', 'detail', 'lineup']) await tab(page, id).click();
  expect(await lineup(page)).toEqual(ours);
  await page.locator('[data-lineup-confirm]').click();
  await expect(side(page, 'opponent')).toHaveAttribute('aria-pressed', 'true');
  await expect(side(page, 'own')).toContainText('✓');
  const saved = await savedMatch(page);
  expect(saved.lineups[4]).toMatchObject({
    positions: ['Edda', 'Cleo', 'Gia', 'Bea', 'Fay', 'Ada'],
    liberoId: 'Hana',
  });
  expect(saved.lineups[4].liberoReplaces.sort()).toEqual(['Cleo', 'Fay']);

  // Team talk. Coming back leads straight to them.
  for (const id of ['break', 'quick', 'detail', 'break', 'lineup']) await tab(page, id).click();
  await expect(side(page, 'opponent')).toHaveAttribute('aria-pressed', 'true');
  await expect(start).toBeDisabled();

  // Same six one rotation further, one number we have not seen before.
  await position(page, 4).click();
  await page.locator('[data-lineup-rotate="1"]').click();
  await expect(page.locator('[data-lineup-picker]')).toHaveCount(0);
  await expect(page.locator('[data-lineup-rotation]')).toHaveText('R6');
  await position(page, 3).click();
  await page.locator('[data-lineup-new]').click();
  for (const key of ['1', '7', 'ok']) await page.locator(`[data-key="${key}"]`).click();
  await expect(position(page, 3)).toContainText('#17');
  await page.locator('[data-lineup-confirm]').click();
  await expect(page.locator('[data-lineup-confirm]')).toHaveCount(0);
  await expect(start).toBeEnabled();

  // A change after confirming has to be confirmed again.
  await page.locator('[data-lineup-rotate="-1"]').click();
  await expect(start).toBeDisabled();
  await page.locator('[data-lineup-rotate="1"]').click();
  await expect(start).toBeEnabled();
  await start.click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
  expect((await savedMatch(page)).oppLineups?.[4]?.nums).toEqual(['16', '5', '17', '11', '2', '10']);
});

test('a new number joins the opponent roster', async ({ isolatedPage: page }) => {
  const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'outside', 'libero'] as const;
  const roster = ['10', '16', '5', '13', '11', '2', '8', '4'].map((number, i) => ({
    id: `opp-${number}`,
    number,
    name: '',
    role: roles[i],
  }));
  await endSet(page, true, 'en', roster);
  await tab(page, 'lineup').click();
  await page.locator('[data-lineup-confirm]').click();
  await position(page, 4).click();
  await page.locator('[data-lineup-new]').click();
  for (const key of ['1', '7', 'ok']) await page.locator(`[data-key="${key}"]`).click();
  await page.locator('[data-lineup-libero]').click();
  await page.locator('[data-lineup-player-card]').filter({ hasText: '#4' }).click();
  await page.locator('[data-lineup-confirm]').click();
  await expect(page.locator('[data-start-set]')).toBeEnabled();
  const saved = await savedMatch(page);
  expect(saved.oppRoster).toHaveLength(9);
  expect(saved.oppRoster!.at(-1)).toMatchObject({ number: '17', role: 'opposite' });
  expect(saved.oppLineups![4]).toMatchObject({
    nums: ['10', '16', '5', '17', '11', '2'],
    libero: { mode: 'one', rec: '4', replaces: [2, 5] },
  });
  expect(saved.oppLineups![3]).toEqual(syntheticMatch({ scouted: true, points: 115 }).oppLineups![3]);
});

test('without scouting one tap on their setter is enough', async ({ isolatedPage: page }) => {
  await endSet(page, false);
  await tab(page, 'lineup').click();
  await page.locator('[data-lineup-confirm]').click();
  const setter = page.locator('[data-setter-start]');
  await expect(setter).toContainText('Choose a setter starting position');
  await expect(page.locator('[data-start-set]')).toBeDisabled();
  await page.locator('[data-setter-pos="4"]').click();
  await expect(setter).toContainText('R4');
  await page.locator('[data-setter-pos="2"]').click();
  await expect(setter).toContainText('R2');
  expect((await savedMatch(page)).oppStartRotations).toEqual({ 4: 2 });
  await page.locator('[data-start-set]').click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
});

test('a reload keeps the confirmed lineup, clear all starts from an empty court', async ({ isolatedPage: page }) => {
  await endSet(page, true);
  await tab(page, 'lineup').click();
  await page.locator('[data-lineup-confirm]').click();
  await page.reload();
  await page.locator('[data-resume-btn]').click();
  await expect(page.locator('[data-set-break]')).toBeVisible();
  await tab(page, 'lineup').click();
  await expect(side(page, 'own')).toContainText('✓');
  await side(page, 'own').click();
  await page.locator('[data-lineup-rotate="1"]').click();
  await page.locator('[data-lineup-clear-all]').click();
  await expect(page.locator('[data-lineup-confirm]')).toBeDisabled();
  for (const name of ['Ada', 'Bea', 'Cleo', 'Dora', 'Edda', 'Fay'])
    await page.locator('[data-lineup-player-card]').filter({ hasText: name }).click();
  await expect(side(page, 'own')).toContainText('✓'); // the same lineup as confirmed
  await page.locator('[data-team-roster]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

for (const scouted of [true, false]) {
  test(`the set break fits every size ${scouted ? 'with' : 'without'} opponent scouting`, async ({
    isolatedPage: page,
  }) => {
    await endSet(page, scouted, 'de');
    const fits = async () => {
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [844, 390],
        [820, 1180],
        [1194, 834],
      ]) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (width >= 820)
          expect((await page.locator('[data-set-break] > header').boundingBox())!.height).toBeLessThan(64);
        const cut = await page
          .locator('[data-set-break] > header, [data-lineup-team], [data-setter-start], [data-block]')
          .evaluateAll((list) => list.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
        expect(cut).toEqual([]);
      }
    };
    await fits();
    await tab(page, 'lineup').click();
    await fits();
    await position(page, 4).click();
    await fits();
    await page.locator('[data-lineup-confirm]').click();
    await fits();
    if (scouted) await page.locator('[data-lineup-confirm]').click();
    else await page.locator('[data-setter-pos="1"]').click();
    await expect(page.locator('[data-start-set]')).toBeEnabled();
    await fits();
  });
}
