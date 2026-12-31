import { point } from '../fixtures/game';
import type { MatchEvent } from '../../src/contracts/events';
import { expect, liveMatch, openApp, resume, test } from './fixtures';

for (const lang of ['de', 'en'] as const) {
  test('point history readable in live and quick analysis (' + lang + ')', async ({ isolatedPage: page }) => {
    const events: MatchEvent[] = Array.from({ length: 10 }, (_, i) => ({
      ...point('point-' + i, 'own'),
      reason: 'opp_serve_error' as const,
    }));
    for (let i = 0; i < 4; i++) {
      events.splice(5 + i * 2, 0, {
        kind: 'timeout',
        id: 'timeout-' + i,
        set: 1,
        team: i % 2 === 0 ? 'own' : 'opponent',
        timestamp: 1000,
      });
    }
    await openApp(page, { ...liveMatch(), events }, lang);
    await resume(page);
    const history = page.getByRole('region', { name: /^(Point history|Punktverlauf)/ });
    for (const [width, height] of [
      [320, 844],
      [768, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      const markers = history.locator('span[aria-hidden="true"]:visible').filter({ hasText: /^(Fehl\.|Err)$/i });
      await expect(markers.first()).toBeVisible();
      await expect(markers.first()).toHaveCSS('text-transform', 'uppercase');
      expect(
        await markers.evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)),
      ).toBe(true);
      await expect(markers).toHaveCount(width >= 1024 ? 10 : 6);
    }
    // IDS-213: Quick shows every rally of the set, one letter each, at every width.
    await page.locator('[data-nav="quick"]').click();
    for (const width of [320, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      const letters = page.locator('[data-block="history"] li span[aria-hidden="true"]').filter({ hasText: /^E$/ });
      await expect(letters).toHaveCount(10);
      expect(
        await letters.evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1)),
      ).toBe(true);
    }
  });
}
