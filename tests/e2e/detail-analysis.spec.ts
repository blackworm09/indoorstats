import type { Page } from '@playwright/test';
import { syntheticMatch } from '../fixtures/syntheticMatch';
import { expect, openApp, resume, test } from './fixtures';

const section = (page: Page, id: string) => page.locator(`[data-section="${id}"]`);

test('both teams fit every size', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 115 }), 'de');
  await resume(page);
  await page.locator('[data-nav="detail"]').click();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [820, 1180],
    [1024, 768],
    [1194, 834],
  ]) {
    await page.setViewportSize({ width, height });
    for (const team of ['own', 'opponent']) {
      await page.locator(`[data-detail-team="${team}"]`).click();
      await expect(page.locator('[data-section]')).toHaveCount(9);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const cut = await page
        .locator('[data-section]')
        .evaluateAll((all) =>
          all.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.getAttribute('data-section')),
        );
      expect(cut).toEqual([]);
    }
  }
});

test('a block opens its section and a name opens it with her marked', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 115 }));
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  await page.getByRole('button', { name: 'Setter distribution: open detail' }).click();
  await expect(page.locator('[data-detail="opponent"]')).toBeVisible();
  await expect(section(page, 'setter')).toBeInViewport();
  await expect(section(page, 'setter')).toHaveAttribute('data-outlined', '');
  await expect(section(page, 'setter')).not.toHaveAttribute('data-outlined', '');

  await page.locator('[data-nav="quick"]').click();
  const name = page.locator('[data-block="hitting"] [data-player]').first();
  const label = (await name.locator('span').first().textContent())!;
  await name.click();
  await expect(page.locator('[data-detail="own"]')).toBeVisible();
  await expect(section(page, 'attack').locator('[data-marked]')).toContainText(label);
  await expect(section(page, 'rallies').locator('[data-dimmed]').first()).toBeAttached();
  await page.locator('[data-unmark]').click();
  await expect(page.locator('[data-marked], [data-dimmed]')).toHaveCount(0);

  // The normal way in starts clean.
  await page.locator('[data-nav="quick"]').click();
  await page.locator('[data-nav="detail"]').click();
  await expect(page.locator('[data-marked], [data-outlined]')).toHaveCount(0);
});

test('jumps, marks a position and changes sides', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 115 }));
  await resume(page);
  await page.locator('[data-nav="detail"]').click();
  await page.locator('[data-jump="points"]').click();
  await expect(section(page, 'points').getByRole('heading')).toBeInViewport();
  await expect(page.locator('[data-detail-bar]')).toBeInViewport();
  await page.locator('[data-mark="MB"]').click();
  await expect(section(page, 'attack').locator('[data-marked]')).toHaveCount(2);

  await page.locator('[data-other-reception]').click();
  await expect(page.locator('[data-detail="opponent"]')).toBeVisible();
  await expect(section(page, 'reception').getByRole('heading').first()).toBeInViewport();
  await expect(page.locator('[data-mark="MB"]')).toHaveAttribute('aria-pressed', 'true');
});

test('the set break opens the finished set, and without scouting THEM stays empty', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: false, points: 115 }));
  await resume(page);
  await page.locator('[data-nav="detail"]').click();
  await page.locator('[data-detail-team="opponent"]').click();
  await expect(page.locator('[data-section]')).toHaveCount(0);
  await expect(page.getByText('No data yet.')).toBeVisible();
  await page.locator('[data-nav="track"]').click();
  await page.locator('[data-manual-end-set]').click();
  await page.getByRole('dialog').getByRole('button').last().click();
  await page.getByRole('button', { name: 'Rotations: open detail' }).click();
  await expect(page.locator('[data-set-break="detail"]')).toBeVisible();
  await expect(section(page, 'rotations')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Set 3', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('sorts and groups the attack table for both teams', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 115 }));
  await resume(page);
  await page.locator('[data-nav="detail"]').click();
  const order = () =>
    section(page, 'attack')
      .locator('[data-row]')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-row')));
  await page.getByLabel('Sort by').selectOption('name');
  expect(await order()).toEqual(['Bea', 'Cleo', 'Dora', 'Edda', 'Fay', 'team']);
  await page.getByLabel('Group by role').check();
  expect(await order()).toEqual(['Bea', 'Edda', 'Cleo', 'Fay', 'Dora', 'team']);
  await page.locator('[data-detail-team="opponent"]').click();
  await page.getByLabel('Sort by').selectOption('number');
  const numbers = (await order()).slice(0, -1).map(Number);
  expect(numbers.length).toBeGreaterThan(2);
});
