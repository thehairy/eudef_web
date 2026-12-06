/**
 * „Vergangene Einsätze & AAR“ (MI-04): Liste zeigt nicht mehr nur die letzten 30, sondern lädt seitenweise nach
 * und lässt sich durchsuchen. Gegen eine echte MySQL, ohne DATABASE_URL übersprungen. Nur erfundene Einsätze.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, inArray, like, schema as s } from '@eudef/db'
import { missionList, pastOperations, PAST_PAGE } from '../../server/lib/mission-view.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Vergangene Einsätze seitenweise', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `p${Date.now().toString(36)}`
  const N = PAST_PAGE + 7
  let zeusId = 0
  let eventNo = 0

  beforeAll(async () => {
    zeusId = (await db.insert(s.member).values({ callsign: `${tag}-Zeusmeister` }))[0].insertId
    eventNo = 900_000_000 + Math.floor(Math.random() * 90_000_000)
    for (let i = 0; i < N; i++) {
      const date = new Date(Date.UTC(1990, 0, 1 + i)).toISOString().slice(0, 10)
      const id = (await db.insert(s.operation).values({
        type: 'main_event', title: `${tag} Einsatz ${i}`, date, mapName: i === 3 ? `${tag}-Sonderkarte` : 'Testinsel', eventNo: i === 5 ? eventNo : null,
      }))[0].insertId
      if (i === 7) await db.insert(s.operationZeus).values({ operationId: id, position: 1, memberId: zeusId })
    }
  })

  afterAll(async () => {
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [zeusId]))
    await pool.end()
  })

  it('lädt alle Einsätze seitenweise, neueste zuerst, ohne Doppelte', async () => {
    const p1 = await pastOperations(db, { q: tag })
    expect(p1.total).toBe(N)
    expect(p1.items).toHaveLength(PAST_PAGE)
    expect(p1.items[0]!.title).toBe(`${tag} Einsatz ${N - 1}`)
    const p2 = await pastOperations(db, { q: tag, offset: PAST_PAGE })
    expect(p2.items).toHaveLength(N - PAST_PAGE)
    expect(p2.items.at(-1)!.title).toBe(`${tag} Einsatz 0`)
    const ids = new Set([...p1.items, ...p2.items].map(p => p.id))
    expect(ids.size).toBe(N)
  })

  it('sucht nach Karte, Hauptzeus und Event-Nummer', async () => {
    expect((await pastOperations(db, { q: `${tag}-Sonderkarte` })).items.map(p => p.title)).toEqual([`${tag} Einsatz 3`])
    const z = await pastOperations(db, { q: `${tag}-Zeusmeister` })
    expect(z.items.map(p => [p.title, p.zeus])).toEqual([[`${tag} Einsatz 7`, `${tag}-Zeusmeister`]])
    expect((await pastOperations(db, { q: `#${eventNo}` })).items.map(p => p.title)).toEqual([`${tag} Einsatz 5`])
    // Platzhalter werden wörtlich gesucht
    expect((await pastOperations(db, { q: `${tag}%` })).total).toBe(0)
  })

  it('Missionsliste liefert die erste Seite und die Gesamtzahl', async () => {
    const list = await missionList(db, { memberId: zeusId, permissions: [] })
    expect(list.past.length).toBeLessThanOrEqual(PAST_PAGE)
    expect(list.pastTotal).toBeGreaterThanOrEqual(N)
  })
})
