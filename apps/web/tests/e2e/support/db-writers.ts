import { inArray, schema as s } from '@eudef/db'
import { callsignOf } from './fixtures.ts'
import { openDb } from './seed.ts'

/**
 * Schreib-Liste der Datenbank (dev.dbWriters) für die E2E-Tests: immer dieselbe Menge, damit parallele Specs
 * (dev-dbwrite, dev-dbarma, deploy mit Sicherung) sich die Liste nicht gegenseitig wegnehmen.
 */
export async function allowDbWriters() {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    const names = (['dbwriter', 'dbarma', 'deployer'] as const).flatMap(k => [1, 2].map(v => callsignOf(k, v as 1 | 2)))
    const ids = (await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.callsign, names))).map(m => m.id)
    const value = { ids }
    await db.insert(s.setting).values({ key: 'dev.dbWriters', value }).onDuplicateKeyUpdate({ set: { value } })
  }
  finally {
    await pool.end()
  }
}
