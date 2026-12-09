/**
 * Event löschen mit allen Verweisen, erhaltenes Feedback auf dem Dashboard (gelesen markieren) und Feedback löschen,
 * gegen eine echte MySQL. Ohne DATABASE_URL übersprungen. Nur erfundene Personen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { dashboardTasks } from '../../server/lib/dashboard.ts'
import { deleteEvent, eventDeletionImpact } from '../../server/lib/event-delete.ts'
import { eventView } from '../../server/lib/event.ts'
import { deleteMissionFeedback, deletePersonFeedback, markFeedbackRead, unreadFeedback } from '../../server/lib/feedback-admin.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Event und Feedback löschen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `d${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['muster', 'probe', 'chef', 'admin']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const su = () => ({ id: ids.admin!, callsign: `${tag}-admin`, permissions: ['feedback.view'], isSuperuser: true })
  const chef = () => ({ id: ids.chef!, callsign: `${tag}-chef`, permissions: ['feedback.view', 'event.edit', 'mission.manage'], isSuperuser: false })
  const day = '2026-11-20'
  const expectError = async (p: Promise<unknown>, status: number) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
  }

  /** Mission mit abgeschlossenem Einsatz und allem, was daran hängen kann */
  async function seedEvent(title: string) {
    const startsAt = new Date(`${day}T18:00:00Z`)
    const endsAt = new Date(`${day}T22:00:00Z`)
    const missionId = await insertId(db.insert(s.mission).values({ type: 'drill', status: 'ended', title, startsAt, endsAt }))
    await db.insert(s.signup).values({ missionId, memberId: ids.probe!, status: 'yes' })
    const op = await insertId(db.insert(s.operation).values({ missionId, type: 'drill', title, date: day, startsAt, endsAt, creditHours: 4, durationHours: 4 }))
    const aar = await insertId(db.insert(s.aar).values({ operationId: op, status: 'final', feedbackRequired: true }))
    await db.insert(s.participation).values({ operationId: op, memberId: ids.muster!, roleName: 'Schütze', areaId: ids.area! })
    await db.insert(s.absence).values({ aarId: aar, memberId: ids.probe!, status: 'unexcused', kind: 'drill' })
    const fb = await insertId(db.insert(s.missionFeedback).values({ aarId: aar, memberId: ids.muster! }))
    await db.insert(s.personFeedback).values({ toMemberId: ids.probe!, fromMemberId: ids.muster!, kind: 'criticism', text: `${tag} zum Event`, aarId: aar, missionTitle: title })
    await db.insert(s.recordEntry).values({ memberId: ids.muster!, date: day, kind: 'SONSTIGES', text: `Teilnahme an „${title}“ nachgetragen`, operationId: op })
    const booking = await insertId(db.insert(s.trainingBooking).values({ title: `${tag} Ausbildung`, kind: 'extra', areaId: ids.area!, hours: 2, date: day, operationId: op }))
    await db.insert(s.trainingCredit).values({ bookingId: booking, memberId: ids.muster! })
    await db.insert(s.eventEdit).values({ operationId: op, byId: ids.chef!, text: 'Probe' })
    // Automatische Sanktion aus dem Fehlen mit Stundenabzug und Akteneintrag
    const auto = await insertId(db.insert(s.offenseRecord).values({ memberId: ids.probe!, offenseId: ids.offense!, stage: 1, at: new Date(), byName: 'System (Matrix)', reason: 'Automatisch', operationId: op, missionId }))
    await db.insert(s.specialTime).values({ memberId: ids.probe!, kind: 'operation', areaId: ids.area!, hours: -4, reason: 'Sanktion', offenseRecordId: auto })
    await db.insert(s.recordEntry).values({ memberId: ids.probe!, date: day, kind: 'SANKTION', text: 'Matrix: Probe · automatisch', operationId: op })
    // Von Hand verhängt: bleibt, nur der Verweis fällt weg
    const manual = await insertId(db.insert(s.offenseRecord).values({ memberId: ids.probe!, offenseId: ids.offense!, stage: 1, at: new Date(), byId: ids.chef!, reason: 'Von Hand', missionId }))
    // Galerie: ein Bild im Papierkorb, eins sichtbar mit Datei, Stimme, Gefällt mir, Markierung und Meldung
    const file = () => insertId(db.insert(s.upload).values({ kind: 'gallery', mime: 'image/webp', bytes: 1, data: Buffer.from([0]) }))
    const img = await insertId(db.insert(s.galleryImage).values({ missionId, uploaderId: ids.muster!, width: 1, height: 1, bytes: 1, largeUploadId: await file(), thumbUploadId: await file() }))
    await insertId(db.insert(s.galleryImage).values({ missionId, uploaderId: ids.muster!, width: 1, height: 1, bytes: 1, largeUploadId: await file(), thumbUploadId: await file(), status: 'deleted', deletedAt: new Date() }))
    await db.insert(s.galleryVote).values({ week: day, memberId: ids.probe!, imageId: img })
    await db.insert(s.galleryLike).values({ imageId: img, memberId: ids.probe! })
    await db.insert(s.galleryTag).values({ imageId: img, memberId: ids.probe!, byId: ids.muster! })
    await db.insert(s.galleryReport).values({ imageId: img, memberId: ids.probe!, reason: 'other' })
    // Bingo: Runde, zwei Karten, eine Meldung mit Einspruch
    await db.insert(s.bingoRound).values({ missionId, dealtAt: startsAt })
    await db.insert(s.bingoCard).values([{ missionId, memberId: ids.muster!, cells: ['free'] }, { missionId, memberId: ids.probe!, cells: ['free'] }])
    const report = await insertId(db.insert(s.bingoReport).values({ missionId, ref: 'a:test', reportedById: ids.muster! }))
    await db.insert(s.bingoObjection).values({ reportId: report, memberId: ids.probe! })
    return { missionId, op, aar, fb, auto, manual, booking, img, report }
  }

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `X${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' }))
    ids.offense = await insertId(db.insert(s.offense).values({ key: tag, name: `${tag} Fehlen` }))
    for (const k of PEOPLE) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, isSuperuser: k === 'admin' }))
    // Unabhängig vom Event: bleibt bestehen
    await db.insert(s.recordEntry).values({ memberId: ids.muster!, date: day, kind: 'SONSTIGES', text: `${tag} anderer Eintrag` })
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.trainingBooking).where(like(s.trainingBooking.title, `${tag}%`))
    await db.delete(s.offenseRecord).where(inArray(s.offenseRecord.memberId, members))
    await db.delete(s.specialTime).where(inArray(s.specialTime.memberId, members))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, members))
    await db.delete(s.personFeedback).where(inArray(s.personFeedback.toMemberId, members))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.offense).where(eq(s.offense.id, ids.offense!))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await pool.end()
  })

  it('zeigt vor dem Löschen, was wegfällt und was bleibt', async () => {
    const e = await seedEvent(`${tag} Manöver A`)
    const viaOp = await eventDeletionImpact(db, { operationId: e.op })
    const viaMission = await eventDeletionImpact(db, { missionId: e.missionId })
    expect(viaOp).toEqual(viaMission)
    expect(viaOp.remove).toEqual({ participants: 1, absences: 1, feedback: 2, records: 2, autoSanctions: 1, trainings: 1, openPromotions: 0, signups: 1, galleryImages: 2, bingoCards: 2, bingoReports: 1 })
    expect(viaOp.keep).toEqual({ promotions: 0, sanctions: 1 })
    ids.opA = e.op
    ids.missionA = e.missionId
    ids.manualA = e.manual
    ids.bookingA = e.booking
    ids.imgA = e.img
    ids.reportA = e.report
  })

  it('nur Superuser dürfen löschen; das Event sieht den Knopf nur als Superuser', async () => {
    await expectError(deleteEvent(db, chef(), { operationId: ids.opA! }), 403)
    expect((await eventView(db, ids.opA!, chef()))!.perms.delete).toBe(false)
    expect((await eventView(db, ids.opA!, su()))!.perms.delete).toBe(true)
  })

  it('löscht Mission und Einsatz mit Stunden, Fehlen, Feedback, Akteneinträgen und automatischer Sanktion', async () => {
    const uploadsA = (await db.select({ large: s.galleryImage.largeUploadId, thumb: s.galleryImage.thumbUploadId }).from(s.galleryImage)
      .where(eq(s.galleryImage.missionId, ids.missionA!))).flatMap(g => [g.large, g.thumb])
    expect(uploadsA).toHaveLength(4)
    const r = await deleteEvent(db, su(), { missionId: ids.missionA! })
    expect(r.title).toBe(`${tag} Manöver A`)
    expect(await db.select().from(s.mission).where(eq(s.mission.id, ids.missionA!))).toEqual([])
    expect(await db.select().from(s.operation).where(eq(s.operation.id, ids.opA!))).toEqual([])
    expect(await db.select().from(s.signup).where(eq(s.signup.missionId, ids.missionA!))).toEqual([])
    expect(await db.select().from(s.participation).where(eq(s.participation.operationId, ids.opA!))).toEqual([])
    expect(await db.select().from(s.trainingBooking).where(eq(s.trainingBooking.id, ids.bookingA!))).toEqual([])
    expect(await db.select().from(s.trainingCredit).where(eq(s.trainingCredit.bookingId, ids.bookingA!))).toEqual([])
    expect(await db.select().from(s.personFeedback).where(eq(s.personFeedback.text, `${tag} zum Event`))).toEqual([])
    // Sanktion: automatische samt Stundenabzug weg, die von Hand bleibt ohne Verweis
    const recs = await db.select().from(s.offenseRecord).where(eq(s.offenseRecord.memberId, ids.probe!))
    expect(recs.map(x => [x.id, x.missionId, x.operationId])).toEqual([[ids.manualA, null, null]])
    expect(await db.select().from(s.specialTime).where(eq(s.specialTime.memberId, ids.probe!))).toEqual([])
    // Akte: nur der Eintrag ohne Bezug zum Event bleibt
    const akte = await db.select({ text: s.recordEntry.text }).from(s.recordEntry).where(inArray(s.recordEntry.memberId, [ids.muster!, ids.probe!]))
    expect(akte.map(x => x.text)).toEqual([`${tag} anderer Eintrag`])
    // Galerie und Bingo der Mission sind mit weg
    expect(await db.select().from(s.galleryImage).where(eq(s.galleryImage.missionId, ids.missionA!))).toEqual([])
    // Bilddaten in `upload` sind mit weg (hängen nicht per Cascade am Bild)
    expect(await db.select({ id: s.upload.id }).from(s.upload).where(inArray(s.upload.id, uploadsA))).toEqual([])
    expect(await db.select().from(s.galleryVote).where(eq(s.galleryVote.imageId, ids.imgA!))).toEqual([])
    expect(await db.select().from(s.galleryLike).where(eq(s.galleryLike.imageId, ids.imgA!))).toEqual([])
    expect(await db.select().from(s.galleryTag).where(eq(s.galleryTag.imageId, ids.imgA!))).toEqual([])
    expect(await db.select().from(s.galleryReport).where(eq(s.galleryReport.imageId, ids.imgA!))).toEqual([])
    expect(await db.select().from(s.bingoRound).where(eq(s.bingoRound.missionId, ids.missionA!))).toEqual([])
    expect(await db.select().from(s.bingoCard).where(eq(s.bingoCard.missionId, ids.missionA!))).toEqual([])
    expect(await db.select().from(s.bingoReport).where(eq(s.bingoReport.missionId, ids.missionA!))).toEqual([])
    expect(await db.select().from(s.bingoObjection).where(eq(s.bingoObjection.reportId, ids.reportA!))).toEqual([])
    const [log] = await db.select().from(s.auditLog).where(eq(s.auditLog.actorId, ids.admin!))
    expect(log).toMatchObject({ action: 'event.delete', entity: 'operation' })
  })

  it('löscht eine Mission ohne Einsatz', async () => {
    const missionId = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Mission B`, startsAt: new Date(Date.now() + 864e5), endsAt: new Date(Date.now() + 2 * 864e5) }))
    expect((await eventDeletionImpact(db, { missionId })).remove.participants).toBe(0)
    await deleteEvent(db, su(), { missionId })
    expect(await db.select().from(s.mission).where(eq(s.mission.id, missionId))).toEqual([])
    await expectError(deleteEvent(db, su(), { missionId }), 404)
  })

  it('neues Feedback steht auf dem Dashboard, bis es als gelesen markiert ist', async () => {
    const a = await insertId(db.insert(s.personFeedback).values({ toMemberId: ids.muster!, fromMemberId: ids.probe!, kind: 'praise', text: `${tag} Lob 1` }))
    await db.insert(s.personFeedback).values({ toMemberId: ids.muster!, fromMemberId: ids.probe!, kind: 'criticism', text: `${tag} Hinweis 2` })
    await db.insert(s.personFeedback).values({ toMemberId: ids.probe!, fromMemberId: ids.muster!, kind: 'praise', text: `${tag} an jemand anderen` })
    const v = { memberId: ids.muster!, permissions: [], isSuperuser: false }
    const d = await dashboardTasks(db, v)
    expect(d.feedback.map(f => [f.text, f.from])).toEqual([[`${tag} Lob 1`, `${tag}-probe`], [`${tag} Hinweis 2`, `${tag}-probe`]])
    // Fremdes Feedback lässt sich nicht als gelesen markieren
    const probeOwn = (await unreadFeedback(db, ids.probe!))[0]!.id
    expect((await markFeedbackRead(db, ids.muster!, [probeOwn])).marked).toBe(0)
    expect((await markFeedbackRead(db, ids.muster!, [a])).marked).toBe(1)
    expect((await dashboardTasks(db, v)).feedback.map(f => f.text)).toEqual([`${tag} Hinweis 2`])
    expect((await markFeedbackRead(db, ids.muster!, [])).marked).toBe(1)
    expect((await dashboardTasks(db, v)).feedback).toEqual([])
  })

  it('Superuser löschen Feedback an Personen', async () => {
    const id = await insertId(db.insert(s.personFeedback).values({ toMemberId: ids.chef!, fromMemberId: ids.probe!, kind: 'criticism', text: `${tag} zu löschen` }))
    await expectError(deletePersonFeedback(db, chef(), id), 403)
    await deletePersonFeedback(db, su(), id)
    expect(await db.select().from(s.personFeedback).where(eq(s.personFeedback.id, id))).toEqual([])
    await expectError(deletePersonFeedback(db, su(), id), 404)
  })

  it('Superuser löschen Pflicht-Feedback; danach gilt es wieder als ausstehend', async () => {
    const e = await seedEvent(`${tag} Manöver C`)
    const before = await eventView(db, e.op, su())
    expect(before!.feedback.results!.entries.map(x => x.id)).toEqual([e.fb])
    expect((await eventView(db, e.op, chef()))!.feedback.results!.entries).toEqual([])
    await expectError(deleteMissionFeedback(db, chef(), e.op, e.fb), 403)
    // Falsches Event: nicht gefunden
    await expectError(deleteMissionFeedback(db, su(), e.op + 100000, e.fb), 404)
    await deleteMissionFeedback(db, su(), e.op, e.fb)
    const after = await eventView(db, e.op, su())
    expect(after!.feedback.results!.count).toBe(0)
    expect(after!.feedback.results!.outstandingCount).toBe(1)
    expect(after!.edits[0]!.text).toContain('Feedback wurde gelöscht')
  })
})
