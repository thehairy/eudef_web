/**
 * AAR-Zeitstaffel gegen eine echte MySQL: Zurückhaltung, anteilige Gutschrift (auch Ausbildungszeit), festgeschriebener
 * Prozentsatz, „Feedback skippen“, Erinnerung vor dem Stufenwechsel. Der Test schaltet die Staffel nur für AARs ein, die
 * ab 2090 veröffentlicht werden (eigener Event mit Veröffentlichung 2090), damit parallel laufende Tests unberührt bleiben.
 */
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { AAR_CREDIT_SETTING, DEFAULT_AAR_CREDIT } from '@eudef/domain'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { creditedTrainings, runFeedbackReminders } from '../../server/lib/aar-credit'
import { eventView, heldParticipations, pendingFeedback, setFeedbackRequired, submitFeedback, type Viewer } from '../../server/lib/event'
import { accountsOf } from '../../server/lib/hours'
import { ServiceError } from '../../server/lib/member-admin'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('AAR-Zeitstaffel gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `z${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const qid: Record<string, number> = {}
  /* Veröffentlicht 01.03.2090, 20:00 Uhr Berlin; Stufe 1 bis 08.03. 23:59, Stufe 2 bis 15.03., Stufe 3 bis 22.03. */
  const published = new Date('2090-03-01T19:00:00Z')
  const day = (d: number, h = 12) => new Date(Date.UTC(2090, 2, d, h))
  const viewer = (k: string, perms: string[] = []): Viewer => ({ id: ids[k]!, callsign: `${tag}-${k}`, permissions: perms })
  const answers = () => ({ answers: ['mission', 'team', 'fps', 'atmosphere', 'equipment_std'].map(k => ({ questionId: qid[k]!, targetId: null, value: k === 'equipment_std' ? 1 : 4, text: '', memberId: null })) })
  const expectError = async (p: Promise<unknown>, status: number) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
  }
  let oldSetting: unknown

  beforeAll(async () => {
    for (const q of await db.select({ id: s.aarQuestion.id, key: s.aarQuestion.key }).from(s.aarQuestion)) if (q.key) qid[q.key] = q.id
    const [cur] = await db.select().from(s.setting).where(eq(s.setting.key, AAR_CREDIT_SETTING))
    oldSetting = cur?.value
    const value = { ...DEFAULT_AAR_CREDIT, active: true, since: '2090-01-01T00:00:00.000Z' }
    await db.insert(s.setting).values({ key: AAR_CREDIT_SETTING, value }).onDuplicateKeyUpdate({ set: { value } })
    const [a] = await db.insert(s.area).values({ code: `Z${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' })
    ids.area = a.insertId
    for (const k of ['frueh', 'spaet', 'nie', 'chef']) {
      const [m] = await db.insert(s.member).values({ callsign: `${tag}-${k}`, kind: 'person' })
      ids[k] = m.insertId
    }
    const [o] = await db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: '2090-03-01', creditHours: 4, durationHours: 4 })
    ids.op = o.insertId
    const [x] = await db.insert(s.aar).values({ operationId: ids.op, status: 'final', feedbackRequired: true, finalizedAt: published })
    ids.aar = x.insertId
    await db.insert(s.participation).values(['frueh', 'spaet', 'nie'].map(k => ({ operationId: ids.op!, memberId: ids[k]!, roleName: 'Schütze', areaId: ids.area! })))
    const [b] = await db.insert(s.trainingBooking).values({ title: `${tag} Manöver`, kind: 'extra', areaId: ids.area, trainerName: '', hours: 2, date: '2090-03-01', operationId: ids.op })
    await db.insert(s.trainingCredit).values(['frueh', 'spaet', 'nie'].map(k => ({ bookingId: b.insertId, memberId: ids[k]! })))
  })

  afterAll(async () => {
    if (oldSetting === undefined) await db.delete(s.setting).where(eq(s.setting.key, AAR_CREDIT_SETTING))
    else await db.update(s.setting).set({ value: oldSetting }).where(eq(s.setting.key, AAR_CREDIT_SETTING))
    const members = ['frueh', 'spaet', 'nie', 'chef'].map(k => ids[k]!)
    await db.delete(s.notification).where(like(s.notification.dedupeKey, `aar-tier:${ids.op}:%`))
    await db.delete(s.operation).where(eq(s.operation.id, ids.op!))
    await db.delete(s.trainingBooking).where(like(s.trainingBooking.title, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await pool.end()
  })

  it('offener Bogen hält Einsatz- und Ausbildungszeit zurück; Dashboard nennt Stufe und Frist', async () => {
    const now = day(3)
    expect((await heldParticipations(db, [ids.nie!], now)).map(h => h.operationId)).toEqual([ids.op])
    const p = (await pendingFeedback(db, ids.nie!, now)).find(x => x.operationId === ids.op)!
    expect(p).toMatchObject({ hours: 4, required: true, percent: 100, next: 75 })
    expect(p.until!.toISOString()).toBe('2090-03-08T22:59:59.999Z')
    expect((await creditedTrainings(db, [ids.nie!], now))[0]).toMatchObject({ held: true, hours: 2 })
    const v = (await eventView(db, ids.op!, viewer('nie'), now))!
    expect(v.feedback).toMatchObject({ required: true, staffel: true, heldHours: 4, tier: { percent: 100, next: 75 } })
  })

  it('Abgabe schreibt den Prozentsatz der Stufe fest (100 % / 75 %), nie abgegeben = 0 %', async () => {
    await submitFeedback(db, viewer('frueh'), ids.op!, answers(), day(5))
    await submitFeedback(db, viewer('spaet'), ids.op!, answers(), day(12))
    const fb = await db.select({ memberId: s.missionFeedback.memberId, pct: s.missionFeedback.creditPercent, held: s.missionFeedback.held })
      .from(s.missionFeedback).where(eq(s.missionFeedback.aarId, ids.aar!))
    expect(fb.find(f => f.memberId === ids.frueh)).toMatchObject({ pct: 100, held: true })
    expect(fb.find(f => f.memberId === ids.spaet)).toMatchObject({ pct: 75 })
    const late = new Date('2090-05-01T12:00:00Z')
    const { accounts } = await accountsOf(db, [ids.frueh!, ids.spaet!, ids.nie!])
    expect(accounts.get(ids.frueh!)!.get(ids.area!)).toMatchObject({ operation: 4, training: 2, held: 0 })
    expect(accounts.get(ids.spaet!)!.get(ids.area!)).toMatchObject({ operation: 3, training: 1.5, held: 0 })
    // „nie“: jetzt (vor 2090) noch zurückgehalten; nach der letzten Stufe 0 %
    expect(accounts.get(ids.nie!)!.get(ids.area!)).toMatchObject({ operation: 0, training: 0, held: 4 })
    expect(await heldParticipations(db, [ids.nie!], late)).toEqual([])
    expect((await pendingFeedback(db, ids.nie!, late)).find(x => x.operationId === ids.op)).toBeUndefined()
    expect((await creditedTrainings(db, [ids.nie!], late))[0]).toMatchObject({ held: false, hours: 0 })
    const v = (await eventView(db, ids.op!, viewer('spaet'), late))!
    expect(v.feedback).toMatchObject({ myPercent: 75, tier: null })
  })

  it('Erinnerung 24 h vor dem Stufenwechsel, je Stufe nur einmal', async () => {
    const before = day(8, 12) // 08.03. 13:00 Uhr Berlin, Stufe 1 endet 23:59
    expect(await runFeedbackReminders(db, day(6))).toBe(0)
    expect(await runFeedbackReminders(db, before)).toBe(1)
    expect(await runFeedbackReminders(db, before)).toBe(0)
    const [n] = await db.select().from(s.notification).where(eq(s.notification.dedupeKey, `aar-tier:${ids.op}:${ids.nie}:0`))
    expect(n!.title).toContain('noch 100 %')
    expect(n!.link).toBe(`/portal/einsaetze/${ids.op}?feedback=1`)
  })

  it('„Feedback skippen“: bei Hauptevent nur mit „Alle Missionen verwalten“; danach volle Zeit, Bogen freiwillig', async () => {
    await expectError(setFeedbackRequired(db, viewer('chef'), ids.op!, false), 403)
    await setFeedbackRequired(db, viewer('chef', ['mission.manage']), ids.op!, false, day(3))
    const now = day(3)
    expect(await heldParticipations(db, [ids.nie!], now)).toEqual([])
    expect((await creditedTrainings(db, [ids.nie!], now))[0]).toMatchObject({ held: false, hours: 2 })
    const v = (await eventView(db, ids.op!, viewer('nie'), now))!
    expect(v.feedback).toMatchObject({ required: false, staffel: false, heldHours: 0 })
    const edits = await db.select({ text: s.eventEdit.text }).from(s.eventEdit).where(and(eq(s.eventEdit.operationId, ids.op!)))
    expect(edits.map(e => e.text)).toContain('Feedback übersprungen (optional, Zeit hängt nicht mehr daran)')
    // Freiwillig ausfüllen geht weiter, mit Pflichtangaben
    await expectError(submitFeedback(db, viewer('nie'), ids.op!, { answers: [] }, now), 400)
    await submitFeedback(db, viewer('nie'), ids.op!, answers(), now)
    const [fb] = await db.select().from(s.missionFeedback).where(and(eq(s.missionFeedback.aarId, ids.aar!), eq(s.missionFeedback.memberId, ids.nie!)))
    expect(fb).toMatchObject({ creditPercent: null, held: false })
  })
})
