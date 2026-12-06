/**
 * 03.3 Beförderungen gegen eine echte MySQL: Stand aller Mitglieder, „fehlt noch“, vormerken, ablehnen mit Begründung,
 * Ablehnung aufheben, Vormerkung zurückziehen. Ohne DATABASE_URL übersprungen. Nur erfundene Personen und Ränge.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { clearRejection, missingParts, planFromOverview, promotionOverview, rejectFromOverview, withdrawFromOverview } from '../../server/lib/promotion-overview.ts'
import { loadPromotionAreaLabels, promote } from '../../server/lib/promotions.ts'

const url = process.env.DATABASE_URL

describe('missingParts', () => {
  it('nennt je offener Anforderung, was fehlt', () => {
    expect(missingParts([
      { short: '+KI 4,5/10', label: '', met: false, manual: false, have: 4.5, need: 10, unit: 'h' },
      { short: 'T 20/30', label: '', met: false, manual: false, have: 20, need: 30, unit: 'd', days: true },
      { short: 'ΣKI 300/100', label: '', met: true, manual: false, have: 300, need: 100, unit: 'h' },
      { short: '✎ Lehrgang', label: '', met: false, manual: true },
      { short: 'Fhr —/5', label: '', met: false, manual: false, have: null, need: 5, unit: 'h' },
    ])).toEqual(['+KI 5,5 h', 'T 10 Tage', 'Fhr ohne Stichtag'])
  })
})

describe.skipIf(!url)('03.3 Beförderungen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `bo${Date.now().toString(36)}`
  const pc = Math.random().toString(36).slice(2, 5).toUpperCase()
  const ids: Record<string, number> = {}
  const PEOPLE = ['chef', 'bereit', 'arbeit', 'anwaerter']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.chef!, callsign: `${tag}-chef` })
  const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)
  const row = async (key: string) => (await promotionOverview(db)).rows.find(r => r.id === ids[key])
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }

  beforeAll(async () => {
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Mannschaft`, sort: 90 }))
    ids.cand = (await db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, 'Anwärter')))[0]?.id
      ?? await insertId(db.insert(s.career).values({ name: 'Anwärter', sort: 0 }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: `${tag}`.slice(0, 16), name: `${tag} Gruppe`, color: '#777777', sort: 90 }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: pc, name: `${tag} Tabelle`, careerId: ids.career, sort: 90 }))
    const rank = (name: string, sort: number, kiHours: number) => insertId(db.insert(s.rank).values({ trackId: ids.track!, groupId: ids.group!, name: `${tag} ${name}`, sort, kiHours }))
    ids.r0 = await rank('Schütze', 0, 0)
    ids.r1 = await rank('Gefreiter', 1, 0)
    ids.r2 = await rank('Obergefreiter', 2, 10)
    const at = { chef: ids.r2, bereit: ids.r0, arbeit: ids.r1, anwaerter: ids.r0 } as Record<string, number>
    for (const k of PEOPLE) {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, careerId: k === 'anwaerter' ? ids.cand : ids.career, rankId: at[k], lastPromotionOn: day(-100), joinedOn: day(-200) }))
    }
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(like(s.career.name, `${tag}%`))
    await pool.end()
  })

  it('zeigt Stand und Fehlendes, ohne Anwärter', async () => {
    const ready = await row('bereit')
    expect(ready).toMatchObject({ status: 'faellig', next: { id: ids.r1 }, plan: null, rejection: null })
    const work = await row('arbeit')
    expect(work).toMatchObject({ status: 'arbeit', next: { id: ids.r2 } })
    /* Kürzel aus 06.2: in der gemeinsamen Test-DB nicht zwingend „KI“ */
    expect(work!.missing).toEqual([`+${(await loadPromotionAreaLabels(db)).ki.code} 10 h`])
    expect(await row('anwaerter')).toBeUndefined()
  })

  it('vormerken nur bei erfüllten Voraussetzungen, zurückziehen geht', async () => {
    await expectError(planFromOverview(db, actor(), ids.arbeit!), 400, 'Voraussetzungen')
    await planFromOverview(db, actor(), ids.bereit!)
    const r = await row('bereit')
    expect(r!.plan).toMatchObject({ to: `${tag} Gefreiter`, kind: 'regular', by: `${tag}-chef` })
    await expectError(rejectFromOverview(db, actor(), ids.bereit!, 'zu früh'), 409)
    await withdrawFromOverview(db, actor(), ids.bereit!, r!.plan!.id, { direct: false })
    expect((await row('bereit'))!.plan).toBeNull()
  })

  it('ablehnen braucht eine Begründung, gilt bis zur Beförderung oder zum Aufheben', async () => {
    await expectError(rejectFromOverview(db, actor(), ids.bereit!, '  '), 400, 'Begründung')
    await rejectFromOverview(db, actor(), ids.bereit!, 'Verhalten im Einsatz')
    expect((await row('bereit'))!.rejection).toMatchObject({ reason: 'Verhalten im Einsatz', by: `${tag}-chef` })
    const reqs = await db.select().from(s.promotionRequest).where(eq(s.promotionRequest.memberId, ids.bereit!))
    expect(reqs).toHaveLength(1)
    expect(reqs[0]).toMatchObject({ operationId: null, status: 'rejected', toRankId: ids.r1 })

    await clearRejection(db, actor(), ids.bereit!)
    expect((await row('bereit'))!.rejection).toBeNull()
    await expectError(clearRejection(db, actor(), ids.bereit!), 404)

    // Nach einer Beförderung gilt eine alte Ablehnung nicht mehr (anderer nächster Rang)
    await rejectFromOverview(db, actor(), ids.bereit!, 'noch nicht')
    await promote(db, actor(), ids.bereit!, { toRankId: ids.r1!, kind: 'extraordinary', reason: 'Probe' })
    const after = await row('bereit')
    expect(after!.next?.id).toBe(ids.r2)
    expect(after!.rejection).toBeNull()
  })

  it('Vormerken hebt eine Ablehnung auf', async () => {
    await db.update(s.member).set({ rankId: ids.r0 }).where(eq(s.member.id, ids.bereit!))
    await rejectFromOverview(db, actor(), ids.bereit!, 'erst Gespräch')
    await planFromOverview(db, actor(), ids.bereit!)
    const r = await row('bereit')
    expect(r!.rejection).toBeNull()
    expect(r!.plan).not.toBeNull()
  })
})
