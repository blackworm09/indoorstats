import type { Locator } from '@playwright/test';
import { syntheticMatch } from '../fixtures/syntheticMatch';
import { makeGame, point } from '../fixtures/game';
import { expect, liveMatch, openApp, resume, startedMatch, test } from './fixtures';

test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });

// Check the individual box. Scrollable parents can hide local text overflow.
async function expectContentFits(buttons: Locator) {
  await expect(buttons.first()).toBeVisible();
  const clipped = await buttons.evaluateAll((nodes) =>
    nodes
      .filter((node) => node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)
      .map((node) => node.textContent),
  );
  expect(clipped).toEqual([]);
}

// A word can break mid-letter even when the element has no scroll overflow.
async function expectWholeWords(labels: Locator) {
  await expect(labels.first()).toBeVisible();
  const broken = await labels.evaluateAll((nodes) =>
    nodes.flatMap((node) => {
      const words: string[] = [];
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        if (!text.parentElement?.getClientRects().length) continue;
        for (const match of (text.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(text, match.index!);
          range.setEnd(text, match.index! + match[0].length);
          if (range.getClientRects().length > 1) words.push(match[0]);
        }
      }
      return words;
    }),
  );
  expect(broken).toEqual([]);
}

test('German ratings fit each target at narrow phone widths', async ({ isolatedPage: page }) => {
  await openApp(page, liveMatch(), 'de');
  await resume(page);
  const ratings = page.locator('button[data-code] > span:last-child');
  for (const step of ['pass', 'attack', 'choice']) {
    if (step === 'attack') await page.locator('[data-code="!"]').tap();
    if (step === 'choice') await page.locator('[data-code="play"]').tap();
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const targets = page.locator('button[data-code]');
      await expectContentFits(targets);
      await targets.first().evaluate((node) => node.scrollIntoView({ block: 'center' }));
      const missed = await targets.evaluateAll((nodes) =>
        nodes
          .filter((node) => {
            const box = node.getBoundingClientRect();
            return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') !== node;
          })
          .map((node) => node.getAttribute('data-code')),
      );
      expect(missed).toEqual([]);
      await expectWholeWords(ratings);
    }
  }
});

test('opponent share and negative efficiency remain inside the court row', async ({ isolatedPage: page }) => {
  await openApp(page, syntheticMatch({ scouted: true, points: 115 }), 'de');
  await resume(page);
  const tiles = page.locator('[data-opp-slot]');
  await expect(tiles.filter({ hasText: /EFF.*100%/ }).first()).toBeVisible();
  await expectContentFits(tiles);
});

test('short step labels preserve the target and the wide team context', async ({ isolatedPage: page }) => {
  await openApp(page, null, 'de', [
    { id: 'a', name: 'Synthetic team', isDefault: true, subLimit: 6, players: makeGame().players },
  ]);
  await page.locator('[data-new-match]').tap();
  await page.locator('[data-setup-opp]').fill('Synthetic opponent');
  await page.locator('[data-setup-go]').tap();
  const footer = page.locator('footer');
  const next = footer.locator('[data-action-slot="primary"] button');
  await expect(next).toHaveAccessibleName('Eigene Startsechs');
  await expectWholeWords(footer.locator('button'));
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(next).toHaveAccessibleName(/Eigene Startaufstellung .* Synthetic team/);
  await page.setViewportSize({ width: 320, height: 568 });
  await next.tap();
  await expect(page.locator('[data-first-lineup]')).toBeVisible();
  await expectWholeWords(footer.locator('button'));
});

test('German cancel fits the delete dialog without splitting the word', async ({ isolatedPage: page }) => {
  await openApp(page, startedMatch(), 'de');
  await page.locator('[data-recent-delete]').tap();
  const cancel = page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' });
  await expectWholeWords(cancel);
  await cancel.tap();
  await expect(page.locator('[data-resume-btn]')).toBeVisible();
});

test('team selection and creation share the standard label size', async ({ isolatedPage: page }) => {
  await openApp(page, null, 'en', [
    { id: 'a', name: 'Synthetic team', isDefault: true, subLimit: 6, players: makeGame().players },
  ]);
  await page.locator('[data-home-team]').tap();
  for (const name of [/Synthetic team/i, /^\+ Team$/i]) {
    await expect(page.getByRole('button', { name }).first()).toHaveCSS('font-size', '14px');
  }
});

test('final confirmation keeps words intact and all match-end actions use one size', async ({ isolatedPage: page }) => {
  const state = liveMatch();
  state.sets = { own: 2, opponent: 0 };
  state.setHistory = [
    { own: 25, opponent: 14 },
    { own: 25, opponent: 19 },
  ];
  state.lineups[3] = { ...state.lineups[1], firstServe: 'opponent' };
  state.resume!.set = 3;
  state.events = Array.from({ length: 24 }, (_, i) => point('p' + i, 'own', 3));
  await openApp(page, state, 'de');
  await resume(page);
  await page.locator('[data-score-change="own:1"]').tap();
  await expectWholeWords(page.locator('[role="dialog"] [data-action-row] button'));
  await page.locator('[data-set-end-confirm]').tap();
  await page.locator('[data-analysis-header]').waitFor();
  await page.locator('[data-screen-back]').tap();
  const actions = page.getByRole('button', { name: 'Analyse', exact: true }).locator('..').getByRole('button');
  await expect(actions).toHaveCount(3);
  for (const action of await actions.all()) {
    await expect(action).toHaveCSS('font-size', '16px');
    await expect(action).toHaveCSS('min-height', '56px');
  }
});
