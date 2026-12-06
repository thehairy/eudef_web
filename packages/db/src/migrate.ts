/**
 * Spielt alle Migrationen aus ./migrations ein (pnpm db:migrate). Für lokal, CI und Server-Start.
 * Bewusst nicht `drizzle-kit migrate`: das bricht bei SQL-Fehlern mit Exit 1 ab, ohne den Fehler zu zeigen.
 * Eine Datenbank-Sperre (GET_LOCK) sorgt dafür, dass gleichzeitig startende Prozesse (Passenger auf dem Webhosting)
 * nacheinander migrieren; der zweite findet dann nichts mehr zu tun.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { styleText } from 'node:util'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { createDb, describeDatabaseUrl } from './client.ts'

const source = process.env.DATABASE_URL ? 'DATABASE_URL' : process.env.NUXT_DATABASE_URL ? 'NUXT_DATABASE_URL' : 'Standard (lokal)'
const url = process.env.DATABASE_URL || process.env.NUXT_DATABASE_URL || 'mysql://eudef:eudef@127.0.0.1:3306/eudef?allowPublicKeyRetrieval=true'
console.log(`  Datenbank aus ${source}: ${describeDatabaseUrl(url)}`)

// Eine Verbindung: Sperre und Migration laufen in derselben Sitzung
const { db, pool } = createDb({ url, connectionLimit: 1 })
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

try {
  const [rows] = await db.execute(sql`SELECT GET_LOCK('eudef_migrate', 120) AS got`) as unknown as [Array<{ got: number | null }>]
  if (rows[0]?.got !== 1) throw new Error('Sperre eudef_migrate nicht erhalten (läuft eine andere Migration?)')
  await migrate(db, { migrationsFolder })
  await db.execute(sql`SELECT RELEASE_LOCK('eudef_migrate')`)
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
