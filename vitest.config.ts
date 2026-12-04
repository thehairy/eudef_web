import { defineConfig } from 'vitest/config'

/** Unit-Tests der Pakete. Browser-Abläufe laufen mit Playwright in apps/web. */
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'domain', root: './packages/domain', include: ['test/**/*.test.ts'] } },
      { test: { name: 'db', root: './packages/db', include: ['test/**/*.test.ts'] } },
      { test: { name: 'import', root: './tools/import', include: ['test/**/*.test.ts'] } },
    ],
  },
})
