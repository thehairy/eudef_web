/**
 * Online-Status im Portal gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, inArray, schema as s } from '@eudef/db'
import { portalOnline, presenceOf, recordPresence } from '../../server/lib/presence.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Online-Status gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pr${Date.now().toString(36)}`
  const ids: Record<'muster' | 'probe' | 'weg' | 'alt', number> = { muster: 0, probe: 0, weg: 0, alt: 0 }
  const now = new Date()
  const ago = (min: number) => new Date(now.getTime() - min * 60_000)

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) {
      ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}`, dischargedOn: k === 'alt' ? '2026-01-01' : null }))[0].insertId
    }
  })

  afterAll(async () => {
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await pool.end()
  })

  it('Herzschlag mit und ohne Eingabe: grün, gelb, grau', async () => {
    await recordPresence(db, ids.muster, true, ago(1))
    await recordPresence(db, ids.probe, true, ago(10))
    await recordPresence(db, ids.probe, false, ago(0.5)) // Fenster offen, aber seit 10 Minuten keine Eingabe
    await recordPresence(db, ids.weg, true, ago(4)) // Tab zu
    await recordPresence(db, ids.alt, true, ago(1)) // entlassen

    const map = await presenceOf(db, Object.values(ids), now)
    expect(map.get(ids.muster)?.state).toBe('online')
    expect(map.get(ids.probe)?.state).toBe('idle')
    expect(map.get(ids.probe)?.lastActiveAt?.getTime()).toBe(ago(10).getTime())
    expect(map.get(ids.weg)?.state).toBe('offline')

    const list = (await portalOnline(db, now)).filter(m => m.callsign.startsWith(tag))
    expect(list.map(m => [m.callsign, m.state])).toEqual([[`${tag}-muster`, 'online'], [`${tag}-probe`, 'idle']])
  })

  it('Eingabe nach der Pause macht sofort wieder grün', async () => {
    await recordPresence(db, ids.probe, true, now)
    expect((await presenceOf(db, [ids.probe], now)).get(ids.probe)?.state).toBe('online')
  })
})
