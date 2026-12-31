import { test, expect, openApp, resume, savedMatch, startedMatch } from './fixtures';

for (const team of ['own', 'opponent'] as const) {
  test(`a hold on the ${team} court opens only its error sheet`, async ({ isolatedPage: page }) => {
    const state = startedMatch();
    if (team === 'opponent') {
      state.oppScout = true;
      state.oppLineups = {
        1: {
          nums: ['11', '12', '13', '14', '15', '16'],
          roles: ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'],
          libero: { mode: 'none', rec: '', def: '', replaces: [] },
          capture: { kind: 'start' },
        },
      };
    }
    await openApp(page, state);
    await resume(page);
    const tile = page.locator(team === 'own' ? '[data-slot="B"]' : '[data-opp-slot="0"]');
    await expect(tile).toBeVisible();
    await page.clock.install();
    const down = { pointerType: 'touch', clientX: 10, clientY: 10 };
    await tile.dispatchEvent('pointerdown', down);
    await tile.dispatchEvent('pointermove', { ...down, clientX: 23 });
    await page.clock.fastForward(500);
    await expect(page.locator('[data-error-sheet]')).toHaveCount(0);
    await tile.dispatchEvent('pointerup', down);
    await tile.dispatchEvent('pointerdown', down);
    await tile.dispatchEvent('pointercancel', down);
    await page.clock.fastForward(500);
    await expect(page.locator(`[data-error-sheet="${team}"]`)).toBeVisible();
    await expect(page.locator('[data-error-sheet]')).toHaveCount(1);
    expect((await savedMatch(page)).events).toEqual(state.events);
  });
}
