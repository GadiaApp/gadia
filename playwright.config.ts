import { defineConfig, devices } from '@playwright/test';

const URL = 'http://127.0.0.1:3399';
const phone = { viewport: { width: 360, height: 740 }, hasTouch: true };

/**
 * Chromium on the computer of a developer. The CI adds the two others, with E2E_ALL=1.
 */
export default defineConfig({
  testDir: 'e2e',
  outputDir: '.e2e/results',
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: {
    baseURL: URL,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'computer',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    { name: 'phone', use: { ...devices['Desktop Chrome'], ...phone } },
    ...(process.env['E2E_ALL']
      ? [
          { name: 'firefox', use: devices['Desktop Firefox'] },
          { name: 'webkit', use: { ...devices['Desktop Safari'], ...phone } },
        ]
      : []),
  ],
  webServer: {
    command: 'bash e2e/start-server.sh',
    url: `${URL}/api/health/ready`,
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
