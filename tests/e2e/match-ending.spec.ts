import { point } from '../fixtures/game';
import { expect, expectScore, liveMatch, openApp, resume, savedMatch, startedMatch, test } from './fixtures';

test('IDS-186 keeps the next options button clear and expands only narrow rows', async ({ isolatedPage: page }) => {
  const other = { ...startedMatch(), matchId: 'other', opponentName: 'Other team', resume: undefined };
  const state = {
    ...startedMatch(),
    archivedMatches: [{ id: 'other', teamName: 'Synthetic team', savedAt: 1, state: other }],
  };
  await openApp(page, state);
  const row = page.locator('[data-current]');
  const toggle = row.locator('[data-match-options]');
  const menu = row.locator('.match-options');
  const following = page.locator('[data-recent]').last();
  const otherToggle = following.locator('[data-match-options]');
  const resumeButton = row.locator('[data-recent-resume]');
  await expect(menu).toBeHidden();
  for (const [width, height] of [
    [1280, 900],
    [320, 568],
    [639, 800],
    [640, 800],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await toggle.scrollIntoViewIfNeeded();
    const before = (await row.boundingBox())!;
    const gap = (await following.boundingBox())!.y - before.y;
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toBeInViewport({ ratio: 1 });
    const after = (await row.boundingBox())!;
    const anchor = (await toggle.boundingBox())!;
    const primary = (await resumeButton.boundingBox())!;
    expect(primary.x + primary.width).toBeLessThanOrEqual(anchor.x);
    expect(primary.y).toBeCloseTo(anchor.y);
    const box = (await menu.boundingBox())!;
    expect(box.height).toBe(2 * anchor.height);
    await expect(menu.getByRole('button').first()).toHaveCSS('height', `${primary.height}px`);
    const next = (await following.boundingBox())!;
    if (width === 1280) {
      expect(box.x).toBeGreaterThan(anchor.x + anchor.width);
      expect(box.y).toBeCloseTo(anchor.y, 0);
      expect(after.height).toBe(before.height);
      expect(next.y - after.y).toBeCloseTo(gap, 0);
      const otherBox = (await otherToggle.boundingBox())!;
      expect(box.x).toBeGreaterThan(otherBox.x + otherBox.width);
    } else {
      expect(box.width).toBeLessThan(after.width);
      expect(box.x + box.width).toBeCloseTo(anchor.x + anchor.width, 0);
      expect(box.y).toBeGreaterThanOrEqual(anchor.y + anchor.height);
      expect(box.y + box.height).toBeLessThanOrEqual(next.y);
      expect(next.y - after.y).toBeGreaterThanOrEqual(gap + box.height);
    }
    await expect(menu.getByRole('button')).toHaveText(['End match early', 'Delete match']);
    await page.keyboard.press('Tab');
    await expect(menu.locator('[data-end-match]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();
  }
  await toggle.click();
  const divider = await menu.locator('[data-recent-delete]').evaluate((button) => {
    const style = getComputedStyle(button, '::before');
    return [style.height, style.left, style.right];
  });
  expect(divider).toEqual(['1px', '8px', '8px']);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(row.locator('[data-side]')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(row.locator('[data-side]')).toHaveCount(0);
  await otherToggle.click();
  await expect(menu).toBeHidden();
  await expect(following.locator('.match-options')).toBeVisible();
});

test('IDS-186 completed row opens analysis and offers only deletion in the dropdown', async ({
  isolatedPage: page,
}) => {
  const state = startedMatch();
  state.sets = { own: 3, opponent: 0 };
  await openApp(page, state, 'de');
  const row = page.locator('[data-current]');
  await expect(row.locator('[data-recent-resume]')).toHaveCount(0);
  const toggle = row.locator('[data-match-options]');
  await toggle.click();
  await expect(row.locator('.match-options button')).toHaveText(['Spiel löschen']);
  const anchor = (await toggle.boundingBox())!;
  await expect(row.locator('.match-options')).toHaveCSS('height', `${anchor.height}px`);
  await page.mouse.click(4, 4);
  await expect(row.locator('.match-options')).toBeHidden();
  await row.locator('[data-recent-open]').click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
});

test('IDS-165 reopens a 25:21 rally at the last rating and Redo restores exactly one point', async ({
  isolatedPage: page,
}) => {
  const state = liveMatch();
  state.events = [
    ...Array.from({ length: 21 }, (_, i) => point('opp-' + i, 'opponent')),
    ...Array.from({ length: 24 }, (_, i) => point('own-' + i, 'own')),
  ];
  await openApp(page, state);
  await resume(page);
  await page.locator('button[data-code="!"]').click();
  await page.locator('button[data-code="play"]').click();
  await page.locator('[data-slot="B"]').click();
  const draft = (await savedMatch(page)).pending;
  await page.locator('button[data-code="kill"]').click();
  await expectScore(page, 25, 21);
  const scored = await savedMatch(page);
  await page.getByRole('button', { name: 'Reopen set' }).click();
  await expectScore(page, 24, 21);
  await expect(page.getByRole('heading', { name: 'Our attack', exact: true })).toBeVisible();
  expect((await savedMatch(page)).pending?.actions).toEqual(draft?.actions);
  await page.locator('[data-redo-rally]').click();
  await expectScore(page, 25, 21);
  await expect(page.locator('[data-set-end-confirm]')).toBeVisible();
  expect((await savedMatch(page)).events).toEqual(scored.events);
});

test('IDS-186 closing an archive never offers a switch into a different live game', async ({ isolatedPage: page }) => {
  const state = startedMatch();
  const archive = { ...startedMatch(), matchId: 'other', opponentName: 'Other team', resume: undefined };
  await openApp(page, {
    ...state,
    ...{ archivedMatches: [{ id: 'other', teamName: 'Synthetic team', savedAt: 1, state: archive }] },
  });
  const row = page.locator('[data-recent]').filter({ hasText: 'Other team' });
  await row.locator('[data-match-options]').click();
  await row.locator('[data-end-match]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'End match early' }).click();
  await expect(row.locator('[data-recent-resume]')).toHaveCount(0);
  await row.locator('[data-recent-open]').click();
  await expect(page.locator('[data-nav="detail"]')).toBeVisible();
  await expect(page.locator('[data-nav="track"]')).toHaveCount(0);
  await page.locator('[data-nav="home"]').click();
  await resume(page);
  await expectScore(page, 1, 0);
  expect((await savedMatch(page)).matchId).toBe(state.matchId);
});

test('IDS-186 ends from Home only on confirmation, keeps the score and survives reload', async ({
  isolatedPage: page,
}) => {
  const state = startedMatch();
  await openApp(page, state);
  const options = page.locator('[data-current] [data-match-options]');
  await options.click();
  await page.locator('[data-end-match]').click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect((await savedMatch(page)).endedEarly).toBeUndefined();
  await options.click();
  await page.locator('[data-end-match]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'End match early' }).click();
  await expect(page.getByText(/Ended early/)).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-recent-open]')).toBeVisible();
  await expect(page.locator('[data-resume-btn],[data-recent-resume]')).toHaveCount(0);
  expect(await savedMatch(page)).toMatchObject({
    endedEarly: true,
    events: state.events,
    sets: state.sets,
    setHistory: [],
  });
  await page.locator('[data-recent-open]').click();
  await expect(page.locator('[data-nav="detail"]')).toBeVisible();
  await expect(page.locator('[data-nav="track"]')).toHaveCount(0);
});

test('IDS-186 finishes from scouting settings and never returns to Live', async ({ isolatedPage: page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openApp(page, startedMatch(), 'de');
  await resume(page);
  await expect(page.locator('[data-manual-end-set]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  await page.locator('[data-end-match]').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Spiel vorzeitig beenden' }).click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-nav="track"]')).toHaveCount(0);
  await page.locator('[data-nav="quick"]').click();
  await expect(page.locator('[data-nav="track"]')).toHaveCount(0);
  await page.locator('[data-nav="home"]').click();
  await expect(page.locator('[data-home]')).toBeVisible();
  await expect(page.locator('[data-recent-resume]')).toHaveCount(0);
});

test('IDS-186 prepared games cannot be ended or analysed', async ({ isolatedPage: page }) => {
  const state = liveMatch();
  state.lineups = {};
  await openApp(page, state);
  await expect(page.locator('[data-recent-open]')).toBeDisabled();
  await expect(page.locator('[data-end-match]')).toHaveCount(0);
  await expect(page.locator('[data-resume-btn]')).toBeEnabled();
});
