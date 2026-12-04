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
      { test: { name: 'web', root: './apps/web', include: ['tests/unit/**/*.test.ts'] } },
      { test: { name: 'accounts', root: './tools/accounts', include: ['test/**/*.test.ts'] } },
    ],
  },
})
