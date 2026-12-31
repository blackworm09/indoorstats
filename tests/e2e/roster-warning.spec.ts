import type { Locator } from '@playwright/test';
import type { Player } from '../../src/contracts/lineup';
import { expect, openApp, resume, startedMatch, test } from './fixtures';
import { makeGame } from '../fixtures/game';

function oversizedRoster(): Player[] {
  return [
    ...makeGame().players,
    ...Array.from({ length: 9 }, (_, i): Player => ({
      id: 'reserve-' + i,
      name: 'Reserve ' + i,
      number: String(i + 7),
      role: 'outside',
    })),
  ];
}

async function expectSameActionRow(warning: Locator, action: Locator) {
  await expect(warning).toBeVisible();
  await expect(action).toBeVisible();
  const noticeBox = await warning.boundingBox();
  const actionBox = await action.boundingBox();
  expect(noticeBox).not.toBeNull();
  expect(actionBox).not.toBeNull();
  if (!noticeBox || !actionBox) throw new Error('Footer elements unavailable');
  expect(noticeBox.height).toBeLessThanOrEqual(80);
  expect(Math.min(noticeBox.y + noticeBox.height, actionBox.y + actionBox.height)).toBeGreaterThan(
    Math.max(noticeBox.y, actionBox.y),
  );
  expect(noticeBox.x + noticeBox.width).toBeLessThanOrEqual(actionBox.x + 1);
}

test('oversized live rosters show the warning beside Done on a phone', async ({ isolatedPage: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = startedMatch();
  state.players = oversizedRoster();
  state.oppScout = true;
  state.oppRoster = state.players.map((player, index) => ({
    ...player,
    id: 'opp-' + index,
    number: String(index + 11),
    role: 'outside',
  }));
  state.oppLineups = {
    1: {
      nums: state.oppRoster.slice(0, 6).map((player) => player.number),
      roles: ['OH', 'OH', 'OH', 'OH', 'OH', 'OH'],
      capture: { kind: 'start' },
      libero: { mode: 'none', rec: '', def: '', replaces: [] },
    },
  };
  await openApp(page, state);
  await resume(page);
  for (const team of ['own', 'opponent']) {
    await page.locator('[data-open-team="' + team + '"]').click();
    const sheet = page.locator('[data-live-team="' + team + '"]');
    await sheet.locator('[data-team-roster]').click();
    const roster =
      team === 'own' ? page.getByRole('dialog', { name: /Match roster/ }) : page.locator('[data-opponent-roster]');
    const done = roster.getByRole('button', { name: 'Done', exact: true });
    await expectSameActionRow(roster.locator('[data-roster-limit-warning]'), done);
    await done.click();
    await expect(roster).toBeHidden();
    if (await sheet.isVisible()) await sheet.getByRole('button', { name: 'Close' }).click();
  }
});

for (const lang of ['en', 'de'] as const) {
  test('setup roster warning shares the navigation action row (' + lang + ')', async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, null, lang, [
      { id: 'synthetic-team', name: 'Synthetic team', isDefault: true, subLimit: 6, players: oversizedRoster() },
    ]);
    await page.locator('[data-new-match]').click();
    await page.locator('[data-setup-opp]').fill('Synthetic opponent');
    await page.locator('[data-setup-go]').click();
    const footer = page.locator('[data-setup-actions]');
    const warning = footer.locator('[data-roster-limit-warning]');
    await expect(warning).toHaveText(lang === 'de' ? '15 eigene Spielerinnen · über 14' : '15 own players · over 14');
    const next = footer.getByRole('button', { name: lang === 'de' ? 'Eigene Startsechs' : 'Own Starting 6' });
    await expectSameActionRow(warning, next);
    await page.setViewportSize({ width: 320, height: 844 });
    await expectSameActionRow(warning, next);
  });
}
