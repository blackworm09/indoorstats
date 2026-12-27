import type { Page } from '@playwright/test';
import type { GameState, TeamSide } from '../../src/types';
import { emptyOppLineup } from '../../src/opp';
import { test, expect, liveMatch, openApp, resume } from './fixtures';

// IDS-192: live scouting must fit iPad landscape windows; smaller windows must scroll instead of cutting buttons off.
test.use({ hasTouch: true });

function match(firstServe: TeamSide, oppScout: boolean): GameState {
  const base = liveMatch();
  return {
    ...base,
    lineups: { 1: { ...base.lineups[1], firstServe } },
    ...(oppScout
      ? {
          oppScout: true,
          oppStartRotations: { 1: 3 },
          oppLineups: {
            1: {
              ...emptyOppLineup(),
              nums: ['11', '12', '13', '14', '15', '16'],
              roles: ['OH', 'MB', 'S', 'OH', 'MB', 'OPP'],
              capture: { kind: 'start' as const },
            },
          },
        }
      : {}),
  };
}

async function buttonsOutside(page: Page, height: number) {
  return page.locator('header button, [data-live-court] button').evaluateAll(
    (buttons, h) =>
      buttons
        .filter((b) => b.getClientRects().length > 0)
        .map((b) => ({ label: b.textContent?.trim() || b.getAttribute('aria-label'), rect: b.getBoundingClientRect() }))
        .filter(({ rect }) => rect.top < 0 || rect.bottom > h)
        .map(({ label, rect }) => `${label} ${Math.round(rect.top)}-${Math.round(rect.bottom)}`),
    height,
  );
}

for (const [width, height] of [
  [1180, 700],
  [1080, 720],
  [1194, 760],
]) {
  for (const lang of ['en', 'de'] as const) {
    for (const oppScout of [false, true]) {
      for (const firstServe of ['opponent', 'own'] as const) {
        test(`all live buttons visible at ${width}x${height} ${lang} ${oppScout ? 'with' : 'without'} opponent scouting, ${firstServe} serve`, async ({
          isolatedPage: page,
        }) => {
          await page.setViewportSize({ width, height });
          await openApp(page, match(firstServe, oppScout), lang);
          await resume(page);
          await expect(page.locator('[data-live-court]')).toBeVisible();
          expect((await page.locator('header').boundingBox())?.height).toBeLessThanOrEqual(60);
          expect(await buttonsOutside(page, height)).toEqual([]);
        });
      }
    }
  }
}

test('short landscape window scrolls the court side instead of cutting buttons off', async ({ isolatedPage: page }) => {
  await page.setViewportSize({ width: 1180, height: 600 });
  await openApp(page, match('opponent', true));
  await resume(page);
  const last = page.locator('[data-live-court] button').last();
  await last.scrollIntoViewIfNeeded();
  const box = await last.boundingBox();
  expect(box && box.y >= 0 && box.y + box.height <= 600).toBe(true);
  await expect(page.locator('header')).toBeInViewport();
});
