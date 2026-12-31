import { expect, test as base, type Page } from '@playwright/test';
import type { GameState } from '../../src/contracts/match';
import type { Team } from '../../src/contracts/lineup';
import { makeGame, point } from '../fixtures/game';

export const test = base.extend<{ isolatedPage: Page }>({
  isolatedPage: async ({ page, baseURL }, providePage) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
    );
    await providePage(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

export function liveMatch(): GameState {
  const match = makeGame();
  return {
    ...match,
    matchId: 'ids-42-synthetic',
    teamName: 'Synthetic team',
    oppScout: false,
    lineups: { 1: { ...match.lineups[1], firstServe: 'own' } },
    resume: { version: 1, matchId: 'ids-42-synthetic', set: 1, location: { page: 'live' } },
  };
}

// IDS-185: drive real score corrections to a legal set end without changing rotation.
export async function reachSetEnd(page: Page) {
  const values = await page.locator('header .tabular-nums.leading-none').allTextContents();
  expect(values).toHaveLength(2);
  const [own, opponent] = values.map(Number);
  const team = own >= opponent ? 'own' : 'opponent';
  const remaining = Math.max(25, Math.min(own, opponent) + 2) - Math.max(own, opponent);
  for (let i = 0; i < remaining; i++) await page.locator(`[data-score-change="${team}:1"]`).click();
  await expect(page.locator('[data-set-end-confirm]')).toBeVisible();
}

export function startedMatch(): GameState {
  return { ...liveMatch(), events: [point('initial-point', 'own')] };
}

export async function openApp(page: Page, state: GameState | null, lang: 'en' | 'de' = 'en', teams?: Team[]) {
  await page.addInitScript(
    ({ state, lang, teams }) => {
      if (location.origin !== 'http://127.0.0.1:41732' || sessionStorage.getItem('ids-42-seeded')) return;
      localStorage.setItem('indoorstats_lang', lang);
      if (state) localStorage.setItem('indoorstats_match', JSON.stringify(state));
      if (teams) localStorage.setItem('indoorstats_teams', JSON.stringify(teams));
      sessionStorage.setItem('ids-42-seeded', '1');
    },
    { state, lang, teams },
  );
  await page.goto('/');
  await expect(page.locator('[data-home]')).toBeVisible();
}

export async function resume(page: Page) {
  await page.locator('[data-resume-btn]').click();
  await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
}

export async function expectScore(page: Page, own: number, opponent: number) {
  await expect(page.locator('header .tabular-nums.leading-none')).toHaveText([String(own), String(opponent)]);
}

export async function savedMatch(page: Page): Promise<GameState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('indoorstats_match')!));
}
