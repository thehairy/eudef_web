import { defineConfig } from 'vitest/config'

/** Unit-Tests der Pakete. Browser-Abläufe laufen mit Playwright in apps/web. */
export default defineConfig({
  test: {
    // Die Datenbank-Tests teilen sich eine MySQL; der Import ersetzt Organigramm und Rechte. Daher Dateien nacheinander.
    fileParallelism: false,
    projects: [
      { test: { name: 'domain', root: './packages/domain', include: ['test/**/*.test.ts'] } },
      { test: { name: 'db', root: './packages/db', include: ['test/**/*.test.ts'] } },
      { test: { name: 'import', root: './tools/import', include: ['test/**/*.test.ts'] } },
      // Die TeamSpeak-Attrappe kennt keinen Flood-Schutz: ohne die 350 ms Pause je Befehl ~40 s schneller
      { test: { name: 'web', root: './apps/web', include: ['tests/unit/**/*.test.ts'], env: { TS_QUERY_MIN_INTERVAL_MS: '0' } } },
      { test: { name: 'accounts', root: './tools/accounts', include: ['test/**/*.test.ts'] } },
    ],
  },
})
