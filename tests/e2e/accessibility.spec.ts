import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { test, expect, startedMatch, openApp, resume } from './fixtures';

const baseline: Record<string, string[]> = JSON.parse(readFileSync(new URL('./accessibility-baseline.json', import.meta.url), 'utf8'));

async function violations(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
    .analyze();
  return result.violations.flatMap(rule =>
    rule.nodes.map(node => JSON.stringify([rule.id, node.impact, node.target]))).sort();
}

async function expectAccessibility(page: Page, view: string) {
  const actual = await violations(page);
  // Exact node fingerprints preserve inherited violations only at their original targets.
  // Removing a violation requires deleting that specific baseline entry in review.
  expect.soft(actual, 'Accessibility baseline for ' + view).toEqual(baseline[view]);
}

test('accessibility: home and match setup', async ({ isolatedPage: page }) => {
  await openApp(page, startedMatch());
  await expectAccessibility(page, 'home');
  await page.locator('[data-new-match]').click();
  await expect(page.locator('[data-setup]')).toBeVisible();
  await expectAccessibility(page, 'setup');
});

test('accessibility: live and team sheet', async ({ isolatedPage: page }) => {
  await openApp(page, startedMatch());
  await resume(page);
  await expectAccessibility(page, 'live');
  await page.locator('[data-open-team="own"]').click();
  await expect(page.locator('[data-live-team="own"]')).toBeVisible();
  await expectAccessibility(page, 'team-sheet');
});

test('accessibility: quick and detail analysis', async ({ isolatedPage: page }) => {
  await openApp(page, startedMatch());
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  await expect(page.locator('[data-nav="quick"]')).toHaveAttribute('aria-current', 'page');
  await expectAccessibility(page, 'quick');
  await page.locator('[data-nav="detail"]').click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
  await expectAccessibility(page, 'detail');
});

test('accessibility: synthetic unnamed control is detected', async ({ isolatedPage: page }) => {
  await openApp(page, startedMatch());
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'ids-199-negative-button';
    button.style.cssText = 'width:48px;height:48px;position:fixed;top:0;left:0;z-index:9999';
    document.body.append(button);
  });
  const actual = await violations(page);
  expect(actual).toContain(JSON.stringify(['button-name', 'critical', ['#ids-199-negative-button']]));
});
