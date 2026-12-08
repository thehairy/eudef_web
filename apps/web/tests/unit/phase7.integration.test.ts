/**
 * Beförderungen, Dienstakte und Sanktionen (Phase 7) gegen eine echte MySQL: Rang ändern, vormerken, aussprechen,
 * Vorschläge freigeben, Wechselregeln, Korrekturen, Entlassung/Wiederaufnahme, Staffel und Sanktion mit Wirkung,
 * Sanktionsmatrix mit Rücknahme, automatische Vergehen aus dem AAR, Punkteabbau und 06.4/06.5.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen, Ränge und Vergehen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, schema as s, type StoredGroup } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { aarForm } from '../../server/lib/aar.ts'
import { setSignup, takeSlot, type Viewer } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { careerReadyMap, decidePromotion, planPromotion, promote, promotionInfoOf, promotionPlans, pronouncePlan, requestPromotion, withdrawPlan } from '../../server/lib/promotions.ts'
import { applyRankAction, rankAdminData, removeInsignia, setInsignia } from '../../server/lib/rank-admin.ts'
import { deleteRecord, dischargeMember, fixRecord, logRecord, reinstateMember } from '../../server/lib/records.ts'
import { applySanctionAction, sanctionAdminData } from '../../server/lib/sanction-admin.ts'
import {
  absenceRecordRows, addRecordEntry, decayOffenses, imposeOffense, matrixBox, matrixFormData, matrixProposal, resetCounter, revokeOffense, sanctionBox, sanctionStates, syncAutoOffense,
} from '../../server/lib/sanctions.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Beförderungen, Dienstakte und Sanktionen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `p${Date.now().toString(36)}`
  const pc = Math.random().toString(36).slice(2, 5).toUpperCase()
  const ids: Record<string, number> = {}
  const PEOPLE = ['chef', 'muster', 'probe', 'zeus', 'neu']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
  const CHEF = ['promo.direct', 'promo.approve', 'person.records', 'person.recordsEdit', 'person.sanction', 'person.sanctions', 'sanc.kpf', 'mission.create', 'ranks.edit', 'sanctions.rules']
  const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const records = (key: string) => db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids[key]!))
  const member = async (key: string) => (await db.select().from(s.member).where(eq(s.member.id, ids[key]!)))[0]!

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `K${tag}`.slice(0, 16), name: `${tag} Kern`, color: '#888888' }))
    ids.role = await insertId(db.insert(s.role).values({ name: `${tag} Schütze`, slug: `${tag}-schuetze`, areaId: ids.area, baseUnlock: true }))
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Mannschaft`, sort: 90 }))
    ids.career2 = await insertId(db.insert(s.career).values({ name: `${tag} Truppführung`, sort: 91 }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: `${tag}`.slice(0, 16), name: `${tag} Gruppe`, color: '#777777', sort: 90 }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: pc, name: `${tag} Tabelle`, careerId: ids.career, sort: 90 }))
    const rank = (name: string, sort: number) => insertId(db.insert(s.rank).values({ trackId: ids.track!, groupId: ids.group!, name: `${tag} ${name}`, sort, kiHours: 10 }))
    ids.r0 = await rank('Schütze', 0)
    ids.r1 = await rank('Gefreiter', 1)
    ids.r2 = await rank('Obergefreiter', 2)
    ids.track2 = await insertId(db.insert(s.rankTrack).values({ code: `${pc}T`.slice(0, 4), name: `${tag} Truppführer`, careerId: ids.career2, sort: 91 }))
    ids.t0 = await insertId(db.insert(s.rank).values({ trackId: ids.track2, groupId: ids.group!, name: `${tag} Unteroffizier`, sort: 0 }))
    for (const k of PEOPLE) {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, careerId: ids.career, rankId: k === 'chef' ? ids.r2 : ids.r1, lastPromotionOn: day(-100), joinedOn: day(-200) }))
    }
    // Matrix-Stammdaten mit eigenen Codes (06.5)
    const lv = (key: string, level: number) => insertId(db.insert(s.sanctionLevel).values({ key: `${pc}${key}`, name: `${tag} Ebene ${key}`, level }))
    ids.lvKpf = await lv('k', 4)
    ids.lvZeus = await lv('z', 2)
    const pen = (code: string, effect: string) => insertId(db.insert(s.penalty).values({ code: `${pc}${code}`, name: `${tag} ${code}`, effect, sort: 90 }))
    ids.pVW = await pen('VW', 'none')
    ids.pE1 = await pen('E1', 'hE')
    ids.pE4 = await pen('E4', 'degrade')
    ids.pE7 = await pen('E7', 'expel')
    ids.pE8 = await pen('E8', 'rlock')
    ids.off = await insertId(db.insert(s.offense).values({ key: `${tag}a`, name: `${tag} Vergehen`, sort: 90 }))
    await db.insert(s.offenseStage).values([
      { offenseId: ids.off, stage: 1, levelId: ids.lvZeus, minText: 'Verwarnung' },
      { offenseId: ids.off, stage: 2, levelId: ids.lvKpf, minText: 'E1' },
      { offenseId: ids.off, stage: 3, levelId: ids.lvKpf },
    ])
    await db.insert(s.offenseStagePenalty).values([
      ...[ids.pVW, ids.pE1].map(penaltyId => ({ offenseId: ids.off!, stage: 1, penaltyId })),
      ...[ids.pE1, ids.pE4, ids.pE7, ids.pE8].map(penaltyId => ({ offenseId: ids.off!, stage: 2, penaltyId })),
    ])
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.offenseRecord).where(inArray(s.offenseRecord.memberId, members))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.offense).where(like(s.offense.key, `${tag}%`))
    await db.delete(s.penalty).where(like(s.penalty.code, `${pc}%`))
    await db.delete(s.sanctionLevel).where(like(s.sanctionLevel.key, `${pc}%`))
    await db.delete(s.rank).where(inArray(s.rank.trackId, [ids.track!, ids.track2!]))
    await db.delete(s.rankTrack).where(inArray(s.rankTrack.id, [ids.track!, ids.track2!]))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(like(s.career.name, `${tag}%`))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Rang sofort ändern, rückwirkend, mit Akteneintrag; Arten und Begründung (ZR-14, ZR-16, RE-09)', async () => {
    const chef = viewer('chef', CHEF)
    await expectError(promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'extraordinary', reason: ' ' }), 400, 'Begründung')
    await expectError(promote(db, chef, ids.muster!, { toRankId: ids.r0!, kind: 'regular', reason: '' }), 400, 'Degradierung')
    await promote(db, chef, ids.muster!, { toRankId: ids.r2!, kind: 'extraordinary', reason: 'Einsatz', date: day(-3) })
    const m = await member('muster')
    expect(m.rankId).toBe(ids.r2)
    expect(m.lastPromotionOn).toBe(day(-3))
    expect((await records('muster')).find(r => r.kind === 'BEFÖRDERUNG')).toMatchObject({ date: day(-3), text: expect.stringContaining('Außerordentliche Beförderung') })
    await promote(db, chef, ids.muster!, { toRankId: ids.r1!, kind: 'demotion', reason: 'Probe' })
    expect((await member('muster')).rankId).toBe(ids.r1)
    expect((await records('muster')).some(r => r.kind === 'DEGRADIERUNG')).toBe(true)
  })

  it('Vormerken, zurückziehen, aussprechen (ZR-15, AA-13, DO-24)', async () => {
    const chef = viewer('chef', CHEF)
    await planPromotion(db, chef, ids.probe!, { toRankId: ids.r2!, kind: 'regular', reason: '' })
    await expectError(planPromotion(db, chef, ids.probe!, { toRankId: ids.r2!, kind: 'regular', reason: '' }), 409)
    const [p1] = await promotionPlans(db, { memberId: ids.probe! })
    await withdrawPlan(db, chef, p1!.id)
    await planPromotion(db, chef, ids.probe!, { toRankId: ids.r2!, kind: 'regular', reason: 'gute Leistung' })
    const [p2] = await promotionPlans(db, { memberId: ids.probe! })
    expect((await promotionInfoOf(db, ids.probe!))).toBeTruthy()
    await pronouncePlan(db, viewer('zeus'), p2!.id, 'bei „Probe“')
    expect((await member('probe')).rankId).toBe(ids.r2)
    expect((await promotionPlans(db, { memberId: ids.probe! })).length).toBe(0)
    expect((await records('probe')).find(r => r.kind === 'BEFÖRDERUNG')!.text).toContain(`ausgesprochen bei „Probe“ durch ${tag}-zeus`)
  })

  it('Ältere Vorschläge aus dem AAR freigeben oder ablehnen (ZR-13, RE-11)', async () => {
    const opId = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Einsatz`, date: day(-1) }))
    const req = await requestPromotion(db, viewer('zeus'), opId, ids.neu!, ids.r2!)
    expect(req).toBeTypeOf('number')
    expect(await requestPromotion(db, viewer('zeus'), opId, ids.neu!, ids.r2!)).toBeNull()
    await decidePromotion(db, viewer('chef', CHEF), req!, true, 'passt')
    expect((await member('neu')).rankId).toBe(ids.r2)
    await expectError(decidePromotion(db, viewer('chef', CHEF), req!, false, ''), 404)
  })

  it('Wechselregeln schlagen Laufbahnen vor (ZR-06, AD-21)', async () => {
    await db.insert(s.careerRule).values({ careerId: ids.career2!, minRankId: ids.r2, serviceDays: 100 })
    const ready = await careerReadyMap(db, [ids.probe!, ids.muster!])
    expect(ready.get(ids.probe!)?.map(c => c.id)).toContain(ids.career2)
    expect(ready.get(ids.muster!)).toBeUndefined()
  })

  it('Dienstakte korrigieren mit Protokoll, ändert keinen Rang; eigene Akte gesperrt (DO-12, DO-13, DO-14, RE-27)', async () => {
    const chef = viewer('chef', CHEF)
    const before = await member('probe')
    const rec = (await records('probe')).find(r => r.kind === 'BEFÖRDERUNG')!
    await fixRecord(db, chef, ids.probe!, rec.id, { kind: 'SONSTIGES', text: 'korrigiert', date: day(-5) })
    const [fix] = await db.select().from(s.recordFix).where(eq(s.recordFix.memberId, ids.probe!))
    expect(fix!.text).toContain('Art BEFÖRDERUNG → SONSTIGES')
    expect((await member('probe')).rankId).toBe(before.rankId)
    expect((await member('probe')).lastPromotionOn).toBe(before.lastPromotionOn)
    await deleteRecord(db, chef, ids.probe!, rec.id)
    expect((await records('probe')).some(r => r.id === rec.id)).toBe(false)
    const self = viewer('probe', CHEF)
    await logRecord(db, ids.probe!, 'SONSTIGES', 'eigener Eintrag', null)
    const own = (await records('probe'))[0]!
    await expectError(fixRecord(db, self, ids.probe!, own.id, { text: 'x' }), 403)
    await expectError(deleteRecord(db, self, ids.probe!, own.id), 403)
    await expectError(addRecordEntry(db, self, ids.probe!, { kind: 'SONSTIGES', date: day(0), text: 'x' }), 403)
    await expectError(resetCounter(db, self, ids.probe!, false), 403)
    await expectError(addRecordEntry(db, viewer('chef', ['person.sanctions']), ids.probe!, { kind: 'SONSTIGES', date: day(0), text: 'x' }), 403)
    // Superuser dürfen die eigene Dienstakte trotzdem bearbeiten
    const su = { ...self, isSuperuser: true }
    await fixRecord(db, su, ids.probe!, own.id, { text: 'selbst korrigiert' })
    expect((await records('probe')).find(r => r.id === own.id)!.text).toBe('selbst korrigiert')
    await addRecordEntry(db, su, ids.probe!, { kind: 'SONSTIGES', date: day(0), text: 'selbst eingetragen' })
    expect((await records('probe')).some(r => r.text.startsWith('selbst eingetragen'))).toBe(true)
    await deleteRecord(db, su, ids.probe!, own.id)
    expect((await records('probe')).some(r => r.id === own.id)).toBe(false)
  })

  it('Entlassung trägt aus kommenden Missionen aus, Wiederaufnahme hebt sie auf; Missionsleitung schlägt Beförderungen vor (MG-10, MG-11, DO-20, GR-05, RE-26)', async () => {
    const slot = { roleId: ids.role!, areaId: ids.area!, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] }
    const groups: StoredGroup[] = [{ key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot, slot] }]
    const input: MissionCreateInput = {
      type: 'main_event', title: `${tag} Zukunft`, date: day(10), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
      dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, groups, limitsOverridden: false,
    }
    const m = await createMission(db, viewer('chef', CHEF), input)
    ids.mission = m.id
    // GR-05: Wer die Mission leitet, darf vorgemerkte Beförderungen auch ohne „promo.propose“ aussprechen; Vorschlagen im AAR gibt es nicht mehr
    const zeusForm = (await aarForm(db, m.id, viewer('zeus')))!
    expect(zeusForm).toMatchObject({ canPronounce: true })
    expect(zeusForm).not.toHaveProperty('canPropose')
    expect(zeusForm).not.toHaveProperty('promo')
    expect((await aarForm(db, m.id, viewer('muster')))?.canPronounce ?? false).toBe(false)
    await takeSlot(db, viewer('neu'), m.id, 'alpha:0')
    await addRecordEntry(db, viewer('chef', CHEF), ids.neu!, { kind: 'ENTLASSUNG', date: day(0), text: 'Inaktivität' })
    expect((await member('neu')).dischargedOn).toBe(day(0))
    expect(await db.select().from(s.slotAssignment).where(and(eq(s.slotAssignment.memberId, ids.neu!), eq(s.slotAssignment.missionId, m.id)))).toHaveLength(0)
    expect((await records('neu')).find(r => r.kind === 'ENTLASSUNG')!.text).toContain('Inaktivität')
    expect(await dischargeMember(db, null, ids.neu!, 'nochmal')).toBe(false)
    expect(await reinstateMember(db, viewer('chef', CHEF), ids.neu!)).toBe(true)
    expect((await member('neu')).dischargedOn).toBeNull()
    expect((await records('neu')).some(r => r.kind === 'WIEDERAUFNAHME')).toBe(true)
  })

  it('Unentschuldigtes Fehlen: Akte, Staffel, Sanktion mit Wirkung, Slot gesperrt, Zusage frei, Box und Zurücksetzen (AA-20, SA-01, SA-02, DO-21, DO-26, DO-27, RE-28)', async () => {
    const opId = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Gefehlt`, date: day(-2), startsAt: new Date(Date.now() - 2 * 864e5) }))
    const aarId = await insertId(db.insert(s.aar).values({ operationId: opId, status: 'final' }))
    await db.insert(s.absence).values({ aarId, memberId: ids.muster!, status: 'unexcused', roleId: ids.role!, kind: 'slot' })
    expect((await absenceRecordRows(db, ids.muster!)).map(r => r.kind)).toEqual(['FEHLEN'])
    let st = (await sanctionStates(db, [ids.muster!])).get(ids.muster!)!
    expect(st.absences).toHaveLength(1)
    expect(st.state.list.some(w => w.kind === 'wait' && w.hours === 2)).toBe(true)

    await expectError(addRecordEntry(db, viewer('chef', ['person.records']), ids.muster!, { kind: 'SANKTION', date: day(0), text: 'Verhalten', effects: { wait: { hours: 6, days: 10 } } }), 403)
    await addRecordEntry(db, viewer('chef', CHEF), ids.muster!, { kind: 'SANKTION', date: day(0), text: 'Verhalten', effects: { wait: { hours: 6, days: 10 }, block: { roleIds: [ids.role!], days: 5 } } })
    st = (await sanctionStates(db, [ids.muster!])).get(ids.muster!)!
    expect(st.absences).toHaveLength(1)
    expect(st.manual).toHaveLength(1)
    // SA-02: Wartezeit sperrt das Slotten, Zu- und Absagen geht trotzdem
    await expectError(takeSlot(db, viewer('muster'), ids.mission!, 'alpha:1'), 409)
    await setSignup(db, viewer('muster'), ids.mission!, { status: 'no', comment: '' })
    const box = await sanctionBox(db, ids.muster!)
    expect(box.active.map(a => a.kind).sort()).toEqual(['block', 'wait', 'wait'])
    await resetCounter(db, viewer('chef', CHEF), ids.muster!, true)
    expect((await sanctionBox(db, ids.muster!)).active).toHaveLength(0)
    expect((await records('muster')).some(r => r.text.includes('Zähler für unentschuldigtes Fehlen zurückgesetzt – laufende Sanktionen aufgehoben'))).toBe(true)
  })

  it('Matrix: Ebene prüfen, Strafen anwenden, vollständig zurücknehmen (SA-11, SA-12, SA-18, SA-19, SA-20, SA-24, RE-30 bis RE-33, DO-25)', async () => {
    const chef = viewer('chef', CHEF)
    const zgf = viewer('zeus', ['sanc.zgf'])
    expect((await matrixProposal(db, zgf, ids.probe!, ids.off!)).may).toBe(false)
    expect((await matrixProposal(db, viewer('zeus', ['sanc.zeus']), ids.probe!, ids.off!)).may).toBe(true)
    // Zeus des Einsatzes hat für Vergehen darin mindestens Ebene Zeus/Admin
    const opId = await insertId(db.insert(s.operation).values({ type: 'main_event', title: `${tag} Matrix`, date: day(-1) }))
    await db.insert(s.operationZeus).values({ operationId: opId, position: 0, memberId: ids.zeus! })
    expect((await matrixProposal(db, zgf, ids.probe!, ids.off!, { operationId: opId })).may).toBe(true)
    await expectError(imposeOffense(db, zgf, ids.probe!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}VW` }] }), 403)
    await expectError(imposeOffense(db, viewer('probe', CHEF), ids.probe!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}VW` }] }), 403)
    const first = await imposeOffense(db, zgf, ids.probe!, { offenseId: ids.off!, operationId: opId, reason: 'Teamkill', penalties: [{ code: `${pc}VW` }] })
    expect(first.stage).toBe(1)
    expect(first.message).toContain(`${tag}-probe`)
    await imposeOffense(db, chef, ids.probe!, { offenseId: ids.off!, reason: 'nochmal', penalties: [{ code: `${pc}VW` }] })

    // Zweimal Stufe 1 → Stufe 2 mit Abzug, Degradierung, Rangsperre und Ausschluss
    const before = await member('probe')
    const p2 = await matrixProposal(db, chef, ids.probe!, ids.off!)
    expect(p2.stage).toBe(2)
    const res = await imposeOffense(db, chef, ids.probe!, {
      offenseId: ids.off!, reason: 'schwer',
      penalties: [{ code: `${pc}E1`, hours: 5, areaId: ids.area! }, { code: `${pc}E4`, rankId: ids.r1! }, { code: `${pc}E8`, weeks: 6 }, { code: `${pc}E7` }],
    })
    let m = await member('probe')
    expect(m.rankId).toBe(ids.r1)
    expect(m.dischargedOn).not.toBeNull()
    const [lock] = await db.select().from(s.rankLock).where(eq(s.rankLock.offenseRecordId, res.recordId))
    expect(lock!.until.getTime()).toBeGreaterThan(Date.now() + 41 * 864e5)
    const [minus] = await db.select().from(s.specialTime).where(eq(s.specialTime.offenseRecordId, res.recordId))
    expect(Number(minus!.hours)).toBe(-5)
    const mb = await matrixBox(db, chef, ids.probe!)
    expect(mb).toBeTruthy()

    await expectError(revokeOffense(db, viewer('probe', CHEF), ids.probe!, res.recordId), 403, 'selbst')
    await expectError(revokeOffense(db, zgf, ids.probe!, res.recordId), 403)
    await revokeOffense(db, chef, ids.probe!, res.recordId)
    m = await member('probe')
    expect(m.rankId).toBe(before.rankId)
    expect(m.lastPromotionOn).toBe(before.lastPromotionOn)
    expect(m.dischargedOn).toBeNull()
    expect((await db.select().from(s.rankLock).where(eq(s.rankLock.id, lock!.id)))[0]!.revokedAt).not.toBeNull()
    const times = await db.select().from(s.specialTime).where(eq(s.specialTime.offenseRecordId, res.recordId))
    expect(times.reduce((a, t) => a + Number(t.hours), 0)).toBe(0)
  })

  it('Rücknahme der Degradierung nach Rangänderung nur als Prüfhinweis (SA-19)', async () => {
    const chef = viewer('chef', CHEF)
    const res = await imposeOffense(db, chef, ids.muster!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}VW` }] })
    expect(res.stage).toBe(1)
    await imposeOffense(db, chef, ids.muster!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}VW` }] })
    await db.update(s.member).set({ rankId: ids.r2 }).where(eq(s.member.id, ids.muster!))
    const r = await imposeOffense(db, chef, ids.muster!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}E4`, rankId: ids.r1! }] })
    await promote(db, chef, ids.muster!, { toRankId: ids.r0!, kind: 'demotion', reason: 'dazwischen' })
    await revokeOffense(db, chef, ids.muster!, r.recordId)
    expect((await member('muster')).rankId).toBe(ids.r0)
    expect((await records('muster')).some(x => x.text.includes('Degradierung nicht zurückgenommen'))).toBe(true)
  })

  it('Degradierung vom ersten Rang einer Laufbahn in die frühere Laufbahn mit Laufbahnwechsel, Rücknahme stellt beides her', async () => {
    const chef = viewer('chef', CHEF)
    await db.update(s.member).set({ rankId: ids.t0, careerId: ids.career2 }).where(eq(s.member.id, ids.probe!))
    const form = await matrixFormData(db, chef, ids.probe!)
    expect(form.lowerRanks.slice(0, 3)).toEqual([
      { id: ids.r2, name: `${tag} Obergefreiter`, track: `${tag} Tabelle`, careerChange: true },
      { id: ids.r1, name: `${tag} Gefreiter`, track: `${tag} Tabelle`, careerChange: true },
      { id: ids.r0, name: `${tag} Schütze`, track: `${tag} Tabelle`, careerChange: true },
    ])
    const r = await imposeOffense(db, chef, ids.probe!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}E4`, rankId: ids.r2! }] })
    expect(await member('probe')).toMatchObject({ rankId: ids.r2, careerId: ids.career })
    expect((await records('probe')).some(x => x.kind === 'LAUFBAHN' && x.text.includes(`${tag} Truppführung → ${tag} Mannschaft`))).toBe(true)
    // höherer Rang einer früheren Laufbahn ist kein niedrigerer Rang
    await expectError(imposeOffense(db, chef, ids.probe!, { offenseId: ids.off!, reason: '', penalties: [{ code: `${pc}E4`, rankId: ids.t0! }] }), 400, 'kein niedrigerer Rang')
    await revokeOffense(db, chef, ids.probe!, r.recordId)
    expect(await member('probe')).toMatchObject({ rankId: ids.t0, careerId: ids.career2 })
    await db.update(s.member).set({ rankId: ids.r1, careerId: ids.career }).where(eq(s.member.id, ids.probe!))
  })

  it('Automatisches Vergehen bei Fehlen im Manöver, zurück bei Entschuldigung (SA-10)', async () => {
    const [has] = await db.select().from(s.offense).where(eq(s.offense.autoSource, 'drill_absence'))
    if (!has) {
      const id = await insertId(db.insert(s.offense).values({ key: `${tag}m`, name: `${tag} Manöver`, autoSource: 'drill_absence', sort: 91 }))
      await db.insert(s.offenseStage).values({ offenseId: id, stage: 1, levelId: ids.lvKpf! })
    }
    const opId = await insertId(db.insert(s.operation).values({ type: 'drill', title: `${tag} Manöver`, date: day(-1), durationHours: 4 }))
    const aarId = await insertId(db.insert(s.aar).values({ operationId: opId, status: 'final' }))
    await db.insert(s.absence).values({ aarId, memberId: ids.zeus!, status: 'unexcused', kind: 'drill' })
    await syncAutoOffense(db, opId, ids.zeus!)
    const recs = await db.select().from(s.offenseRecord).where(and(eq(s.offenseRecord.memberId, ids.zeus!), eq(s.offenseRecord.operationId, opId)))
    expect(recs).toHaveLength(1)
    await syncAutoOffense(db, opId, ids.zeus!)
    expect(await db.select().from(s.offenseRecord).where(and(eq(s.offenseRecord.memberId, ids.zeus!), eq(s.offenseRecord.operationId, opId)))).toHaveLength(1)
    await db.update(s.absence).set({ status: 'excused' }).where(eq(s.absence.aarId, aarId))
    await syncAutoOffense(db, opId, ids.zeus!)
    expect((await db.select().from(s.offenseRecord).where(eq(s.offenseRecord.id, recs[0]!.id)))[0]!.revokedAt).not.toBeNull()
  })

  it('Punkteabbau-Job markiert abgebaute Einträge und schreibt die Akte (SA-15)', async () => {
    const old = new Date(Date.now() - 400 * 864e5)
    const id = await insertId(db.insert(s.offenseRecord).values({ memberId: ids.chef!, offenseId: ids.off!, stage: 1, at: old, byName: 'Test' }))
    await decayOffenses(db)
    expect((await db.select().from(s.offenseRecord).where(eq(s.offenseRecord.id, id)))[0]!.decayedAt).not.toBeNull()
    expect((await records('chef')).some(r => r.text.startsWith('Sanktionspunkte abgebaut'))).toBe(true)
  })

  it('06.4 Ränge: Ø Missionsdauer, Ranggruppen, Rang nur ohne Träger löschbar, Abzeichen (AD-14, AD-15, RE-18)', async () => {
    const chef = viewer('chef', CHEF)
    const data = await rankAdminData(db)
    expect(data.avgText).toBeTruthy()
    expect(data.tracks.find(t => t.id === ids.track)!.ranks.map(r => r.id)).toEqual([ids.r0, ids.r1, ids.r2])
    await expectError(applyRankAction(db, chef, { type: 'rank.delete', id: ids.r1! }), 400, 'niemand')
    const { id } = await applyRankAction(db, chef, { type: 'rank.create', trackId: ids.track!, name: `${tag} Neu` })
    await applyRankAction(db, chef, { type: 'rank.delete', id: id! })
    expect(await db.select().from(s.rank).where(eq(s.rank.id, id!))).toHaveLength(0)
    // Standardabzeichen hängt am Namen: Umbenennen schreibt den Pfad fest, das Bild bleibt
    const { id: std } = await applyRankAction(db, chef, { type: 'rank.create', trackId: ids.track!, name: 'Jäger' })
    const base = { abbr: '', groupId: ids.group!, kiHours: 0, kiTotalHours: 0, leadHours: 0, platoonLeadHours: 0, missionSupportHours: 0, minTimeFactor: null, fixedMinDays: null, fixedRegularDays: null, appointment: false, func: '', note: '', extraRequirement: '' }
    await applyRankAction(db, chef, { type: 'rank.update', id: std!, name: `${tag} Jäger umbenannt`, ...base })
    expect((await db.select().from(s.rank).where(eq(s.rank.id, std!)))[0]!.insignia).toBe('/img/ranks/01-jaeger.png')
    await applyRankAction(db, chef, { type: 'rank.delete', id: std! })
    // Abzeichen: nur Bilder, max. 1 MB (AD-14)
    await expectError(setInsignia(db, chef, ids.r0!, 'text/html', 'PGI+'), 400, 'Bild')
    await expectError(setInsignia(db, chef, ids.r0!, 'image/png', 'A'.repeat(1_500_000)), 400, '1 MB')
    await setInsignia(db, chef, ids.r0!, 'image/png', 'iVBORw0KGgo=')
    expect((await db.select().from(s.rank).where(eq(s.rank.id, ids.r0!)))[0]!.insignia).toMatch(new RegExp(`^/api/ranks/${ids.r0}/insignia`))
    await removeInsignia(db, chef, ids.r0!)
    expect((await db.select().from(s.rank).where(eq(s.rank.id, ids.r0!)))[0]!.insignia).toBeNull()
  })

  it('06.5 Sanktionen: Stufe speichern, Vergehen anlegen, Audit (AD-16, SA-09, SA-13, RE-29)', async () => {
    const chef = viewer('chef', CHEF)
    await applySanctionAction(db, chef, {
      type: 'stage.save', offenseId: ids.off!, stage: 3, exists: true, levelId: ids.lvKpf!, minText: 'E7', maxText: '/', midText: '/', allowed: [`${pc}E7`], auto: [],
    })
    const data = await sanctionAdminData(db)
    const off = data.offenses.find(o => o.id === ids.off)!
    expect(off.stages[2]).toMatchObject({ exists: true, minText: 'E7', allowed: [`${pc}E7`] })
    expect(data.penalties.find(p => p.code === `${pc}E8`)!.effect).toBe('rlock')
    expect((await db.select().from(s.auditLog).where(and(eq(s.auditLog.actorId, ids.chef!), eq(s.auditLog.action, 'sanctions.stage.save')))).length).toBe(1)
  })
})
