import { attack, makeGame } from '../fixtures/game';
import { test, expect, liveMatch, startedMatch, openApp, resume, expectScore, savedMatch } from './fixtures';

test('dismisses the obsolete restored quick editor while preserving the live match', async ({ isolatedPage: page }) => {
  const state = startedMatch();
  state.resume = {
    version: 1,
    matchId: state.matchId ?? null,
    set: 1,
    location: {
      page: 'live',
      selection: { own: { key: 'synthetic', id: 'A' }, opponent: null, editor: { kind: 'quick', playerId: 'A' } },
    },
  };
  await openApp(page, state);
  await resume(page);
  await expectScore(page, 1, 0);
  await expect
    .poll(async () => {
      const location = (await savedMatch(page)).resume?.location;
      return location?.page === 'live' && location.selection?.editor === undefined;
    })
    .toBe(true);
  await page.locator('[data-nav="quick"]').click();
  await page.locator('[data-nav="track"]').click();
  await expectScore(page, 1, 0);
  expect((await savedMatch(page)).events).toEqual(state.events);
});

test('invalidates redo after a new score correction', async ({ isolatedPage: page }) => {
  await openApp(page, startedMatch());
  await resume(page);
  await page.locator('[data-undo-rally]').click();
  await expectScore(page, 0, 0);
  await expect(page.locator('[data-redo-rally]')).toBeEnabled();
  await page.locator('[data-score-change="opponent:1"]').click();
  await expectScore(page, 0, 1);
  await expect(page.locator('[data-redo-rally]')).toBeDisabled();
});

test('records a new attack alert once even when the alert log updates the match state', async ({
  isolatedPage: page,
}) => {
  const state = liveMatch();
  state.events = [
    { ...attack('first-error', 'err', 'opponent'), playerId: 'B' },
    { ...attack('second-error', 'err', 'opponent'), playerId: 'B' },
  ];
  state.pending = {
    id: 'synthetic-rally',
    set: 1,
    step: 'our_attack',
    servingTeam: 'opponent',
    actions: [],
    history: [],
  };
  await openApp(page, state);
  await resume(page);
  await expectScore(page, 0, 2);
  await page.locator('[data-slot="B"]').click();
  await page.locator('button[data-code="err"]').click();
  await expectScore(page, 0, 3);
  const count = async () => (await savedMatch(page)).alertLog?.filter((entry) => entry.id === 'A1s-B').length ?? 0;
  await expect.poll(count).toBe(1);
  await page.locator('[data-score-change="own:1"]').click();
  await expectScore(page, 1, 3);
  await expect.poll(count).toBe(1);
});

test('keeps the edited jersey row locked until the next pointer interaction completes', async ({
  isolatedPage: page,
}) => {
  const players = makeGame().players;
  await openApp(page, null, 'en', [
    { id: 'synthetic-team', name: 'Synthetic team', isDefault: true, subLimit: 6, players },
  ]);
  await page.locator('[data-home-team]').click();
  const roster = page.locator('[data-team-management]');
  const rows = roster.locator('[data-roster-row]');
  await expect(rows.first()).toHaveAttribute('data-roster-row', 'A');
  const number = roster.locator('[data-roster-row="A"] [data-roster-number]');
  await number.fill('99');
  await expect(number).toBeFocused();
  await expect(rows.first()).toHaveAttribute('data-roster-row', 'A');
  await roster.locator('[data-roster-row="A"] [data-roster-name]').click();
  await expect(rows.first()).toHaveAttribute('data-roster-row', 'A');
  const nextName = roster.locator('[data-roster-row="B"] [data-roster-name]');
  await nextName.click();
  await expect(rows.last()).toHaveAttribute('data-roster-row', 'A');
  await expect(nextName).toBeFocused();
  await expect(number).toHaveValue('99');
});
