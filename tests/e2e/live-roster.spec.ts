import { expect, openApp, resume, savedMatch, startedMatch, test } from './fixtures';

for (const lang of ['en', 'de'] as const) {
  test(`clean roster returns to live after Home and reload (${lang})`, async ({ isolatedPage: page }) => {
    const state = startedMatch();
    await openApp(page, state, lang);
    await resume(page);
    await page.locator('[data-open-team="own"]').click();
    await page.locator('[data-live-team="own"] [data-team-roster]').click();
    const roster = page.locator('[aria-labelledby="live-roster-title"]');
    await roster.getByRole('button', { name: lang === 'en' ? 'Done' : 'Fertig', exact: true }).click();
    await expect(roster).toBeHidden();
    const sheet = page.locator('[data-live-team="own"]');
    if (await sheet.isVisible())
      await sheet.getByRole('button', { name: lang === 'en' ? 'Close' : 'Schließen' }).click();
    await page.locator('[data-nav="home"]').click();
    await expect(page.locator('[data-home]')).toBeVisible();
    await page.reload();
    await resume(page);
    await expect(roster).toBeHidden();
    const saved = await savedMatch(page);
    expect(saved).toMatchObject({ players: state.players, events: state.events });
    expect(saved.resume?.location).toMatchObject({ page: 'live' });
    expect(saved.resume?.location).not.toHaveProperty('editor.kind', 'roster');
  });
}

test('live roster editors show only roster fields and add players below the list', async ({ isolatedPage: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = startedMatch();
  state.oppScout = true;
  state.oppRoster = state.players.map((player, index) => ({
    ...player,
    id: 'opp-' + index,
    number: String(index + 11),
    role: 'outside',
  }));
  state.oppLineups = {
    1: {
      nums: state.oppRoster.map((player) => player.number),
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
    await expect(roster).toBeVisible();
    await expect(roster.getByText('Subs per set', { exact: true })).toHaveCount(0);
    await expect(roster.locator('[data-setup-opp], [data-match-date], [data-match-date-trigger]')).toHaveCount(0);
    const rows = roster.locator('[data-roster-row]');
    const add = roster.locator('[data-roster-add]');
    await expect(rows).toHaveCount(6);
    await expect(add).toBeVisible();
    const below = await add.evaluate((button) => {
      const row = button.closest('[role="presentation"]')?.querySelector('[data-roster-row]:last-child');
      return row && Boolean(row.compareDocumentPosition(button) & 4);
    });
    expect(below).toBe(true);
    await add.click();
    await expect(rows).toHaveCount(7);
    await roster.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(roster).toBeHidden();
    if (await sheet.isVisible()) await sheet.getByRole('button', { name: 'Close' }).click();
  }
  expect(await savedMatch(page)).toMatchObject({
    subLimit: state.subLimit,
    opponentName: state.opponentName,
    matchDate: state.matchDate,
    events: state.events,
  });
});

test('restored legacy roster draft can complete an earlier unsaved match detail', async ({ isolatedPage: page }) => {
  const state = startedMatch();
  state.resume = {
    version: 1,
    matchId: state.matchId ?? null,
    set: 1,
    location: {
      page: 'live',
      editor: {
        kind: 'roster',
        draft: {
          players: state.players,
          selected: state.players.map((player) => player.id),
          opponent: '',
          date: state.matchDate,
          subLimit: state.subLimit,
        },
      },
    },
  };
  await openApp(page, state);
  await resume(page);
  const roster = page.getByRole('dialog', { name: /match roster/i });
  const opponent = roster.locator('[data-setup-opp]');
  await expect(opponent).toHaveValue('');
  await opponent.fill(state.opponentName);
  await roster.getByRole('button', { name: 'Done', exact: true }).click();
  const decision = page.locator('[data-roster-decision="revert-inputs"]');
  const finish = decision.getByRole('button', { name: 'Finish without unapplied input' });
  await expect(decision.getByRole('button', { name: 'Keep editing' })).toBeFocused();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.keyboard.press('Shift+Tab');
  await expect(finish).toBeFocused();
  await expect(opponent).toHaveValue(state.opponentName);
  await finish.click();
  await expect(roster).toBeHidden();
  await page.locator('[data-open-team="own"]').click();
  await page.locator('[data-live-team="own"] [data-team-roster]').click();
  await expect(roster).toBeVisible();
  await expect(opponent).toHaveCount(0);
  expect(await savedMatch(page)).toMatchObject({ opponentName: state.opponentName, events: state.events });
});
