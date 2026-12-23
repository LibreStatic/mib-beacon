import { defineConfig } from '@playwright/test';

// Visual regression only. Run through `pnpm visual:test` or `pnpm visual:update`, which
// render in the pinned container; see docs/VISUAL-REGRESSION.md.
export default defineConfig({
  testDir: 'dev/visual',
  testMatch: 'screenshots.spec.ts',
  outputDir: 'dev/visual/results/artifacts',
  snapshotPathTemplate: 'dev/visual/baselines/{arg}{ext}',
  // A missing baseline fails instead of being written; only visual:update writes.
  updateSnapshots: 'none',
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  workers: 3,
  retries: 0,
  timeout: 90_000,
  reporter: [['list'], ['html', { outputFolder: 'dev/visual/results/report', open: 'never' }]],
  expect: {
    timeout: 20_000,
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', maxDiffPixels: 0, threshold: 0.1 },
  },
  use: {
    browserName: 'chromium',
    // The full Chromium build rasterises text far more repeatably than the headless shell.
    channel: 'chromium',
    deviceScaleFactor: 1,
    timezoneId: 'UTC',
    locale: 'en-US',
    launchOptions: { args: ['--disable-gpu', '--font-render-hinting=none'] },
  },
});
