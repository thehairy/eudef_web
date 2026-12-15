/**
 * Credits (Punkteshop Paket 2) gegen MySQL: Einstellungen mit Regelständen, Konten ab Rang, Buchen mit Kontostand,
 * Vormerkungen, Nachtprüfung, manuelle Buchung, Abrechnung von Einsätzen (Teilnahme, Rollen-Zusatz, Missionsbauer, AAR,
 * Feedbackbogen, Serie, Nachbuchung nach AAR-Änderung, Storno bei gelöschtem Event, fester Regelstand), Beförderung,
 * Strafe E10, Slot-Pfand, Meilenstein-Regeln, Grundstatistik und Rang-Zuschlag nach Rangverlauf (WUN-70). Die Abrechnung läuft nur über die eigenen Mitglieder und Missionen (Scope), damit parallel
 * laufende Tests unberührt bleiben. Einsätze liegen in 2091. Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, type CreditsConfig } from '@eudef/domain'
import {
  book, chargeHold, creditsStatement, creditsSummary, loadCreditsSettings, manualBooking, openAccounts, placeHold, releaseHold, saveCreditsSettings, verifyBalances,
} from '../../server/lib/credits.ts'
import { bookSanctionCredits, creditPromotion, reconcileCredits, revokeSanctionCredits, syncSlotHolds } from '../../server/lib/credits-sources.ts'
import { creditStats, deleteCreditRule, evaluateMilestones, myMilestones, saveCreditRule } from '../../server/lib/credit-rules.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Credits gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `cr${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const members = () => [ids.a!, ids.b!, ids.low!, ids.gone!]
  const reconcile = (now = new Date()) => reconcileCredits(db, now, { memberIds: members() })
  const balanceOf = async (id: number) => (await creditsSummary(db, id)).balance
  const sumOf = async (id: number, source: string) => (await db.select({ amount: s.creditEntry.amount }).from(s.creditEntry)
    .where(and(eq(s.creditEntry.memberId, id), eq(s.creditEntry.source, source)))).reduce((x, r) => x + r.amount, 0)
  const expectError = async (p: Promise<unknown>, status: number) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
  }
  const cfg = (patch: Partial<CreditsConfig> = {}): CreditsConfig => ({
    ...DEFAULT_CREDITS_CONFIG,
    rates: { main_event: 10, off_duty: 5, drill: 10, training: 10 },
    roleBonus: [{ kind: 'role', roleId: ids.lead!, mode: 'pct', value: 10 }, { kind: 'builder', roleId: null, mode: 'fixed', value: 20 }],
    streak: { main_event: { n: 2, amount: 15 }, off_duty: { n: 0, amount: 0 }, drill: { n: 0, amount: 0 }, training: { n: 0, amount: 0 } },
    amounts: { aar: 10, feedback: 5, review: 5 },
    promotion: { ...DEFAULT_CREDITS_CONFIG.promotion, default: 25, ranks: {} },
    slotFee: { main_event: 7, off_duty: 0, drill: 0, training: 0 },
    ...patch,
  })
  /** Einsatz in 2091 mit abgeschlossenem AAR */
  async function operation(day: number, opts: { builder?: number, author?: number, missionId?: number, month?: number } = {}) {
    const mo = opts.month ?? 5
    const op = await insertId(db.insert(s.operation).values({
      type: 'main_event', title: `${tag} Einsatz ${day}`, date: `2091-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`, startsAt: new Date(Date.UTC(2091, mo - 1, day, 18)),
      creditHours: 3.9, durationHours: 3.9, builderId: opts.builder ?? null, missionId: opts.missionId ?? null,
    }))
    const aar = await insertId(db.insert(s.aar).values({ operationId: op, status: 'final', finalizedAt: new Date(Date.UTC(2091, mo - 1, day, 23)), authorId: opts.author ?? null }))
    return { op, aar }
  }
  let saved: unknown

  beforeAll(async () => {
    saved = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CREDITS_SETTING)))[0]?.value
    await db.delete(s.setting).where(eq(s.setting.key, CREDITS_SETTING))
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.r1 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Anwärter`, sort: 1 }))
    ids.r2 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 2 }))
    ids.r3 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Gefreiter`, sort: 3 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Muster`, careerId: ids.career, rankId: ids.r2 }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Probe`, careerId: ids.career, rankId: ids.r3 }))
    ids.low = await insertId(db.insert(s.member).values({ callsign: `${tag}-Neu`, careerId: ids.career, rankId: ids.r1 }))
    ids.gone = await insertId(db.insert(s.member).values({ callsign: `${tag}-Weg`, careerId: ids.career, rankId: ids.r3, dischargedOn: '2026-01-01' }))
    ids.area = await insertId(db.insert(s.area).values({ code: `C${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' }))
    ids.lead = await insertId(db.insert(s.role).values({ name: `${tag} Truppführer`, slug: `${tag}-tf`, areaId: ids.area }))
    ids.rifle = await insertId(db.insert(s.role).values({ name: `${tag} Schütze`, slug: `${tag}-s`, areaId: ids.area }))
  })

  afterAll(async () => {
    if (saved === undefined) await db.delete(s.setting).where(eq(s.setting.key, CREDITS_SETTING))
    else await db.insert(s.setting).values({ key: CREDITS_SETTING, value: saved }).onDuplicateKeyUpdate({ set: { value: saved } })
    await db.delete(s.notification).where(like(s.notification.dedupeKey, `credits-minus:${ids.a}:%`))
    await db.delete(s.notification).where(like(s.notification.dedupeKey, `credits-milestone:${ids.a}:%`))
    await db.delete(s.creditRule).where(like(s.creditRule.name, `${tag}%`))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ...members()]))
    await db.delete(s.role).where(inArray(s.role.id, [ids.lead!, ids.rifle!]))
    await db.delete(s.area).where(eq(s.area.id, ids.area!))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('Einstellungen: Einschalten setzt den Start, geänderte Regeln legen einen neuen Stand an, gleiche nicht', async () => {
    const off = await loadCreditsSettings(db)
    expect(off).toMatchObject({ enabled: false, since: null, currency: 'Credits' })
    const on = await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.r2!, config: cfg() }, new Date('2091-01-01T00:00:00Z'))
    expect(on.enabled).toBe(true)
    expect(on.since).toBe('2091-01-01T00:00:00.000Z')
    expect(on.rev).toBeGreaterThan(0)
    const same = await saveCreditsSettings(db, actor(), { currency: 'Taler' })
    expect(same.rev).toBe(on.rev)
    expect(same.currency).toBe('Taler')
    expect(same.since).toBe(on.since)
    await expectError(saveCreditsSettings(db, actor(), { config: cfg({ events: [{ id: 'x', title: 'Doppelt', from: '2091-05-02', to: '2091-05-01', factor: 200, types: [] }] }) }), 400)
    await expectError(saveCreditsSettings(db, actor(), { minRankId: 999_999_999 }), 400)
  })

  it('Konten ab Rang: Jäger und höher, keine Entlassenen, keine niedrigeren Ränge; Buchen hält den Kontostand mit', async () => {
    expect(await openAccounts(db, new Date('2091-01-02T00:00:00Z'), members())).toBe(2)
    expect((await creditsSummary(db, ids.a!)).account).toBe(true)
    expect((await creditsSummary(db, ids.low!)).account).toBe(false)
    expect((await creditsSummary(db, ids.gone!)).account).toBe(false)
    expect(await openAccounts(db, new Date(), members())).toBe(0)

    const id = await book(db, { memberId: ids.a!, amount: 30, source: 'manual', note: 'Test', dedupeKey: `${tag}:eins` })
    expect(id).toBeTypeOf('number')
    expect(await book(db, { memberId: ids.a!, amount: 30, source: 'manual', note: 'Test', dedupeKey: `${tag}:eins` })).toBeNull()
    expect(await balanceOf(ids.a!)).toBe(30)
    await book(db, { memberId: ids.a!, amount: -50, source: 'manual', note: 'Test' })
    expect(await balanceOf(ids.a!)).toBe(-20)
    const [n] = await db.select({ title: s.notification.title }).from(s.notification).where(like(s.notification.dedupeKey, `credits-minus:${ids.a}:%`))
    expect(n?.title).toContain('Konto im Minus')
    await book(db, { memberId: ids.a!, amount: 20, source: 'manual', note: 'Ausgleich' })
    expect(await balanceOf(ids.a!)).toBe(0)
  })

  it('Vormerkungen: anlegen senkt „verfügbar“, freigeben gibt zurück, abbuchen bucht auch ins Minus; Nachtprüfung korrigiert', async () => {
    expect(await placeHold(db, { memberId: ids.b!, kind: 'test', ref: `${tag}:h1`, amount: 12, note: 'Test' })).toBe(true)
    expect(await placeHold(db, { memberId: ids.b!, kind: 'test', ref: `${tag}:h1`, amount: 12, note: 'Test' })).toBe(false)
    expect(await creditsSummary(db, ids.b!)).toMatchObject({ balance: 0, held: 12, available: -12 })
    expect(await releaseHold(db, ids.b!, 'test', `${tag}:h1`)).toBe(true)
    expect(await releaseHold(db, ids.b!, 'test', `${tag}:h1`)).toBe(false)
    expect((await creditsSummary(db, ids.b!)).held).toBe(0)
    await placeHold(db, { memberId: ids.b!, kind: 'test', ref: `${tag}:h2`, amount: 8, note: 'Test' })
    expect(await chargeHold(db, { memberId: ids.b!, kind: 'test', ref: `${tag}:h2`, source: 'slot', note: 'Test', fallback: 99 })).toBeTypeOf('number')
    expect(await chargeHold(db, { memberId: ids.b!, kind: 'test', ref: `${tag}:h2`, source: 'slot', note: 'Test', fallback: 99 })).toBeNull()
    expect(await creditsSummary(db, ids.b!)).toMatchObject({ balance: -8, held: 0 })
    // Ohne Vormerkung (z. B. spät ausgeslottet): Ersatzbetrag
    await chargeHold(db, { memberId: ids.b!, kind: 'test', ref: `${tag}:h3`, source: 'slot', note: 'Test', fallback: 2 })
    expect(await balanceOf(ids.b!)).toBe(-10)
    await book(db, { memberId: ids.b!, amount: 10, source: 'manual', note: 'Ausgleich' })

    await db.update(s.creditBalance).set({ balance: 999, held: 5 }).where(eq(s.creditBalance.memberId, ids.b!))
    const v = await verifyBalances(db)
    expect(v.fixed.find(f => f.memberId === ids.b)).toMatchObject({ balance: [999, 0], held: [5, 0] })
    expect(await creditsSummary(db, ids.b!)).toMatchObject({ balance: 0, held: 0 })
  })

  it('manuelle Buchung: Grund Pflicht, nur mit Konto, Kontoauszug zeigt Grund und Person', async () => {
    await expectError(manualBooking(db, actor(), { memberId: ids.a!, amount: 5, reason: '' }), 400)
    await expectError(manualBooking(db, actor(), { memberId: ids.a!, amount: 0, reason: 'Nichts' }), 400)
    await expectError(manualBooking(db, actor(), { memberId: ids.low!, amount: 5, reason: 'Kein Konto' }), 409)
    await manualBooking(db, actor(), { memberId: ids.a!, amount: 7, reason: 'Lagerdienst' })
    const st = await creditsStatement(db, ids.a!, { source: 'manual' })
    expect(st.entries[0]).toMatchObject({ amount: 7, reason: 'Lagerdienst', by: `${tag}-Admin` })
    expect(st.sources).toContain('manual')
    await book(db, { memberId: ids.a!, amount: -7, source: 'manual', note: 'Ausgleich' })
  })

  it('Abrechnung: Teilnahme, Rollen-Zusatz, Missionsbauer, AAR, Feedback; Serie; AAR-Änderung bucht nach; neuer Regelstand wirkt nicht rückwirkend', async () => {
    const one = await operation(3, { builder: ids.b!, author: ids.a! })
    await db.insert(s.participation).values([
      { operationId: one.op, memberId: ids.a!, roleId: ids.lead!, roleName: 'Truppführer', areaId: ids.area! },
      { operationId: one.op, memberId: ids.low!, roleId: ids.rifle!, roleName: 'Schütze', areaId: ids.area! },
    ])
    await db.insert(s.missionFeedback).values({ aarId: one.aar, memberId: ids.a! })
    const r1 = await reconcile()
    expect(r1.entries).toBeGreaterThan(0)
    // 3,9 h × 10 = 39; Truppführer 10 % = 3,9 → 4; AAR 10; Feedback 5
    expect(await sumOf(ids.a!, 'participation')).toBe(39)
    expect(await sumOf(ids.a!, 'role')).toBe(4)
    expect(await sumOf(ids.a!, 'aar')).toBe(10)
    expect(await sumOf(ids.a!, 'feedback')).toBe(5)
    // Missionsbauer ohne Teilnahme: fester Betrag
    expect(await sumOf(ids.b!, 'role')).toBe(20)
    // Kein Konto: nichts
    expect(await sumOf(ids.low!, 'participation')).toBe(0)
    // Zweiter Lauf: nichts Neues
    expect((await reconcile()).entries).toBe(0)

    // Neuer Regelstand (Satz 20): der schon abgerechnete Einsatz bleibt bei 10
    const before = (await loadCreditsSettings(db)).rev
    await saveCreditsSettings(db, actor(), { config: cfg({ rates: { main_event: 20, off_duty: 5, drill: 10, training: 10 } }) })
    expect((await loadCreditsSettings(db)).rev).toBe(before + 1)
    expect((await reconcile()).entries).toBe(0)

    // AAR-Änderung: 2 h statt 3,9 h → Differenz nachbuchen (alter Satz)
    await db.update(s.participation).set({ creditHours: 2 }).where(and(eq(s.participation.operationId, one.op), eq(s.participation.memberId, ids.a!)))
    await reconcile()
    expect(await sumOf(ids.a!, 'participation')).toBe(20)
    expect(await sumOf(ids.a!, 'role')).toBe(2)
    const st = await creditsStatement(db, ids.a!, { source: 'participation' })
    expect(st.entries[0]!.note).toMatch(/^Nachbuchung: /)

    // Zweiter Einsatz mit neuem Satz (20); Serie 2 × Hauptevent → Bonus 15 am zweiten
    const two = await operation(10)
    await db.insert(s.participation).values({ operationId: two.op, memberId: ids.a!, roleId: ids.rifle!, roleName: 'Schütze', areaId: ids.area! })
    await reconcile()
    expect(await sumOf(ids.a!, 'participation')).toBe(20 + 78)
    expect(await sumOf(ids.a!, 'streak')).toBe(15)

    // Unentschuldigtes Fehlen setzt die Serie zurück, entschuldigtes pausiert
    const three = await operation(17)
    await db.insert(s.absence).values({ aarId: three.aar, memberId: ids.a!, status: 'unexcused', kind: 'drill' })
    const four = await operation(24)
    await db.insert(s.participation).values({ operationId: four.op, memberId: ids.a!, roleId: ids.rifle!, roleName: 'Schütze', areaId: ids.area! })
    await reconcile()
    expect(await sumOf(ids.a!, 'streak')).toBe(15)

    // Event gelöscht: alles daraus wird storniert
    const beforeDel = await balanceOf(ids.a!)
    await db.delete(s.operation).where(eq(s.operation.id, four.op))
    await reconcile()
    expect(await balanceOf(ids.a!)).toBe(beforeDel - 78)
    const last = (await creditsStatement(db, ids.a!)).entries[0]!
    expect(last.note).toBe('Storno: Einsatz gelöscht')
  })

  it('Beförderung: Betrag einmal je Rang, Konto entsteht beim Erreichen des Mindestrangs', async () => {
    expect(await creditPromotion(db, ids.b!, ids.r3!)).toBeTypeOf('number')
    expect(await creditPromotion(db, ids.b!, ids.r3!)).toBeNull()
    expect(await sumOf(ids.b!, 'promotion')).toBe(25)
    // Anwärter → Jäger: Konto wird eröffnet
    await db.update(s.member).set({ rankId: ids.r2! }).where(eq(s.member.id, ids.low!))
    expect(await creditPromotion(db, ids.low!, ids.r2!)).toBeTypeOf('number')
    expect((await creditsSummary(db, ids.low!)).account).toBe(true)
  })

  it('Strafe E10: zieht ab (auch ins Minus), Rücknahme bucht zurück, ohne Konto nichts', async () => {
    const before = await balanceOf(ids.b!)
    expect(await bookSanctionCredits(db, { memberId: ids.b!, recordId: 990_001, penaltyId: 1, code: 'E10', amount: 500, offName: 'Testvergehen', byId: ids.admin! })).toBeTypeOf('number')
    expect(await balanceOf(ids.b!)).toBe(before - 500)
    await revokeSanctionCredits(db, { memberId: ids.b!, recordId: 990_001, penaltyId: 1, offName: 'Testvergehen', byId: ids.admin! })
    expect(await balanceOf(ids.b!)).toBe(before)
    expect(await bookSanctionCredits(db, { memberId: ids.gone!, recordId: 990_002, penaltyId: 1, code: 'E10', amount: 5, offName: 'Testvergehen', byId: null })).toBeNull()
  })

  it('Slot-Pfand: beim Einslotten vorgemerkt, beim Ausslotten frei, nach dem AAR bei unentschuldigtem Fehlen einbehalten', async () => {
    const mission = await insertId(db.insert(s.mission).values({
      type: 'main_event', status: 'published', title: `${tag} Mission`, startsAt: new Date('2091-06-01T18:00:00Z'), endsAt: new Date('2091-06-01T21:00:00Z'),
    }))
    const group = await insertId(db.insert(s.slotGroup).values({ missionId: mission, key: 'alpha', name: 'Alpha', kind: 'gruppe' }))
    const s1 = await insertId(db.insert(s.slot).values({ groupId: group, roleId: ids.rifle!, areaId: ids.area! }))
    const s2 = await insertId(db.insert(s.slot).values({ groupId: group, roleId: ids.rifle!, areaId: ids.area!, sort: 1 }))
    await db.insert(s.slotAssignment).values([{ missionId: mission, slotId: s1, memberId: ids.a! }, { missionId: mission, slotId: s2, memberId: ids.b! }])
    expect(await syncSlotHolds(db, new Date(), { missionIds: [mission] })).toEqual({ placed: 2, released: 0 })
    expect((await creditsSummary(db, ids.a!)).held).toBe(7)
    // B slottet rechtzeitig aus
    await db.delete(s.slotAssignment).where(and(eq(s.slotAssignment.missionId, mission), eq(s.slotAssignment.memberId, ids.b!)))
    expect(await syncSlotHolds(db, new Date(), { missionIds: [mission] })).toEqual({ placed: 0, released: 1 })
    // Mission beendet: Vormerkung bleibt bis zum AAR
    await db.update(s.mission).set({ status: 'ended', closedAt: new Date() }).where(eq(s.mission.id, mission))
    expect(await syncSlotHolds(db, new Date(), { missionIds: [mission] })).toEqual({ placed: 0, released: 0 })
    // AAR: A unentschuldigt gefehlt → 7 abgebucht
    const op = await operation(28, { missionId: mission })
    await db.insert(s.absence).values({ aarId: op.aar, memberId: ids.a!, status: 'unexcused', kind: 'slot' })
    const before = await balanceOf(ids.a!)
    const r = await reconcile()
    expect(r.slotCharged).toBe(1)
    expect(await creditsSummary(db, ids.a!)).toMatchObject({ balance: before - 7, held: 0 })
    expect((await reconcile()).slotCharged).toBe(0)
  })
  it('Slot-Pfand (BUG-22): Slotwechsel merkt einmal vor, Aus- und wieder Einslotten erneut, Wartezeit nach Missionsende einstellbar', async () => {
    const mission = await insertId(db.insert(s.mission).values({
      type: 'main_event', status: 'published', title: `${tag} Mission Wechsel`, startsAt: new Date('2091-07-01T18:00:00Z'), endsAt: new Date('2091-07-01T21:00:00Z'),
    }))
    const group = await insertId(db.insert(s.slotGroup).values({ missionId: mission, key: 'alpha', name: 'Alpha', kind: 'gruppe' }))
    const slots: number[] = []
    for (let i = 0; i < 3; i++) slots.push(await insertId(db.insert(s.slot).values({ groupId: group, roleId: ids.rifle!, areaId: ids.area!, sort: i })))
    const sync = (now = new Date()) => syncSlotHolds(db, now, { missionIds: [mission] })
    const heldOf = async () => (await creditsSummary(db, ids.b!)).held
    const leave = () => db.delete(s.slotAssignment).where(and(eq(s.slotAssignment.missionId, mission), eq(s.slotAssignment.memberId, ids.b!)))
    const take = (slotId: number) => db.insert(s.slotAssignment).values({ missionId: mission, slotId, memberId: ids.b! })
    const h0 = await heldOf()
    // Dreimal hin und her wechseln: einmal 7 vorgemerkt
    for (const slot of [...slots, ...slots]) {
      await leave()
      await take(slot)
      await sync()
    }
    expect(await heldOf()).toBe(h0 + 7)
    expect((await creditsStatement(db, ids.b!)).holds.filter(h => h.ref === `mission:${mission}`)).toHaveLength(1)
    // Ausslotten gibt zurück, erneutes Einslotten merkt wieder vor (vorher: blieb frei)
    await leave()
    expect(await sync()).toEqual({ placed: 0, released: 1 })
    expect(await heldOf()).toBe(h0)
    await take(slots[0]!)
    expect(await sync()).toEqual({ placed: 1, released: 0 })
    expect(await heldOf()).toBe(h0 + 7)
    // Nie geschlossen, ohne AAR: Vormerkung bleibt slotHoldDays nach dem geplanten Ende, dann zurück
    await saveCreditsSettings(db, actor(), { slotHoldDays: 3 })
    expect((await loadCreditsSettings(db)).slotHoldDays).toBe(3)
    expect(await sync(new Date('2091-07-03T21:00:00Z'))).toEqual({ placed: 0, released: 0 })
    expect(await sync(new Date('2091-07-05T21:00:00Z'))).toEqual({ placed: 0, released: 1 })
    expect(await sync(new Date('2091-07-06T21:00:00Z'))).toEqual({ placed: 0, released: 0 })
    expect(await heldOf()).toBe(h0)
    await saveCreditsSettings(db, actor(), { slotHoldDays: 30 })
  })
  it('Meilensteine: Grundstufe zahlt nichts, nächste Schwelle zahlt einmal, Ja/Nein-Bedingung, Neustart, Quelle aus läuft still mit', async () => {
    const scope = (ruleIds: number[], now = new Date()) => evaluateMilestones(db, now, { memberIds: [ids.a!, ids.b!], ruleIds })
    const part = async (day: number) => {
      const o = await operation(day)
      await db.insert(s.participation).values({ operationId: o.op, memberId: ids.a!, roleId: ids.rifle!, roleName: 'Schütze', areaId: ids.area! })
    }
    const base = { name: `${tag} Alle 2 Einsätze`, amount: 40, repeat: true, active: true }
    await expectError(saveCreditRule(db, actor(), null, { ...base, conditions: [] }), 400)
    const r1 = await saveCreditRule(db, actor(), null, { ...base, conditions: [{ kind: 'ops_total', value: 2 }] })
    expect(r1.restart).toBe(true)
    const before = await balanceOf(ids.a!)
    expect((await scope([r1.id])).paid).toBe(0)
    expect(await balanceOf(ids.a!)).toBe(before)

    // Zwei weitere Teilnahmen = nächste Stufe → einmal 40
    await part(15)
    await part(16)
    const hit = await scope([r1.id])
    expect(hit).toMatchObject({ paid: 1, sum: 40 })
    expect(await balanceOf(ids.a!)).toBe(before + 40)
    expect((await scope([r1.id])).paid).toBe(0)
    const [n] = await db.select({ title: s.notification.title }).from(s.notification).where(like(s.notification.dedupeKey, `credits-milestone:${ids.a}:%`))
    expect(n?.title).toBe('Meilenstein erreicht')

    // Einmalige Regel mit Ausbildungs-Meilenstein: erst mit dem Haken
    const ms = await insertId(db.insert(s.milestone).values({ areaId: ids.area!, name: `${tag} Funkschein` }))
    const r2 = await saveCreditRule(db, actor(), null, { name: `${tag} Funkschein`, amount: 15, repeat: false, active: true, conditions: [{ kind: 'milestone', value: 1, milestoneId: ms }, { kind: 'ops_total', value: 1 }] })
    expect((await scope([r2.id])).paid).toBe(0)
    await db.insert(s.memberMilestone).values({ memberId: ids.a!, milestoneId: ms, achievedOn: '2091-05-20' })
    expect(await scope([r2.id])).toMatchObject({ paid: 1, sum: 15 })
    expect((await scope([r2.id])).paid).toBe(0)

    // Bedingungen geändert → beginnt beim heutigen Stand, zahlt nichts nach
    const r1b = await saveCreditRule(db, actor(), r1.id, { ...base, conditions: [{ kind: 'ops_total', value: 1 }] })
    expect(r1b.restart).toBe(true)
    expect((await scope([r1.id])).paid).toBe(0)
    // Nur der Betrag geändert → kein Neustart
    expect((await saveCreditRule(db, actor(), r1.id, { ...base, amount: 10, conditions: [{ kind: 'ops_total', value: 1 }] })).restart).toBe(false)

    // Quelle aus: Stufe läuft still mit, beim Einschalten wird nichts nachgezahlt
    const st = await loadCreditsSettings(db)
    await saveCreditsSettings(db, actor(), { config: { ...st.config, sources: { ...st.config.sources, milestone: false } } })
    await part(17)
    const mid = await balanceOf(ids.a!)
    expect((await scope([r1.id])).paid).toBe(0)
    await saveCreditsSettings(db, actor(), { config: st.config })
    expect((await scope([r1.id])).paid).toBe(0)
    expect(await balanceOf(ids.a!)).toBe(mid)
    await part(18)
    expect(await scope([r1.id])).toMatchObject({ paid: 1, sum: 10 })

    // Eigener Fortschritt und Grundstatistik
    const mine = await myMilestones(db, ids.a!)
    const one = mine.find(m => m.id === r1.id)
    expect(one).toMatchObject({ repeat: true, paid: 50 })
    expect(mine.find(m => m.id === r2.id)).toMatchObject({ done: true, paid: 15 })
    const stats = await creditStats(db)
    expect(stats.accounts).toBeGreaterThanOrEqual(3)
    expect(stats.sources.some(x => x.key === 'milestone')).toBe(true)
    expect(stats.months).toHaveLength(12)

    // Löschen: gebuchte Credits bleiben
    await deleteCreditRule(db, actor(), r1.id)
    await deleteCreditRule(db, actor(), r2.id)
    expect(await sumOf(ids.a!, 'milestone')).toBe(65)
  })
  it('Rang-Zuschlag (WUN-70, FED-14): Prozent je Stufe für ihre Ränge auf die Teilnahme, Rang zum Beginn des Einsatzes aus dem Rangverlauf', async () => {
    const bonus = { steps: [{ rankIds: [ids.r2!], pct: 10 }, { rankIds: [ids.r3!], pct: 20 }], stack: 'max' as const, applies: { ...DEFAULT_CREDITS_CONFIG.promotion.bonus.applies } }
    await saveCreditsSettings(db, actor(), { config: cfg({ roleBonus: [], streak: { ...cfg().streak, main_event: { n: 0, amount: 0 } }, promotion: { default: 25, ranks: {}, bonus } }) })
    // Probe war bis 10.06. Jäger, danach Gefreiter (aktueller Rang)
    await db.insert(s.memberRankLog).values({ memberId: ids.b!, fromRankId: ids.r2!, toRankId: ids.r3!, at: new Date(Date.UTC(2091, 5, 10, 12)) })
    const early = await operation(5, { month: 6 })
    const late = await operation(20, { month: 6 })
    await db.insert(s.participation).values([
      { operationId: early.op, memberId: ids.b!, roleId: ids.rifle!, roleName: 'Schütze', areaId: ids.area! },
      { operationId: late.op, memberId: ids.b!, roleId: ids.rifle!, roleName: 'Schütze', areaId: ids.area! },
    ])
    const before = await sumOf(ids.b!, 'rankBonus')
    await reconcile()
    // 39 × 10 % = 3,9 → 4 (Jäger) und 39 × 20 % = 7,8 → 8 (Gefreiter)
    expect(await sumOf(ids.b!, 'rankBonus') - before).toBe(12)
    const st = await creditsStatement(db, ids.b!, { source: 'rankBonus' })
    expect(st.entries.map(e => e.note)).toContain(`Rang-Zuschlag ${tag} Gefreiter +20 % – „${tag} Einsatz 20“`)
    // Spätere Degradierung ändert die abgerechneten Einsätze nicht
    await db.insert(s.memberRankLog).values({ memberId: ids.b!, fromRankId: ids.r3!, toRankId: ids.r2!, at: new Date(Date.UTC(2091, 5, 25, 12)) })
    expect((await reconcile()).entries).toBe(0)
    // Quelle aus (neuer Regelstand) wirkt nicht rückwirkend auf schon abgerechnete Einsätze
    await saveCreditsSettings(db, actor(), { config: cfg({ sources: { ...cfg().sources, rankBonus: false }, promotion: { default: 25, ranks: {}, bonus } }) })
    expect((await reconcile()).entries).toBe(0)
    expect(await sumOf(ids.b!, 'rankBonus') - before).toBe(12)
  })
})
