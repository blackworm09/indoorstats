import type { Page } from '@playwright/test';
import type { GameState } from '../../src/types';
import { syntheticMatch } from '../fixtures/syntheticMatch';
import { reachSetEnd, expect, openApp, resume, savedMatch, test } from './fixtures';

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
  await reachSetEnd(page);
  await page.getByRole('dialog').getByRole('button').last().click();
  await expect(page.locator('[data-set-break="break"]')).toBeVisible();
}

test('our lineup first, then the team talk, then theirs when they step on court', async ({ isolatedPage: page }) => {
  await endSet(page, true);
  const start = page.locator('[data-start-set]');
  await expect(start).toHaveCount(0);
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
  await page.locator('[data-lineup-rotate="-1"]').click();
  await expect(page.locator('[data-lineup-libero-panel]')).toBeVisible();
  await expect(page.locator('[data-libero-replaced]')).toHaveCount(2);
  await page.locator('[data-lineup-rotate="1"]').click();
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
  await expect(start).toHaveCount(0);

  // Same six one rotation further, one number we have not seen before.
  await position(page, 4).click();
  await page.locator('[data-lineup-rotate="1"]').click();
  await expect(page.locator('[data-lineup-picker]')).toContainText('P3');
  await expect(position(page, 3)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-lineup-rotation]')).toHaveText('R6');
  await page.locator('[data-lineup-new]').click();
  await page.locator('[data-key="1"]').click();
  await page.locator('[data-lineup-rotate="-1"]').click();
  await expect(position(page, 4)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-lineup-rotate="1"]').click();
  for (const key of ['7', 'ok']) await page.locator(`[data-key="${key}"]`).click();
  await expect(position(page, 3)).toContainText('#17');
  await page.locator('[data-lineup-confirm]').click();
  await expect(page.locator('[data-lineup-confirm]')).toHaveCount(0);
  await expect(start).toBeEnabled();

  // A change after confirming has to be confirmed again.
  await page.locator('[data-lineup-rotate="-1"]').click();
  await expect(start).toHaveCount(0);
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

test('without scouting their rotation is optional and sits next to our sheet', async ({ isolatedPage: page }) => {
  await endSet(page, false);
  await tab(page, 'lineup').click();
  await page.locator('[data-lineup-confirm]').click();
  const rotation = page.locator('[data-opponent-rotation]');
  await expect(rotation.locator('[data-sheet-position="1"]')).toContainText('1');
  await expect(rotation.getByRole('button', { name: 'Unknown' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-start-set]')).toBeEnabled();
  await rotation.getByRole('button', { name: 'R4' }).click();
  await expect(side(page, 'opponent')).toContainText('✓');
  expect((await savedMatch(page)).oppStartRotations).toEqual({ 4: 4 });
  await rotation.getByRole('button', { name: 'Change lineup' }).click();
  await expect(page.locator('[data-lineup-team="own"]')).toBeVisible();
  await page.locator('[data-start-set]').click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
});

test('back always leads one screen back', async ({ isolatedPage: page }) => {
  await endSet(page, true);
  const back = page.locator('[data-screen-back]');
  const at = (id: string) => expect(page.locator(`[data-set-break="${id}"]`)).toBeVisible();
  await page.getByRole('button', { name: 'Reception: open detail' }).click();
  await page.locator('[data-break-tab="quick"]').click();
  await tab(page, 'lineup').click();
  await position(page, 4).click();
  await expect(page.locator('[data-lineup-picker]')).toBeVisible();
  await expect(page.locator('[data-set-tactics]')).toBeVisible(); // the statistics stay
  await page.locator('[data-lineup-confirm]').click();
  await expect(side(page, 'opponent')).toHaveAttribute('aria-pressed', 'true');
  await back.click();
  await expect(side(page, 'own')).toHaveAttribute('aria-pressed', 'true');
  for (const id of ['quick', 'detail', 'break']) {
    await back.click();
    await at(id);
  }
  // Before the set break comes the set itself: it opens again, nothing is lost.
  await back.click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
  expect((await savedMatch(page)).setHistory).toHaveLength(2);
  await page.locator('[data-redo-rally]').click();
  await expect(page.locator('[data-set-end-confirm]')).toBeVisible();
  await page.getByRole('dialog').getByRole('button').last().click();
  await tab(page, 'lineup').click();
  await expect(side(page, 'own')).toContainText('✓');
  await page.locator('[data-lineup-confirm]').click();
  await page.locator('[data-start-set]').click();

  // Until the first rally the lineup is one step back.
  await back.click();
  await at('lineup');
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
        [1024, 768],
        [1194, 834],
      ]) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (width >= 820) {
          const header = page.locator('[data-set-break] > header');
          const switchRow = header.locator('[data-lineup-switch]');
          expect((await header.boundingBox())!.height).toBeLessThan((await switchRow.count()) ? 116 : 64);
        }
        const cut = await page
          .locator(
            '[data-set-break] > header, [data-setup-actions], [data-lineup-team], [data-opponent-rotation], [data-block]',
          )
          .evaluateAll((list) => list.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
        expect(cut).toEqual([]);
        // Keep short tab labels on a single line.
        const wrapped = await page.locator('[data-break-tab]').evaluateAll((buttons) =>
          buttons
            .filter((button) => {
              const range = document.createRange();
              range.selectNodeContents(button);
              return new Set(Array.from(range.getClientRects(), (rect) => rect.top)).size > 1;
            })
            .map((button) => button.textContent),
        );
        expect(wrapped).toEqual([]);
        // Every number of the player table stays readable, too.
        const clipped = await page
          .locator('[data-set-tactics] [role="cell"]')
          .evaluateAll((cells) => cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 1).length);
        expect(clipped).toBe(0);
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
    else await page.getByRole('button', { name: 'R1' }).click();
    await expect(page.locator('[data-start-set]')).toBeEnabled();
    await fits();
  });
}

test('a position corrected in the roster keeps the confirmed lineup and Start set (IDS-195)', async ({
  isolatedPage: page,
}) => {
  await endSet(page, false);
  await tab(page, 'lineup').click();
  await page.locator('[data-lineup-confirm]').click();
  await expect(page.locator('[data-start-set]')).toBeEnabled();

  // Dora was entered as opposite, she plays middle.
  await side(page, 'own').click();
  await page.locator('[data-team-roster]').click();
  await page.locator('[data-roster-row="Dora"] [role="group"] button', { hasText: /^MB$/ }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  expect((await savedMatch(page)).players.find((player) => player.id === 'Dora')?.role).toBe('middle');

  await side(page, 'opponent').click();
  await expect(side(page, 'own')).toContainText('✓');
  await expect(page.locator('[data-sheet-unconfirmed]')).toHaveCount(0);
  await expect(page.locator('[data-start-set]')).toBeEnabled();
});

test('going over to their rotation keeps our complete lineup, never a dead end (IDS-195)', async ({
  isolatedPage: page,
}) => {
  await endSet(page, false);
  await tab(page, 'lineup').click();
  await side(page, 'opponent').click(); // the switch on top, not the forward button
  await expect(side(page, 'own')).toContainText('✓');
  await expect(page.locator('[data-sheet-unconfirmed]')).toHaveCount(0);
  await expect(page.locator('[data-lineup-confirm]')).toHaveCount(0);
  await expect(page.locator('[data-start-set]')).toBeEnabled();
});

for (const scouted of [false, true]) {
  test(`the forward action leads to our missing lineup ${scouted ? 'with' : 'without'} scouting (IDS-195)`, async ({
    isolatedPage: page,
  }) => {
    await endSet(page, scouted);
    await tab(page, 'lineup').click();
    await side(page, 'own').click();
    await page.locator('[data-lineup-clear-all]').click();
    await side(page, 'opponent').click();
    if (scouted) await page.locator('[data-lineup-confirm]').click();
    await expect(page.locator('[data-lineup-missing]')).toBeVisible();
    await expect(page.locator('[data-start-set]')).toHaveCount(0);
    await page.locator('[data-next-lineup]').click();
    await expect(page.locator('[data-lineup-team="own"]')).toBeVisible();
  });
}

test('after our lineup the forward action leads to theirs with scouting (IDS-195)', async ({ isolatedPage: page }) => {
  await endSet(page, true);
  await tab(page, 'lineup').click();
  await side(page, 'opponent').click(); // keeps ours
  await side(page, 'own').click();
  await expect(side(page, 'own')).toContainText('✓');
  await page.locator('[data-next-lineup]').click();
  await expect(page.locator('[data-lineup-team="opponent"]')).toBeVisible();
});
