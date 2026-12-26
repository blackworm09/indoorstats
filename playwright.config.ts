import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  timeout: 45_000,
  reporter: 'list',
  updateSnapshots: 'none',
  snapshotPathTemplate:
    process.env.VISUAL_CANDIDATES === '1'
      ? '{testDir}/../../playwright-report/visual-candidates/{platform}/{arg}{ext}'
      : '{testDir}/visual-references/{platform}/{arg}{ext}',
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      threshold: 0.1,
      maxDiffPixelRatio: 0.001,
    },
  },
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:41732',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'vite preview --host 127.0.0.1 --port 41732 --strictPort',
    url: 'http://127.0.0.1:41732',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
