/**
 * Spielt alle Migrationen aus ./migrations ein (pnpm db:migrate). Für lokal, CI und Server-Start.
 * Bewusst nicht `drizzle-kit migrate`: das bricht bei SQL-Fehlern mit Exit 1 ab, ohne den Fehler zu zeigen.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { styleText } from 'node:util'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { createDb } from './client.ts'

const url = process.env.DATABASE_URL ?? 'mysql://eudef:eudef@127.0.0.1:3306/eudef?allowPublicKeyRetrieval=true'

const { db, pool } = createDb({ url, connectionLimit: 1 })
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

try {
  await migrate(db, { migrationsFolder })
  console.log(`  ${styleText('green', '✓', { stream: process.stdout })} Migrationen eingespielt`)
}
catch (error) {
  console.error(styleText(['bold', 'red'], '  ✗ Migration fehlgeschlagen', { stream: process.stderr }))
  console.error(error)
  process.exitCode = 1
}
finally {
  await pool.end()
}
