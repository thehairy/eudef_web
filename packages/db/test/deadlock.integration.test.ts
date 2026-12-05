/**
 * Zwei Transaktionen sperren dieselben Zeilen in umgekehrter Reihenfolge → MySQL bricht eine mit Deadlock ab.
 * createDb wiederholt sie, deshalb kommen beide durch. Ohne DATABASE_URL übersprungen.
 */
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, isDeadlock } from '../src/client.ts'

const url = process.env.DATABASE_URL
const table = sql.raw(`deadlock_probe_${Date.now().toString(36)}`)

describe.skipIf(!url)('Transaktionen bei Deadlock', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })

  beforeAll(async () => {
    await db.execute(sql`create table ${table} (id int primary key, n int not null)`)
    await db.execute(sql`insert into ${table} values (1, 0), (2, 0)`)
  })
  afterAll(async () => {
    await db.execute(sql`drop table if exists ${table}`)
    await pool.end()
  })

  it('wiederholt die abgebrochene Transaktion, beide Änderungen landen', async () => {
    let runs = 0
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
    const cross = (first: number, second: number) => db.transaction(async (tx) => {
      runs++
      await tx.execute(sql`update ${table} set n = n + 1 where id = ${first}`)
      await wait(150)
      await tx.execute(sql`update ${table} set n = n + 1 where id = ${second}`)
    })
    await Promise.all([cross(1, 2), cross(2, 1)])
    expect(runs).toBeGreaterThan(2)
    const [rows] = await db.execute(sql`select n from ${table} order by id`) as unknown as [{ n: number }[]]
    expect(rows.map(r => r.n)).toEqual([2, 2])
  })

  it('erkennt Deadlocks auch als cause', () => {
    expect(isDeadlock(new Error('x', { cause: { code: 'ER_LOCK_DEADLOCK' } }))).toBe(true)
    expect(isDeadlock(new Error('x', { cause: { code: 'ER_DUP_ENTRY' } }))).toBe(false)
  })
})
