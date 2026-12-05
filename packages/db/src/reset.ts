/**
 * Lokale Datenbank leeren und neu migrieren (pnpm db:reset --yes), z. B. um den Import von vorn zu testen.
 * Löscht alle Tabellen der Datenbank aus DATABASE_URL, auch Konten, Sitzungen und Discord-Zuordnungen.
 * Läuft nur gegen localhost/127.0.0.1 und nur mit --yes.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { createDb } from './client.ts'

const url = process.env.DATABASE_URL ?? 'mysql://eudef:eudef@127.0.0.1:3306/eudef?allowPublicKeyRetrieval=true'
const { hostname, pathname } = new URL(url)
const database = decodeURIComponent(pathname.replace(/^\//, ''))

if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname)) {
  console.error(`Abbruch: db:reset läuft nur gegen eine lokale Datenbank (DATABASE_URL zeigt auf ${hostname}).`)
  process.exit(1)
}
if (!process.argv.includes('--yes')) {
  console.error(`Löscht ALLE Tabellen in „${database}“ auf ${hostname} (auch Konten und Discord-Zuordnungen) und migriert neu.`)
  console.error('Zum Ausführen: pnpm db:reset --yes')
  process.exit(1)
}

const { db, pool } = createDb({ url, connectionLimit: 1 })
try {
  const conn = await pool.getConnection()
  try {
    const [rows] = await conn.query('SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE()')
    const tables = (rows as { name: string }[]).map(r => r.name)
    await conn.query('SET FOREIGN_KEY_CHECKS = 0')
    for (const t of tables) await conn.query(`DROP TABLE \`${t.replace(/`/g, '``')}\``)
    await conn.query('SET FOREIGN_KEY_CHECKS = 1')
    console.log(`${tables.length} Tabellen gelöscht.`)
  }
  finally {
    conn.release()
  }
  await migrate(db, { migrationsFolder: join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations') })
  console.log('Migrationen eingespielt. Weiter mit: pnpm data:import (und ggf. pnpm accounts)')
}
catch (error) {
  console.error('Zurücksetzen fehlgeschlagen:', error)
  process.exitCode = 1
}
finally {
  await pool.end()
}
