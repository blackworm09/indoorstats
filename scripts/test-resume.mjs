import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import console from 'node:console';
import process from 'node:process';

const origin = 'http://127.0.0.1:41731';
const suites = { 'team-resume': 14, 'draft-protection': 24, 'final-fix': 28 };

async function checkSuite(browser, name, count) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(origin + '/')
        ? route.continue()
        : route.abort(),
    );
    await page.goto(origin + '/tests/browser/ids-146-' + name + '.html');
    const result = page.locator('#result');
    await result.filter({ hasText: /STOP:|GREEN PASS/ }).waitFor({ timeout: 240000 });
    const report = await result.innerText();
    console.log(name, report);
    if (
      errors.length ||
      !report.endsWith('GREEN PASS') ||
      !report.includes('\n' + count + ' PASS / 0 EXPECTED RED / 0 UNEXPECTED\n')
    ) {
      throw new Error(name + ' failed. ' + errors.join('\n'));
    }
  } finally {
    await page.close();
  }
}

const server = await createServer({
  server: { host: '127.0.0.1', port: 41731, strictPort: true, open: false, hmr: false },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  for (const [name, count] of Object.entries(suites)) {
    try {
      await checkSuite(browser, name, count);
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
