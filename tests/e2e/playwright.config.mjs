import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT) || 4179;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0, // a flaky test is a bug to fix, not to hide
  workers: 4, // the axe scans are CPU-bound: more workers only slow each other down
  timeout: 120_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: 'chromium',
    viewport: { width: 1280, height: 900 },
    serviceWorkers: 'block', // always test the files on disk, never a cached copy
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'node server.mjs',
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false
  }
});
