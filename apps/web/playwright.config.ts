import { defineConfig, devices } from '@playwright/test'

/**
 * Browser-Tests gegen den gebauten Server (`pnpm build` vorher).
 * Lokal mit vorinstalliertem Chromium: PW_CHROMIUM_PATH=/pfad/zu/chromium pnpm test:e2e
 */
const executablePath = process.env.PW_CHROMIUM_PATH

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: executablePath ? { executablePath } : {} } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: executablePath ? { executablePath } : {} } },
  ],
  webServer: {
    command: 'node .output/server/index.mjs',
    url: 'http://127.0.0.1:3000/api/health',
    reuseExistingServer: !process.env.CI,
    env: { HOST: '127.0.0.1', PORT: '3000' },
  },
})
