import type { Page } from '@playwright/test';
import { syntheticMatch } from '../fixtures/syntheticMatch';
import { test, expect, liveMatch, startedMatch, openApp, resume, expectScore } from './fixtures';

test.use({ hasTouch: true });

async function expectStandardLabels(page: Page) {
  const labels = page.locator(
    ':is(header, [data-analysis-header], [data-action-slot]) button:visible:not([data-score-change])',
  );
  const sizes = await labels.evaluateAll((buttons) =>
    buttons.flatMap((button) =>
      [button, ...button.querySelectorAll('span')]
        .filter((el) => el.getClientRects().length && el.textContent?.trim())
        .map((el) => getComputedStyle(el).fontSize),
    ),
  );
  expect([...new Set(sizes)]).toEqual(['14px']);
}

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1440, 900],
]) {
  test('touch navigation and team sheet at ' + width + 'x' + height, async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page, startedMatch());
    await resume(page);
    await expectScore(page, 1, 0);
    await expectStandardLabels(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const team = page.locator('[data-open-team="own"]');
    const target = await team.boundingBox();
    expect(target?.height).toBeGreaterThanOrEqual(44);
    expect(target?.width).toBeGreaterThanOrEqual(44);
    await team.tap();
    const sheet = page.locator('[data-live-team="own"]');
    await expect(sheet).toBeVisible();
    await page.setViewportSize({ width: height, height: width });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Close' }).tap();
    await expect(sheet).toBeHidden();
    await expectScore(page, 1, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(height);
    await page.locator('[data-nav="home"]').tap();
    await expect(page.locator('[data-resume-btn]')).toBeVisible();
  });
}

for (const lang of ['de', 'en'] as const) {
  test('set start leaves space for every tab (' + lang + ')', async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openApp(page, syntheticMatch({ scouted: true, points: 115 }), lang);
    await resume(page);
    await page.locator('[data-manual-end-set]').tap();
    await page.getByRole('dialog').getByRole('button').last().tap();
    await page.locator('[data-break-tab="lineup"]').tap();
    const start = page.locator('[data-start-set]');
    const confirm = page.locator('[data-lineup-confirm]');
    await expect(start).toBeHidden();
    await confirm.tap();
    await expect(page.locator('[data-break-side="opponent"]')).toHaveAttribute('aria-pressed', 'true');
    await confirm.tap();
    await expect(start).toBeEnabled();
    await expect(start).toHaveCount(1);

    // Increase the real button height to catch layouts that reserve a fixed amount of space.
    await page.addStyleTag({ content: '[data-start-set] { min-height: 84px }' });
    for (const tab of ['break', 'quick', 'detail', 'lineup']) {
      await page.locator(`[data-break-tab="${tab}"]`).tap();
      for (const width of [320, 639, 640, 1024]) {
        await page.setViewportSize({ width, height: width === 639 ? 360 : 568 });
        await expect(start).toBeInViewport({ ratio: 1 });
        const frame = page.locator('[data-set-break]');
        await expect(frame).toHaveAttribute('data-set-break', tab);
        const heading = frame.locator(':scope > header');
        const content = frame.locator('[data-preparation-content]');
        const [buttonBox, headerBox, contentBox] = await Promise.all([
          start.boundingBox(),
          heading.boundingBox(),
          content.boundingBox(),
        ]);
        await expectStandardLabels(page);
        expect(buttonBox!.height).toBeGreaterThanOrEqual(84);
        expect(contentBox!.height).toBeGreaterThan(0);
        expect(headerBox!.y + headerBox!.height).toBeLessThanOrEqual(contentBox!.y + 1);
        expect(contentBox!.y + contentBox!.height).toBeLessThanOrEqual(buttonBox!.y);
        const footer = frame.locator('footer[data-setup-actions]');
        const back = footer.locator('[data-action-slot="secondary"] [data-screen-back]');
        await expect(back).toBeInViewport({ ratio: 1 });
        await expect(footer.locator('[data-action-slot="primary"] [data-start-set]')).toHaveCount(1);
        const row = (await footer.locator('[data-action-row]').boundingBox())!;
        expect((await back.boundingBox())!.height).toBe(buttonBox!.height);
        expect((await back.boundingBox())!.x).toBeCloseTo(row.x, 0);
        expect(buttonBox!.x + buttonBox!.width).toBeCloseTo(row.x + row.width, 0);
        expect((await footer.boundingBox())!.y + (await footer.boundingBox())!.height).toBeCloseTo(
          page.viewportSize()!.height,
          0,
        );
        expect(await frame.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      }
    }
    await start.tap();
    await expect(page.locator('[data-nav="track"]')).toHaveAttribute('aria-current', 'page');
  });

  test('set break keeps lineup and roster focus across rotation (' + lang + ')', async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openApp(page, syntheticMatch({ scouted: true, points: 115 }), lang);
    await resume(page);
    await page.locator('[data-manual-end-set]').tap();
    await page.getByRole('dialog').getByRole('button').last().tap();
    await page.locator('[data-break-tab="lineup"]').tap();
    await page.locator('[data-lineup-rotate="1"]').tap();
    const rotation = page.locator('[data-lineup-rotation]');
    await expect(rotation).toHaveText('R6');
    const opener = page.locator('[data-team-roster]');
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page.locator('[inert] [data-set-break]')).toHaveCount(1);
    await page.setViewportSize({ width: 568, height: 320 });
    await page.keyboard.press('Tab');
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await dialog.locator('[data-setup-actions]').getByRole('button').click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(rotation).toHaveText('R6');
    await expect(page.locator('[data-lineup-confirm]')).toBeInViewport();
    await expect(page.locator('[data-start-set]')).toHaveCount(0);
  });

  test('calendar and draft survive rotation (' + lang + ')', async ({ isolatedPage: page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openApp(page, null, lang);
    await page.locator('[data-new-match]').click();
    const opponent = page.locator('[data-setup-opp]');
    await opponent.fill('Synthetic opponent');
    const trigger = page.locator('[data-match-date-trigger]');
    await trigger.tap();
    const calendar = page.locator('dialog[open]');
    await expect(calendar).toBeVisible();
    for (const [width, height] of [
      [320, 568],
      [568, 320],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(calendar).toBeInViewport({ ratio: 1 });
      expect((await calendar.boundingBox())!.width).toBeGreaterThanOrEqual(Math.min(width, 344));
      expect(await calendar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      const targets = await calendar
        .locator('button')
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect()).filter((box) => box.width < 44 || box.height < 44),
        );
      expect(targets).toEqual([]);
    }
    await page.keyboard.press('Escape');
    await expect(calendar).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(opponent).toHaveValue('Synthetic opponent');
    await expect(page.locator('[data-setup-go]')).toBeInViewport();
  });
}

test('next set stays below a resumed analysis and returns to preparation', async ({ isolatedPage: page }) => {
  const match = startedMatch();
  match.sets = { own: 1, opponent: 0 };
  match.setHistory = [{ own: 1, opponent: 0 }];
  match.resume = {
    version: 1,
    matchId: match.matchId!,
    set: 2,
    location: { page: 'analysis', mode: 'quick', filter: 1, betweenSets: true },
  };
  await openApp(page, match);
  // Resume goes directly to preparation. Open the saved analysis from the current match row.
  await page.locator('[data-current] [data-recent-open]').click();
  const next = page.locator('footer [data-action-slot="primary"] [data-next-set]');
  for (const [mode, width] of [
    ['quick', 320],
    ['detail', 1024],
  ] as const) {
    await page.setViewportSize({ width, height: 568 });
    await page.locator(`header [data-nav="${mode}"]`).click();
    await expect(page.locator('header [data-next-set]')).toHaveCount(0);
    await expect(next).toBeInViewport({ ratio: 1 });
    const box = (await next.boundingBox())!;
    expect(box.x + box.width / 2).toBeGreaterThan(width / 2);
    expect(box.y + box.height).toBeGreaterThan(540);
  }
  await next.tap();
  await expect(page.locator('[data-set-break]')).toBeVisible();
  await expect(next).toHaveCount(0);
});

test('team management separates cancel and save from header tools', async ({ isolatedPage: page }) => {
  await openApp(page, null);
  await page.locator('[data-home-team]').tap();
  const screen = page.locator('[data-team-management]');
  const cancel = screen.locator('footer [data-action-slot="secondary"]').getByRole('button', { name: 'Cancel' });
  const save = screen.locator('footer [data-action-slot="primary"]').getByRole('button', { name: 'Save' });
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await expectStandardLabels(page);
    await expect(save).toBeInViewport({ ratio: 1 });
    expect((await cancel.boundingBox())!.height).toBe((await save.boundingBox())!.height);
    expect((await cancel.boundingBox())!.x).toBeLessThan(width / 2);
    expect((await save.boundingBox())!.x).toBeGreaterThan(width / 2);
  }
  await cancel.tap();
  await expect(page.locator('[data-home]')).toBeVisible();
});

test.describe('desktop header controls', () => {
  test.use({ hasTouch: false, viewport: { width: 1280, height: 900 } });
  for (const lang of ['en', 'de'] as const) {
    test(
      'all header buttons use the same height before and during play (' + lang + ')',
      async ({ isolatedPage: page }) => {
        await openApp(page, liveMatch(), lang);
        const checkHeader = async () => {
          const buttons = page.locator('header button:visible, [data-analysis-header] button:visible');
          await expect(buttons.first()).toBeVisible();
          const sizes = await buttons.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
          expect([...new Set(sizes)]).toEqual([44]);
        };
        await checkHeader();
        await resume(page);
        await expect(page.locator('header [data-screen-back]')).toBeVisible();
        await expect(page.locator('header [data-manual-end-set]')).toBeVisible();
        await checkHeader();
        await expectStandardLabels(page);
        await page.locator('[data-score-change="own:1"]').click();
        await expect(page.locator('header [data-screen-back]')).toHaveCount(0);
        await checkHeader();
        for (const mode of ['quick', 'detail']) {
          await page.locator('[data-nav="' + mode + '"]').click();
          await expect(page.locator('[data-analysis-header]')).toBeVisible();
          await checkHeader();
          await expectStandardLabels(page);
        }
      },
    );
  }
});
