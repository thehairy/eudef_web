/**
 * Dashboard-Rückblick „seit deinem letzten Besuch“ gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { dashboardRecap } from '../../server/lib/dashboard-recap.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Dashboard-Rückblick gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `dr${Date.now().toString(36)}`
  const ids: Record<'leser' | 'neu' | 'alt', number> = { leser: 0, neu: 0, alt: 0 }
  const now = new Date()
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000)

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, dischargedOn: k === 'alt' ? '2026-01-01' : null }))[0].insertId
    }
    const day = now.toISOString().slice(0, 10)
    await db.insert(s.recordEntry).values([
      // Eintritt im Portal: erscheint; Import und Ausgeschiedene nicht
      { memberId: ids.neu, date: day, kind: 'EINTRITT', text: 'Eintritt', createdAt: h(-1) },
      { memberId: ids.neu, date: day, kind: 'EINTRITT', text: 'Import', importRef: `${tag}-imp`, createdAt: h(-1) },
      { memberId: ids.alt, date: day, kind: 'EINTRITT', text: 'Eintritt', createdAt: h(-1) },
      // Sanktionen bleiben draußen
      { memberId: ids.neu, date: day, kind: 'SANKTION', text: 'Verwarnung', createdAt: h(-1) },
    ])
  })

  afterAll(async () => {
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  const mine = (items: { text: string }[]) => items.filter(i => i.text.includes(tag)).map(i => i.text)

  it('erster Besuch: letzte 7 Tage, nur passende Ereignisse', async () => {
    const r = await dashboardRecap(db, ids.leser, now)
    expect(r.firstVisit).toBe(true)
    expect(r.since.getTime()).toBe(now.getTime() - 7 * 864e5)
    expect(mine(r.items)).toEqual([`Willkommen, ${tag}-neu`])
    expect(r.items.find(i => i.text.includes(tag))?.fresh).toBe(true)
    expect(r.me).toEqual({ operations: 0, hours: 0, feedback: 0, perWeek: Array.from({ length: 10 }, () => 0) })
  })

  it('Neuladen im selben Besuch behält die Grenze, ein neuer Besuch nach 2 h nimmt den letzten Aufruf', async () => {
    const again = await dashboardRecap(db, ids.leser, h(1))
    expect(again.firstVisit).toBe(false)
    expect(again.since.getTime()).toBe(now.getTime() - 7 * 864e5)
    expect(again.items.find(i => i.text.includes(tag))?.fresh).toBe(true)

    const later = await dashboardRecap(db, ids.leser, h(4))
    expect(later.since.getTime()).toBe(h(1).getTime())
    // Der Eintritt liegt vor der neuen Grenze: nur noch als älterer Eintrag zum Auffüllen
    expect(later.items.find(i => i.text.includes(tag))?.fresh).toBe(false)

    const [row] = await db.select().from(s.memberPresence).where(eq(s.memberPresence.memberId, ids.leser))
    expect(row?.dashboardSeenAt?.getTime()).toBe(h(4).getTime())
  })
})
