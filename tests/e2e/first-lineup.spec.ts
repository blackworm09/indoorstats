import { syntheticMatch } from '../fixtures/syntheticMatch';
import { expect, openApp, savedMatch, test } from './fixtures';

const roles = ['setter', 'outside', 'middle', 'opposite', 'outside', 'middle', 'libero'] as const;
const roster = ['10', '16', '5', '13', '11', '2', '4'].map((number, i) => ({
  id: `opp-${number}`,
  number,
  name: '',
  role: roles[i],
}));

const prepared = (scouted: boolean) => ({
  ...syntheticMatch({ scouted, points: 0 }),
  lineups: {},
  oppLineups: {},
  ...(scouted ? { oppRoster: roster } : {}),
  resume: {
    version: 1 as const,
    matchId: 'synthetic-analysis',
    set: 1,
    location: { page: 'starting' as const, draft: { side: 'overview' as const } },
  },
});

test.describe('lineup rotation', () => {
  test.use({ hasTouch: true });

  test('the open selection follows empty and occupied slots by touch', async ({ isolatedPage: page }) => {
    await openApp(page, prepared(false), 'de');
    await page.locator('[data-resume-btn]').tap();
    const active = page.locator('[data-lineup-pos][aria-pressed="true"]');
    const forward = page.locator('[data-lineup-rotate="1"]');
    const back = page.locator('[data-lineup-rotate="-1"]');
    await forward.tap();
    await expect(active).toHaveAttribute('data-lineup-pos', '6');
    await page.locator('[data-lineup-player-card]').filter({ hasText: 'Ada' }).tap();
    await expect(active).toHaveAttribute('data-lineup-pos', '1');
    await back.tap();
    await expect(active).toHaveAttribute('data-lineup-pos', '2');
    await page.locator('[data-lineup-player-card]').filter({ hasText: 'Bea' }).tap();
    await expect(page.locator('[data-lineup-pos="2"]')).toContainText('Bea');
    await page.locator('[data-lineup-pos="1"]').tap();
    for (const pos of [6, 5, 4, 3, 2, 1]) {
      await forward.tap();
      await expect(active).toHaveAttribute('data-lineup-pos', String(pos));
      await expect(active).toContainText('Ada');
    }
    await active.tap();
    await back.tap();
    await expect(page.locator('[data-lineup-picker]')).toHaveCount(0);
  });
});

for (const scouted of [true, false]) {
  test(`set 1 ${scouted ? 'with' : 'without'} opponent scouting`, async ({ isolatedPage: page }) => {
    await openApp(page, prepared(scouted), 'de');
    await page.locator('[data-resume-btn]').click();
    const first = page.locator('[data-first-lineup]');
    await expect(first).toHaveAttribute('data-first-lineup', 'own');
    const card = (text: string) => page.locator('[data-lineup-player-card]').filter({ hasText: text });
    const fits = async () => {
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [820, 1180],
        [1194, 834],
      ]) {
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const toggle = (await first.locator('header [data-lineup-switch]').boundingBox())!;
        expect(toggle.x + toggle.width / 2).toBeCloseTo(width / 2, 0);
        const cut = await page
          .locator('[data-first-lineup] > header, [data-setup-actions], [data-lineup-team], [data-opponent-rotation]')
          .evaluateAll((list) => list.filter((e) => e.scrollWidth > e.clientWidth + 1).length);
        expect(cut).toBe(0);
      }
    };
    await expect(first.locator('header [data-break-side]')).toHaveCount(2);
    await expect(first.locator('header [data-pause-home]')).toBeVisible();
    await expect(first.locator('footer [data-action-slot="secondary"] [data-screen-back]')).toBeVisible();
    await expect(first.locator('section [data-lineup-clear-all]')).toBeVisible();
    await expect(first.locator('footer [data-action-slot="primary"] [data-lineup-confirm]')).toBeVisible();
    await expect(first.locator('[data-lineup-confirm]')).toHaveAccessibleName(
      scouted ? 'Startsechs Gegner' : 'Gegnerrotation',
    );
    await fits();
    for (const name of ['Ada', 'Bea', 'Cleo']) await card(name).click();

    // Home keeps what is not confirmed yet.
    await page.locator('[data-pause-home]').click();
    await page.locator('[data-resume-btn]').click();
    await expect(page.locator('[data-lineup-pos="3"]')).toContainText('Cleo');
    for (const name of ['Dora', 'Edda', 'Fay']) await card(name).click();
    await page.locator('[data-lineup-confirm]').click();
    await expect(first).toHaveAttribute('data-first-lineup', 'opponent');
    await fits();
    if (scouted) {
      await expect(page.locator('[data-start-set]')).toHaveCount(0);
      for (const number of ['10', '16', '5', '13', '11']) await card(`#${number}`).click();
      await page.locator('[data-lineup-new]').click();
      for (const key of ['1', '7', 'ok']) await page.locator(`[data-key="${key}"]`).click();
      await page.locator('[data-lineup-confirm]').click();
    } else await page.getByRole('button', { name: 'R4' }).click();
    await page.locator('[data-screen-back]').click();
    await expect(first).toHaveAttribute('data-first-lineup', 'own');
    const start = first.locator('footer [data-action-slot="primary"] [data-start-set]');
    const row = (await first.locator('footer [data-action-row]').boundingBox())!;
    const box = (await start.boundingBox())!;
    expect(box.x + box.width).toBeCloseTo(row.x + row.width, 0);
    await start.click();
    await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
    const saved = await savedMatch(page);
    expect(saved.lineups[1].positions).toEqual(['Ada', 'Bea', 'Cleo', 'Dora', 'Edda', 'Fay']);
    if (scouted) expect(saved.oppLineups?.[1]?.nums).toEqual(['10', '16', '5', '13', '11', '17']);
    else expect(saved.oppStartRotations).toEqual({ 1: 4 });
  });
}
