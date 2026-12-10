import { defineConfig, devices } from '@playwright/test'
import { GUILD_ID, MEMBER_ROLE_ID, MOCK_PORT } from './tests/e2e/support/fixtures.ts'

/**
 * Browser-Tests gegen den gebauten Server (`pnpm build` vorher) und eine Discord-Attrappe.
 * Login-Abläufe brauchen eine Datenbank (DATABASE_URL); ohne laufen nur die übrigen Tests.
 * Lokal mit vorinstalliertem Chromium: PW_CHROMIUM_PATH=/pfad/zu/chromium pnpm test:e2e
 */
const executablePath = process.env.PW_CHROMIUM_PATH
const mock = `http://127.0.0.1:${MOCK_PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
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
  webServer: [
    {
      command: 'node tests/e2e/support/discord-mock.ts',
      url: `${mock}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node .output/server/index.mjs',
      url: 'http://127.0.0.1:3000/api/health',
      reuseExistingServer: !process.env.CI,
      env: {
        HOST: '127.0.0.1',
        PORT: '3000',
        NUXT_DISCORD_CLIENT_ID: 'e2e-client',
        NUXT_DISCORD_CLIENT_SECRET: 'e2e-secret',
        NUXT_DISCORD_GUILD_ID: GUILD_ID,
        NUXT_DISCORD_MEMBER_ROLE_IDS: MEMBER_ROLE_ID,
        NUXT_DISCORD_API_BASE: `${mock}/api`,
        NUXT_DISCORD_AUTHORIZE_URL: `${mock}/oauth2/authorize`,
        NUXT_SESSION_COOKIE_SECURE: 'false',
        NUXT_SECRET_KEY: 'e2e-schluessel-nur-fuer-browser-tests-0123456789',
        NUXT_PUBLIC_DISCORD_INVITE: `${mock}/invite`,
        NUXT_PUBLIC_TEAMSPEAK_ADDRESS: 'ts.example.invalid',
        NUXT_GITHUB_API_BASE: `${mock}/github`,
        NUXT_STEAM_API_BASE: `${mock}/steam`,
        NUXT_STEAM_OPENID_URL: `${mock}/steam/openid/login`,
        NUXT_PLANOPS_BASE: `${mock}/planops`,
        NUXT_GITHUB_REPO: 'muster/portal',
        // Die TeamSpeak-Attrappe kennt keinen Flood-Schutz
        TS_QUERY_MIN_INTERVAL_MS: '0',
        // Nur, damit Umfang und Migrationen je PR geladen werden; die Attrappe prüft ihn nicht
        NUXT_GITHUB_TOKEN: 'e2e-token',
        // 02 Deploy: Stand des Portals wie aus der Datei VERSION (Deploy-PR #6 der GitHub-Attrappe)
        EUDEF_BUILD: `${'d6'.padEnd(40, '6')} 2026-12-05T13:02:40Z`,
        EUDEF_MIGRATE_MS: '840',
        // 10 Rechenregeln: Probe-Version der Stundenberechnung, die wie Version 1 rechnet (Schatten und Umschalten testen)
        EUDEF_CALC_PROBE: '1',
      },
    },
  ],
})
