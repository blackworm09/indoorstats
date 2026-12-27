import { readFile } from 'node:fs/promises';
import { point, makeGame } from '../fixtures/game';
import { test, expect, liveMatch, startedMatch, openApp, resume, expectScore, savedMatch } from './fixtures';

test('creates a match and confirms six starters through the setup UI', async ({ isolatedPage: page }) => {
  const players = makeGame().players;
  await openApp(page, null, 'en', [
    { id: 'synthetic-team', name: 'Synthetic team', isDefault: true, subLimit: 6, players },
  ]);
  await page.locator('[data-new-match]').click();
  await page.locator('[data-setup-opp]').fill('Synthetic opponent');
  await page.locator('[data-setup-go]').click();
  await page
    .locator('[data-setup-actions]')
    .getByRole('button', { name: /Own starting lineup/ })
    .click();
  if (await page.locator('[data-set-preparation]').isVisible()) {
    await page.locator('[data-preparation-next="own"]').click();
  }
  await expect(page.locator('[data-own-lineup]')).toBeVisible();
  for (let position = 1; position <= 6; position++) {
    await page.locator('[data-own-lineup] button[data-pos="' + position + '"]').click();
    await page.getByRole('button', { name: new RegExp('^#' + position + ' ') }).click();
  }
  await page.locator('[data-lineup-go]').click();
  if (await page.locator('[data-set-preparation]').isVisible())
    await page.locator('[data-preparation-next="start"]').click();
  await page.getByRole('button', { name: 'We serve', exact: true }).click();
  await expectScore(page, 0, 0);
  await expect.poll(async () => (await savedMatch(page)).lineups[1].positions).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
});

for (const lang of ['en', 'de'] as const) {
  test('rally persists through reload and resume (' + lang + ')', async ({ isolatedPage: page }) => {
    await openApp(page, liveMatch(), lang);
    await resume(page);
    await expect(
      page.getByRole('heading', { name: lang === 'de' ? 'Gegnerische Annahme' : 'Their pass', exact: true }),
    ).toBeVisible();
    await page.locator('button[data-code="!"]').click();
    await page.locator('button[data-code="play"]').click();
    await page.locator('[data-slot="B"]').click();
    await page.locator('[data-nav="home"]').click();
    await expect(page.locator('[data-resume-btn]')).toBeVisible();
    await page.reload();
    await resume(page);
    await expect(
      page.getByRole('heading', { name: lang === 'de' ? 'Unser Angriff' : 'Our attack', exact: true }),
    ).toBeVisible();
    await page.locator('button[data-code="kill"]').click();
    await expectScore(page, 1, 0);
    await expect.poll(async () => (await savedMatch(page)).pending).toBeNull();
    await page.locator('[data-undo-rally]').click();
    await expectScore(page, 0, 0);
    await page.locator('[data-redo-rally]').click();
    await expectScore(page, 1, 0);
  });
}

test('moves a legal substitute onto court and configures a libero', async ({ isolatedPage: page }) => {
  const state = startedMatch();
  state.players[2].role = 'middle';
  state.players.push(
    { id: 'G', name: 'G', number: '7', role: 'outside' },
    { id: 'L', name: 'L', number: '8', role: 'libero' },
  );
  await openApp(page, state);
  await resume(page);
  await page.locator('[data-open-team="own"]').click();
  const sheet = page.locator('[data-live-team="own"]');
  await sheet.locator('[data-team-slot="2"]').click();
  await sheet.locator('[data-bench-player="G"]').click();
  await expect(sheet.locator('[data-team-slot="2"]')).toContainText('7');
  await sheet.locator('[data-libero-choice="L"]').click();
  await expect(sheet.locator('[data-libero-choice="L"]')).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect
    .poll(async () => (await savedMatch(page)).events.map((event) => event.kind))
    .toEqual(['point', 'sub', 'libero']);
  await expectScore(page, 1, 0);
});

test('finishes a set and opens the next-set preparation', async ({ isolatedPage: page }) => {
  const state = liveMatch();
  state.lineups[1].firstServe = 'opponent';
  state.events = [
    ...Array.from({ length: 24 }, (_, i) => point('own-' + i, 'own')),
    ...Array.from({ length: 20 }, (_, i) => point('opp-' + i, 'opponent')),
  ];
  await openApp(page, state);
  await resume(page);
  await expectScore(page, 24, 20);
  await page.locator('[data-their-serve-error]').click();
  await expectScore(page, 25, 20);
  await page.locator('[data-set-end-confirm]').click();
  await expect.poll(async () => (await savedMatch(page)).setHistory).toEqual([{ own: 25, opponent: 20 }]);
  await expect(page.locator('[data-pause="setBreak"]')).toBeVisible();
  await page.locator('[data-next-set]').click();
  await expect(page.locator('[data-own-lineup], [data-set-preparation]')).toBeVisible();
});

test('opens analysis and downloads a synthetic CSV report', async ({ isolatedPage: page }) => {
  const state = liveMatch();
  state.events = [point('own-1', 'own')];
  await openApp(page, state);
  await resume(page);
  await page.locator('[data-nav="quick"]').click();
  await expect(page.locator('[data-nav="quick"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('[data-nav="detail"]').click();
  await expect(page.locator('[data-nav="detail"]')).toHaveAttribute('aria-current', 'page');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export (CSV)' }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  expect(await readFile(await csv.path(), 'utf8')).toContain('Synthetic opponent');
});
