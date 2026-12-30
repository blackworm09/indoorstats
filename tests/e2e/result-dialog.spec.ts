import { point, pointsForSetScores } from '../fixtures/game';
import { expect, expectScore, liveMatch, openApp, resume, test } from './fixtures';

test('set result shows points and the prospective opponent lead', async ({ isolatedPage: page }) => {
  const state = liveMatch();
  state.events = pointsForSetScores([{ own: 21, opponent: 25 }]);
  await openApp(page, state);
  await resume(page);
  const dialog = page.getByRole('dialog', { name: 'Set 1' });
  await expect(dialog.locator('strong')).toHaveText('21:25');
  await expect(dialog.getByText('Set score 0:1')).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveText(['S121:25']);
  await dialog.getByText('Undo last point').click();
  await expectScore(page, 21, 24);
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  test('match result includes the deciding set exactly once across rotation', async ({ isolatedPage: page }) => {
    const state = liveMatch();
    state.teamName = 'Volleyballgemeinschaft Nord';
    state.opponentName = 'Südwestspielgemeinschaft';
    state.setHistory = [
      { own: 25, opponent: 21 },
      { own: 22, opponent: 25 },
      { own: 25, opponent: 17 },
      { own: 23, opponent: 25 },
    ];
    state.sets = { own: 2, opponent: 2 };
    state.lineups[5] = state.lineups[1];
    state.resume!.set = 5;
    state.events = [...pointsForSetScores([...state.setHistory, { own: 14, opponent: 12 }]), point('last', 'own', 5)];
    await page.setViewportSize({ width: 320, height: 640 });
    await openApp(page, state, 'de');
    await resume(page);
    const dialog = page.getByRole('dialog', { name: 'Spielende' });
    await expect(dialog.getByText(state.teamName)).toBeVisible();
    await expect(dialog.getByText(state.opponentName)).toBeVisible();
    await expect(dialog.getByRole('listitem')).toHaveText(['S125:21', 'S222:25', 'S325:17', 'S423:25', 'S515:12']);
    for (const [width, height] of [
      [320, 640],
      [640, 320],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(dialog.locator('strong')).toHaveText('3:2');
      await expect(dialog.getByRole('listitem').first()).toHaveCSS('font-size', '18px');
      expect(
        await dialog
          .getByRole('listitem')
          .evaluateAll((items) =>
            items.every(
              (item) => item.children[1].getBoundingClientRect().top === item.children[2].getBoundingClientRect().top,
            ),
          ),
      ).toBe(true);
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth && el.contains(document.activeElement)),
      ).toBe(true);
    }
    await dialog.getByText('Letzten Punkt zurücknehmen').tap();
    await expectScore(page, 14, 12);
  });
});
