/**
 * AAR, Zeiten, Feedback und Fehlen (Phase 6) gegen eine echte MySQL: ausstehender AAR mit Frist und Sperre,
 * Veröffentlichen mit Anwesenheit, Nachslotten und Fehlen, Pflicht-Feedback mit zurückgehaltener Zeit,
 * Sichtbarkeit der Auswertung, Ausbildung mit Ausbilder-Faktor, Manöver, Nachbearbeitung, Stundenkonten.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen, Rollen und Bereiche mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, isNotNull, like, schema as s, type StoredGroup } from '@eudef/db'
import { aarBlock, type AarInput, aarForm, pendingAars, publishAar, trainerFactor } from '../../server/lib/aar.ts'
import {
  attendAbsence, deleteAbsence, editEvent, eventView, givePersonFeedback, heldParticipations, pendingFeedback, personFeedbackOf, setAbsence, submitFeedback,
} from '../../server/lib/event.ts'
import { AAR_ANONYMITY_SETTING } from '@eudef/domain'
import { PROMOTION_AREAS_SETTING } from '../../server/lib/promotions.ts'
import { accountsOf, addSpecialTime, memberHours, saveAreas, setPromotionDate, areasAdmin } from '../../server/lib/hours.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { unreadFeedback } from '../../server/lib/feedback-admin.ts'
import { takeSlot, type Viewer } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'
import { missionList } from '../../server/lib/mission-view.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('AAR, Zeiten und Feedback gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `a${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['zeus', 'muster', 'probe', 'neu', 'vorl', 'chef', 'gast', 'ausb', 'anw']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const ALL = ['mission.create', 'mission.training', 'mission.drill', 'mission.manage', 'event.edit', 'event.offduty', 'feedback.view', 'feedback.worst', 'person.hours', 'promo.propose']
  const nameOfKey = (id: number) => `${tag}-${Object.keys(ids).find(k => ids[k] === id && PEOPLE.includes(k))}`
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
  /** Feedbackbogen aus den mitgelieferten Fragen (Schlüssel mission, zeus, team, lead, best, worst, good) */
  const qid: Record<string, number> = {}
  type Fb = { mission?: number, zeus?: number, team?: number, lead?: number, best?: number, bestWhy?: string, worst?: number, worstWhy?: string, good?: string }
  const fb = (f: Fb) => ({
    answers: [
      ...(['mission', 'team', 'lead'] as const).filter(k => f[k] != null).map(k => ({ questionId: qid[k]!, targetId: null, value: f[k]!, text: '', memberId: null })),
      // FPS und Atmosphäre (AAR Schritt 3) wie die Missionsnote
      ...(f.mission != null ? (['fps', 'atmosphere'] as const).map(k => ({ questionId: qid[k]!, targetId: null, value: Math.min(5, f.mission!), text: '', memberId: null })) : []),
      ...(f.zeus != null ? [{ questionId: qid.zeus!, targetId: ids.zeus!, value: f.zeus, text: '', memberId: null }] : []),
      ...(f.best ? [{ questionId: qid.best!, targetId: null, value: null, text: f.bestWhy ?? '', memberId: f.best }] : []),
      ...(f.worst ? [{ questionId: qid.worst!, targetId: null, value: null, text: f.worstWhy ?? '', memberId: f.worst }] : []),
      ...(f.good ? [{ questionId: qid.good!, targetId: null, value: null, text: f.good, memberId: null }] : []),
      // Verhalten je Mitglied der eigenen Gruppe (AAR Schritt 4); Antworten zu Personen außerhalb fallen bei der Prüfung weg
      // Standardausrüstung (AAR Schritt 5, nur Teilnehmer; beim Zeus fällt die Antwort weg)
      ...(f.mission != null ? [{ questionId: qid.equipment_std!, targetId: null, value: 1, text: '', memberId: null }] : []),
      ...(f.mission != null ? PEOPLE.map(k => ({ questionId: qid.conduct!, targetId: ids[k]!, value: 4, text: '', memberId: null })) : []),
    ],
  })
  const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const slot = (roleId: number, areaId: number): StoredGroup['slots'][number] => ({
    roleId, areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [],
  })
  function groups(): StoredGroup[] {
    return [
      { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.hz!, ids.areaLead!)] },
      { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.rifle!, ids.areaInf!), slot(ids.rifle!, ids.areaInf!), slot(ids.medic!, ids.areaMed!)] },
    ]
  }
  function input(extra: Partial<MissionCreateInput> = {}): MissionCreateInput {
    return {
      type: 'main_event', title: `${tag} Probeeinsatz`, date: future(10), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
      dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, groups: groups(), limitsOverridden: false, ...extra,
    }
  }
  /** Mission in die Vergangenheit verlegen: Tag `daysAgo` vor heute, Beginn/Ende in UTC-Stunden */
  async function moveToPast(missionId: number, startsAt: Date, endsAt: Date) {
    await db.update(s.mission).set({ startsAt, endsAt, closedAt: endsAt }).where(eq(s.mission.id, missionId))
  }
  const slotId = async (missionId: number, key: string) => (await loadMissionState(db, missionId))!.slotIdOf.get(key)!
  const aar = (extra: Partial<AarInput> = {}): AarInput => ({
    result: 'fulfilled', summary: 'Auftrag erfüllt.', timeline: [{ time: '19:30', text: 'Phase 1' }], start: '19:00', end: '23:00', factor: '1',
    seats: [], absences: [], extraTraining: [], pronounce: [], ...extra,
  })

  beforeAll(async () => {
    for (const q of await db.select({ id: s.aarQuestion.id, key: s.aarQuestion.key }).from(s.aarQuestion)) if (q.key) qid[q.key] = q.id
    const area = async (code: string) => insertId(db.insert(s.area).values({ code: `${code}${tag}`.slice(0, 16), name: `${tag} ${code}`, color: '#888888' }))
    ids.areaInf = await area('I')
    ids.areaMed = await area('M')
    ids.areaLead = await area('F')
    // Weitergabe wie in den Sheets: Führung → Infanterie ×1, Medizin → Infanterie ×1
    await db.insert(s.areaTransfer).values([
      { fromAreaId: ids.areaLead, toAreaId: ids.areaInf, factor: 1 },
      { fromAreaId: ids.areaMed, toAreaId: ids.areaInf, factor: 1 },
    ])
    const role = async (name: string, areaId: number, baseUnlock = false) => insertId(db.insert(s.role).values({ name: `${tag} ${name}`, slug: `${tag}-${name.toLowerCase()}`, areaId, baseUnlock }))
    ids.hz = await role('Hauptzeus', ids.areaLead)
    ids.rifle = await role('Schütze', ids.areaInf, true)
    ids.medic = await role('Sanitäter', ids.areaMed, true)
    ids.careerExempt = await insertId(db.insert(s.career).values({ name: `${tag} Anwärter`, exemptFromDrills: true }))
    for (const k of PEOPLE) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, careerId: k === 'anw' ? ids.careerExempt : null }))
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    /* saveAreas hält die Beförderungsbereiche fest; nicht auf Test-Bereichen stehen lassen */
    await db.delete(s.setting).where(eq(s.setting.key, PROMOTION_AREAS_SETTING))
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.trainingBooking).where(like(s.trainingBooking.title, `${tag}%`))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, members))
    await db.delete(s.specialTime).where(inArray(s.specialTime.memberId, members))
    await db.delete(s.personFeedback).where(inArray(s.personFeedback.toMemberId, members))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.career).where(eq(s.career.id, ids.careerExempt!))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.areaTransfer).where(inArray(s.areaTransfer.fromAreaId, [ids.areaInf!, ids.areaMed!, ids.areaLead!]))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('ausstehender AAR: Kachel „AAR ausstehend“, Frist 24 h, danach Sperre für neue Missionen (AA-02, AA-03, MI-05, MI-06)', async () => {
    const zeus = viewer('zeus', ALL)
    const r = await createMission(db, zeus, input())
    ids.m1 = r.id
    for (const [k, key] of [['muster', 'alpha:2'], ['probe', 'alpha:0'], ['vorl', 'alpha:1']] as const) await takeSlot(db, viewer(k), r.id, key)
    // 2 Tage zurück, 19:00–23:00 Berlin (Winterzeit = UTC+1)
    const day = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)
    await moveToPast(r.id, new Date(`${day}T18:00:00Z`), new Date(`${day}T22:00:00Z`))
    ids.m1day = Number(day.replaceAll('-', ''))

    const soon = new Date(`${day}T23:00:00Z`)
    const p = await pendingAars(db, { hauptzeusId: ids.zeus, now: soon })
    expect(p.find(x => x.id === r.id)).toMatchObject({ overdue: false })
    expect(p.find(x => x.id === r.id)!.msLeft).toBe(23 * 36e5)
    expect(await aarBlock(db, ids.zeus!, soon)).toBeNull()

    const block = await aarBlock(db, ids.zeus!)
    expect(block?.id).toBe(r.id)
    await expectError(createMission(db, zeus, input()), 409, 'AAR')
    const list = await missionList(db, { memberId: ids.muster!, permissions: [] })
    expect(list.upcoming.find(c => c.id === r.id)?.aarPending).toBe(true)
    // Formular: nur für Hauptzeus und Verwalter bearbeitbar, Besetzung aus der Slotliste
    const f = (await aarForm(db, r.id, zeus))!
    expect(f.open && f.mayEdit).toBe(true)
    expect(f.planned.map(x => x.memberId).sort()).toEqual([ids.zeus, ids.muster, ids.probe, ids.vorl].sort())
    expect((await aarForm(db, r.id, viewer('muster')))!.mayEdit).toBe(false)
  })

  it('AAR veröffentlichen: Anwesenheit, anteilige Zeit, Nachslotten in neuen Slot, Fehlen, Archiv (AA-01, AA-05, AA-06, AA-09, AA-17, AA-29)', async () => {
    const m = ids.m1!
    await expectError(publishAar(db, viewer('muster'), m, aar()), 403)
    const alpha = (await loadMissionState(db, m))!.groups.find(g => g.key === 'alpha')!
    const res = await publishAar(db, viewer('zeus', ALL), m, aar({
      seats: [
        { memberId: ids.zeus!, slotId: await slotId(m, 'zeus:0'), newSlot: null, areaId: null, from: '', to: '' },
        { memberId: ids.muster!, slotId: await slotId(m, 'alpha:2'), newSlot: null, areaId: null, from: '', to: '' },
        { memberId: ids.probe!, slotId: await slotId(m, 'alpha:0'), newSlot: null, areaId: null, from: '20:00', to: '' },
        // Nachgeslottet in einen neuen Slot, Bereich geändert
        { memberId: ids.neu!, slotId: null, newSlot: { groupId: alpha.id!, roleId: ids.rifle! }, areaId: ids.areaMed!, from: '', to: '' },
      ],
    }))
    ids.op1 = res.operationId
    const [op] = await db.select().from(s.operation).where(eq(s.operation.id, res.operationId))
    expect(op!.creditHours).toBe(4)
    const parts = await db.select().from(s.participation).where(eq(s.participation.operationId, res.operationId))
    expect(parts).toHaveLength(4)
    expect(parts.find(p => p.memberId === ids.probe)).toMatchObject({ creditHours: 3, partial: true, areaId: ids.areaInf })
    expect(parts.find(p => p.memberId === ids.muster)).toMatchObject({ creditHours: null, areaId: ids.areaMed })
    expect(parts.find(p => p.memberId === ids.neu)).toMatchObject({ areaId: ids.areaMed })
    // vorl war geslottet und kam nicht: unentschuldigt
    const [a] = await db.select().from(s.aar).where(eq(s.aar.operationId, res.operationId))
    const abs = await db.select().from(s.absence).where(eq(s.absence.aarId, a!.id))
    expect(abs.map(x => [x.memberId, x.status])).toEqual([[ids.vorl, 'unexcused']])
    const slots = await db.select().from(s.aarSlot).where(eq(s.aarSlot.aarId, a!.id))
    expect(slots.find(x => x.memberId === ids.vorl)).toMatchObject({ noShow: true, absence: null })
    expect(slots.find(x => x.memberId === ids.neu)).toMatchObject({ change: 'new' })
    expect((await loadMissionState(db, m))!.m.status).toBe('ended')
    expect(await aarBlock(db, ids.zeus!)).toBeNull()
    await expectError(publishAar(db, viewer('zeus', ALL), m, aar()), 409)
  })

  it('Testphase (Ausfüllpflicht aus): nichts zurückgehalten; Bogen prüft Pflichtangaben, 7 Tage bearbeitbar (FB-02, FB-05)', async () => {
    const op = ids.op1!
    expect((await heldParticipations(db, [ids.muster!])).map(h => h.operationId)).not.toContain(op)
    expect((await pendingFeedback(db, ids.muster!)).find(x => x.operationId === op)).toMatchObject({ hours: 0, required: false, until: null })
    const before = (await accountsOf(db, [ids.muster!])).accounts.get(ids.muster!)!
    expect(before.get(ids.areaMed!)).toMatchObject({ operation: 4, held: 0 })
    // FPS und Atmosphäre gehören zum Missionsblock; ohne Zusatzblock keine Story-Fragen (AAR Schritt 3)
    const formKeys = async (k: 'muster' | 'zeus') => {
      const f = (await eventView(db, op, viewer(k)))!.feedback
      return 'form' in f ? f.form.map(q => q.key) : []
    }
    expect(await formKeys('muster')).toEqual(expect.arrayContaining(['mission', 'zeus', 'fps', 'atmosphere']))
    expect((await formKeys('muster')).includes('story')).toBe(false)
    await db.update(s.aar).set({ extraFeedback: true }).where(eq(s.aar.operationId, op))
    expect(await formKeys('muster')).toEqual(expect.arrayContaining(['story', 'background', 'objectives', 'zeus_improve']))
    // Zeus bewertet seine eigene Story nicht
    expect((await formKeys('zeus')).includes('story')).toBe(false)
    await db.update(s.aar).set({ extraFeedback: false }).where(eq(s.aar.operationId, op))
    await expectError(submitFeedback(db, viewer('muster'), op, fb({ mission: 4, team: 4, lead: 4 })), 400, 'Zeus')
    await expectError(submitFeedback(db, viewer('muster'), op, fb({ mission: 9, zeus: 4, team: 4, lead: 4 })), 400, 'Ungültig')
    await expectError(submitFeedback(db, viewer('muster'), op, fb({ mission: 4, zeus: 4, team: 4, lead: 4, best: ids.gast! })), 400, 'Bester Spieler')
    await expectError(submitFeedback(db, viewer('gast'), op, fb({ mission: 4, zeus: 4, team: 4, lead: 4 })), 403)
    await submitFeedback(db, viewer('muster'), op, fb({ mission: 5, zeus: 4, team: 4, lead: 3, best: ids.probe!, bestWhy: 'Ruhig', worst: ids.neu!, worstWhy: 'Zu laut', good: 'Briefing' }))
    const after = (await accountsOf(db, [ids.muster!])).accounts.get(ids.muster!)!
    // Medizin 4 h, weitergegeben an Infanterie ×1 (ZR-04)
    expect(after.get(ids.areaMed!)).toMatchObject({ operation: 4, held: 0 })
    expect(after.get(ids.areaInf!)!.operation).toBe(4)
    // Zeus bewertet sich nicht selbst: die Frage je Zeus entfällt, eine Zeus-Note wird verworfen
    const zeusView = (await eventView(db, op, viewer('zeus')))!
    expect(zeusView.feedback.required && 'form' in zeusView.feedback && zeusView.feedback.form.some(q => q.key === 'zeus')).toBe(false)
    await submitFeedback(db, viewer('zeus'), op, fb({ mission: 4, zeus: 5, team: 4, lead: 4, worst: ids.neu!, worstWhy: 'Hinweis' }))
    const zeusAnswers = await db.select().from(s.aarAnswer).innerJoin(s.missionFeedback, eq(s.missionFeedback.id, s.aarAnswer.feedbackId)).where(eq(s.missionFeedback.memberId, ids.zeus!))
    expect(zeusAnswers.some(a => a.aar_answer.questionId === qid.zeus)).toBe(false)
    // Bearbeiten ersetzt die Antworten
    await submitFeedback(db, viewer('muster'), op, fb({ mission: 4, zeus: 4, team: 4, lead: 3, best: ids.probe!, bestWhy: 'Ruhig', worst: ids.neu!, worstWhy: 'Zu laut', good: 'Briefing' }))
    const mine = (await eventView(db, op, viewer('muster')))!.feedback
    expect(mine.required && 'submitted' in mine && mine.submitted!.answers.find(a => a.questionId === qid.mission)?.value).toBe(4)
    // Bearbeiten nach Ablauf der Frist
    await expectError(submitFeedback(db, viewer('muster'), op, fb({ mission: 1, zeus: 1, team: 1, lead: 1 }), new Date(Date.now() + 10 * 864e5)), 409, 'Frist')
  })

  it('Auswertung anonym; mit Namen und „schlechtester Spieler“ nur mit Recht (FB-06, FB-07, FB-08, AA-30)', async () => {
    const op = ids.op1!
    const plain = (await eventView(db, op, viewer('probe')))!
    const res = (v: typeof plain, key: string) => v.feedback.results!.questions.find(q => q.key === key)
    expect(plain.feedback.results).toMatchObject({ count: 2, withNames: false, seeWorst: false, outstanding: [] })
    expect(plain.feedback.results!.missionAvg).toBe(4)
    expect(res(plain, 'zeus')!.byTarget).toEqual([{ name: `${tag}-zeus`, avg: 4, count: 1 }])
    expect(res(plain, 'best')!.votes).toEqual([{ name: `${tag}-probe`, n: 1 }])
    expect(res(plain, 'best')!.texts).toEqual([])
    expect(res(plain, 'worst')).toBeUndefined()
    expect(res(plain, 'good')!.texts).toEqual([{ who: 'Anonym', about: '', text: 'Briefing' }])
    expect(plain.feedback.results!.outstandingCount).toBe(2)
    const full = (await eventView(db, op, viewer('chef', ['feedback.view', 'feedback.worst'])))!
    expect(res(full, 'worst')!.votes).toEqual([{ name: `${tag}-neu`, n: 2 }])
    expect(res(full, 'best')!.texts).toEqual([{ who: `${tag}-muster`, about: `${tag}-probe`, text: 'Ruhig' }])
    expect(full.feedback.results!.outstanding.sort()).toEqual([`${tag}-neu`, `${tag}-probe`])
    // WUN-74: Kommentare ohne Recht erst ab der eingestellten Zahl an Abgaben (Standard 2 = hier erreicht)
    expect(plain.feedback.results!.commentsHidden).toBeNull()
    await db.insert(s.setting).values({ key: AAR_ANONYMITY_SETTING, value: { minCount: 3 } }).onDuplicateKeyUpdate({ set: { value: { minCount: 3 } } })
    try {
      const hidden = (await eventView(db, op, viewer('probe')))!
      expect(hidden.feedback.results!.commentsHidden).toEqual({ minCount: 3, missing: 1 })
      expect(res(hidden, 'good')!.texts).toEqual([])
      expect(res(hidden, 'mission')!.avg).toBe(4)
      const lead = (await eventView(db, op, viewer('chef', ['feedback.view'])))!
      expect(lead.feedback.results!.commentsHidden).toBeNull()
      expect(res(lead, 'good')!.texts).toEqual([{ who: `${tag}-muster`, about: '', text: 'Briefing' }])
    }
    finally {
      await db.delete(s.setting).where(eq(s.setting.key, AAR_ANONYMITY_SETTING))
    }
    expect(plain.result).toBe('Auftrag erfüllt')
    expect(plain.timeline).toEqual([{ time: '19:30', text: 'Phase 1' }])
    // Besetzung: in der Testphase hält niemand Stunden zurück
    const tiles = plain.groups.flatMap(g => g.slots as { name: string, held: boolean, absent: boolean, tag: string }[])
    expect(tiles.find(t => t.name === `${tag}-probe`)!.held).toBe(false)
    expect(tiles.find(t => t.name === `${tag}-muster`)!.held).toBe(false)
    expect(tiles.find(t => t.name === `${tag}-vorl`)!.absent).toBe(true)
    expect(tiles.find(t => t.name === `${tag}-neu`)!.tag).toBe('NEUER SLOT')
  })

  it('Feedback an Personen sehen nur die Person und „Feedback mit Namen einsehen“ (FB-09, FB-10)', async () => {
    await expectError(givePersonFeedback(db, viewer('muster'), ids.muster!, { kind: 'praise', text: 'Ich', operationId: null }), 400)
    await givePersonFeedback(db, viewer('muster'), ids.probe!, { kind: 'praise', text: 'Saubere Funkdisziplin', operationId: ids.op1! })
    expect((await personFeedbackOf(db, viewer('probe'), ids.probe!))!.map(f => [f.text, f.from, f.operationId])).toEqual([['Saubere Funkdisziplin', `${tag}-muster`, ids.op1]])
    expect(await personFeedbackOf(db, viewer('neu'), ids.probe!)).toBeNull()
    expect(await personFeedbackOf(db, viewer('chef', ['feedback.view']), ids.probe!)).toHaveLength(1)
  })

  it('Anonymes Feedback: die Person sieht den Absender nie, „Feedback mit Namen einsehen“ schon (WUN-39)', async () => {
    await givePersonFeedback(db, viewer('muster'), ids.zeus!, { kind: 'criticism', text: 'Funk zu leise', operationId: ids.op1!, anonymous: true })
    const own = (await personFeedbackOf(db, viewer('zeus', ['feedback.view']), ids.zeus!))!.find(f => f.text === 'Funk zu leise')!
    expect([own.anonymous, own.fromId, own.from]).toEqual([true, null, null])
    const unread = (await unreadFeedback(db, ids.zeus!)).find(f => f.text === 'Funk zu leise')!
    expect([unread.fromId, unread.from]).toEqual([null, 'Anonym'])
    const mod = (await personFeedbackOf(db, viewer('chef', ['feedback.view']), ids.zeus!))!.find(f => f.text === 'Funk zu leise')!
    expect([mod.anonymous, mod.fromId, mod.from]).toEqual([true, ids.muster, `${tag}-muster`])
  })

  it('Fehlen umstellen, nachtragen (auch für Geslottete), löschen, „doch teilgenommen“ (AA-19, AA-28, AA-25)', async () => {
    const op = ids.op1!
    await expectError(setAbsence(db, viewer('muster'), op, { memberId: ids.vorl!, status: 'excused', reason: '' }), 403)
    await setAbsence(db, viewer('zeus'), op, { memberId: ids.vorl!, status: 'excused', reason: 'Krank gemeldet' })
    // Geslottet, aber nicht erschienen: Teilnahme wird ausgetragen, Slot als Fehlen markiert; „doch teilgenommen“ macht es rückgängig
    await setAbsence(db, viewer('zeus'), op, { memberId: ids.neu!, status: 'unexcused', reason: 'Nicht erschienen' })
    expect(await db.select().from(s.participation).where(and(eq(s.participation.operationId, op), eq(s.participation.memberId, ids.neu!)))).toHaveLength(0)
    const [neuAbs] = (await eventView(db, op, viewer('zeus')))!.absences.filter(a => a.memberId === ids.neu)
    expect(neuAbs).toMatchObject({ status: 'unexcused' })
    const neuRec = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.neu!))
    expect(neuRec.some(r => r.text.includes('nicht erschienen'))).toBe(true)
    await attendAbsence(db, viewer('zeus'), op, ids.neu!)
    await setAbsence(db, viewer('zeus'), op, { memberId: ids.gast!, status: 'unexcused', reason: '' })
    await deleteAbsence(db, viewer('zeus'), op, ids.gast!)
    await attendAbsence(db, viewer('zeus'), op, ids.vorl!)
    const parts = await db.select().from(s.participation).where(and(eq(s.participation.operationId, op), eq(s.participation.memberId, ids.vorl!)))
    expect(parts).toHaveLength(1)
    const v = (await eventView(db, op, viewer('zeus')))!
    expect(v.absences).toHaveLength(0)
    expect(v.edits.map(e => e.text).join(' | ')).toMatch(/Entschuldigt.*doch teilgenommen|doch teilgenommen/)
    expect(v.edits).toHaveLength(6)
  })

  it('Nachbearbeitung: Missionszeit, Faktor, Teilnehmer; protokolliert und in der Akte (AA-24, AA-25, AA-15)', async () => {
    const op = ids.op1!
    const v = (await eventView(db, op, viewer('chef', ['event.edit'])))!
    const rows = v.editData!.rows.filter(r => r.memberId !== ids.neu).map(r => ({ memberId: r.memberId, roleId: r.roleId, role: r.role, areaId: r.areaId, from: r.from, to: r.to }))
    await expectError(editEvent(db, viewer('chef'), op, { start: '19:00', end: '00:00', factor: '2', offDutyCounted: false, extraTraining: [], notes: '', rows }), 403)
    await editEvent(db, viewer('chef', ['event.edit']), op, { start: '19:00', end: '00:00', factor: '2', offDutyCounted: false, extraTraining: [], notes: 'Faktor 2 als Belohnung', rows })
    const [o] = await db.select().from(s.operation).where(eq(s.operation.id, op))
    // 19:00–00:00 = 5 h × 2 (AA-10: Ende nach Mitternacht am nächsten Tag)
    expect(o!.creditHours).toBe(10)
    const parts = await db.select().from(s.participation).where(eq(s.participation.operationId, op))
    expect(parts.some(p => p.memberId === ids.neu)).toBe(false)
    expect(parts.find(p => p.memberId === ids.probe)!.creditHours).toBe(8)
    const rec = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.neu!))
    expect(rec.some(r => r.text.includes('ausgetragen'))).toBe(true)
    const after = (await eventView(db, op, viewer('chef', ['event.edit'])))!
    expect(after.edits[0]!.text).toContain('Missionszeit 19:00–23:00 → 19:00–00:00')
    expect(after.notes).toEqual(['Faktor 2 als Belohnung'])
  })

  it('Nachbearbeitung: nachgeslotteter Zeus erscheint im Feedbackbogen, ausgetragener verschwindet', async () => {
    const op = ids.op1!
    const chef = viewer('chef', ['event.edit'])
    const v = (await eventView(db, op, chef))!
    const all = v.editData!.rows.map(r => ({ memberId: r.memberId, roleId: r.roleId, role: r.role, areaId: r.areaId, from: r.from, to: r.to }))
    const extra = ['gast', 'ausb', 'anw'].map(k => ids[k]!).find(id => !all.some(r => r.memberId === id))!
    const base = { start: v.editData!.start, end: v.editData!.end, factor: v.editData!.factor, offDutyCounted: false, extraTraining: v.editData!.extraTraining, notes: v.editData!.notes }
    const zeusTargets = async () => {
      const view = (await eventView(db, op, viewer('probe')))!
      const fbv = view.feedback as { form?: { key: string | null, targets: { id: number | null }[] }[] }
      return (fbv.form ?? []).find(q => q.key === 'zeus')?.targets.map(t => t.id) ?? []
    }
    await editEvent(db, chef, op, { ...base, rows: [...all, { memberId: extra, roleId: ids.hz!, role: '', areaId: ids.areaLead!, from: '', to: '' }] })
    expect((await db.select().from(s.operationZeus).where(eq(s.operationZeus.operationId, op))).map(z => z.memberId)).toContain(extra)
    expect(await zeusTargets()).toContain(extra)
    expect((await eventView(db, op, chef))!.edits[0]!.text).toContain('als Zeus eingetragen')
    await editEvent(db, chef, op, { ...base, rows: all })
    expect((await db.select().from(s.operationZeus).where(eq(s.operationZeus.operationId, op))).map(z => z.memberId)).not.toContain(extra)
    expect(await zeusTargets()).not.toContain(extra)
  })

  it('Nachbearbeitung: geslottete Person nachträglich als fehlend austragen', async () => {
    const op = ids.op1!
    const chef = viewer('chef', ['event.edit'])
    const v = (await eventView(db, op, chef))!
    expect(v.editData!.rows.some(r => r.memberId === ids.vorl)).toBe(true)
    const all = v.editData!.rows.map(r => ({ memberId: r.memberId, roleId: r.roleId, role: r.role, areaId: r.areaId, from: r.from, to: r.to }))
    const base = { start: v.editData!.start, end: v.editData!.end, factor: v.editData!.factor, offDutyCounted: false, extraTraining: v.editData!.extraTraining, notes: v.editData!.notes }
    // Nur ausgetragene Teilnehmer können als fehlend markiert werden
    await expectError(editEvent(db, chef, op, { ...base, rows: all, absences: [{ memberId: ids.vorl!, status: 'unexcused', reason: '' }] }), 400)
    await editEvent(db, chef, op, { ...base, rows: all.filter(r => r.memberId !== ids.vorl), absences: [{ memberId: ids.vorl!, status: 'unexcused', reason: 'Nicht erschienen' }] })
    const parts = await db.select().from(s.participation).where(and(eq(s.participation.operationId, op), eq(s.participation.memberId, ids.vorl!)))
    expect(parts).toHaveLength(0)
    const after = (await eventView(db, op, viewer('zeus')))!
    expect(after.absences.find(a => a.memberId === ids.vorl)).toMatchObject({ status: 'unexcused', reason: 'Nicht erschienen' })
    expect(after.edits[0]!.text).toContain('(fehlte: Unentschuldigt, „Nicht erschienen“)')
    const rec = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.vorl!))
    expect(rec.some(r => r.text.includes('nicht erschienen (Unentschuldigt'))).toBe(true)
  })

  it('Nachbearbeitung: Nachslotten in einen Slot der Besetzung, neuer Slot in einer Gruppe, ohne Slot', async () => {
    const op = ids.op1!
    const chef = viewer('chef', ['event.edit'])
    const v = (await eventView(db, op, chef))!
    const slots = v.editData!.slots
    const all = v.editData!.rows.map(r => ({ memberId: r.memberId, roleId: r.roleId, role: r.role, areaId: r.areaId, from: r.from, to: r.to }))
    const base = { start: v.editData!.start, end: v.editData!.end, factor: v.editData!.factor, offDutyCounted: false, extraTraining: v.editData!.extraTraining, notes: v.editData!.notes }
    const [a, b] = ['gast', 'ausb', 'anw'].map(k => ids[k]!).filter(id => !all.some(r => r.memberId === id))
    // Slot von „vorl“ (nicht erschienen, vorheriger Test); Rolle kommt aus dem Slot
    const empty = slots.find(x => x.noShowName === `${tag}-vorl`)!
    const taken = slots.find(x => x.memberId && x.memberId !== ids.zeus && all.some(r => r.memberId === x.memberId))!
    const alpha = slots.find(x => x.groupName === 'Alpha')!.group
    const row = (memberId: number, slot: { id: number } | { group: number } | null) => ({ memberId, roleId: ids.rifle!, role: '', areaId: ids.areaInf!, from: '', to: '', slot })
    await expectError(editEvent(db, chef, op, { ...base, rows: [...all, row(a!, { id: taken.id })] }), 400, 'schon besetzt')
    await editEvent(db, chef, op, { ...base, rows: [...all, row(a!, { id: empty.id }), row(b!, { group: alpha })] })
    const tiles = async () => (await db.select().from(s.aarSlot).innerJoin(s.aar, eq(s.aar.id, s.aarSlot.aarId)).where(eq(s.aar.operationId, op))).map(x => x.aar_slot)
    expect((await tiles()).find(x => x.id === empty.id)).toMatchObject({ memberId: a, noShow: false, change: 'after', fromDisplayName: `${tag}-vorl` })
    expect((await tiles()).find(x => x.memberId === b)).toMatchObject({ groupName: 'Alpha', change: 'new', roleId: ids.rifle })
    const [pa] = await db.select().from(s.participation).where(and(eq(s.participation.operationId, op), eq(s.participation.memberId, a!)))
    expect(pa!.roleName).toBe(empty.role)
    expect((await eventView(db, op, chef))!.edits[0]!.text).toContain(`${tag}-gast → Alpha – ${empty.role} (statt ${tag}-vorl)`.replace(`${tag}-gast`, nameOfKey(a!)))
    // Ohne Slot: der neue Slot fällt weg, die Teilnahme bleibt
    await editEvent(db, chef, op, { ...base, rows: [...all, row(a!, { id: empty.id }), row(b!, null)] })
    expect((await tiles()).some(x => x.memberId === b)).toBe(false)
    expect((await db.select().from(s.participation).where(and(eq(s.participation.operationId, op), eq(s.participation.memberId, b!))))).toHaveLength(1)
    // Austragen gibt den Slot frei
    await editEvent(db, chef, op, { ...base, rows: all })
    expect((await tiles()).find(x => x.id === empty.id)!.memberId).toBeNull()
  })

  it('Offduty: keine Zeit; werten nur mit „Offduty-Zeiten werten“ (AA-14, AA-15, RE-06)', async () => {
    const r = await createMission(db, viewer('chef', ALL), input({ type: 'off_duty', title: `${tag} Offduty`, zeusIds: [ids.chef!] }))
    const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
    await moveToPast(r.id, new Date(`${day}T18:00:00Z`), new Date(`${day}T20:00:00Z`))
    const res = await publishAar(db, viewer('chef', ALL), r.id, aar({ start: '19:00', end: '21:00', seats: [{ memberId: ids.chef!, slotId: await slotId(r.id, 'zeus:0'), newSlot: null, areaId: null, from: '', to: '' }] }))
    const op = res.operationId
    const credit = async () => (await db.select().from(s.operation).where(eq(s.operation.id, op)))[0]!.creditHours
    expect(await credit()).toBe(0)
    const v = (await eventView(db, op, viewer('chef', ['event.edit'])))!
    const rows = v.editData!.rows.map(x => ({ memberId: x.memberId, roleId: x.roleId, role: x.role, areaId: x.areaId, from: x.from, to: x.to }))
    const edit = { start: '19:00', end: '21:00', factor: '1', offDutyCounted: true, extraTraining: [], notes: '', rows }
    await editEvent(db, viewer('chef', ['event.edit']), op, edit)
    expect(await credit()).toBe(0)
    await editEvent(db, viewer('chef', ['event.edit', 'event.offduty']), op, edit)
    expect(await credit()).toBe(2)
  })

  it('Ausbildung: Ausbildungszeit für Teilnehmer, Ausbilder nur Faktor-Anteil, keine Einsatzzeit (AA-14, AD-26, ZR-02)', async () => {
    const r = await createMission(db, viewer('ausb', ALL), input({ type: 'training', title: `${tag} Sanitätslehrgang`, zeusIds: [ids.ausb!], training: { areaId: ids.areaMed!, trainerId: ids.ausb!, contents: ['Tourniquet'] } }))
    const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
    await moveToPast(r.id, new Date(`${day}T18:00:00Z`), new Date(`${day}T20:00:00Z`))
    const tf = await trainerFactor(db)
    const res = await publishAar(db, viewer('ausb', ALL), r.id, aar({
      start: '19:00', end: '21:00',
      seats: [
        { memberId: ids.ausb!, slotId: await slotId(r.id, 'zeus:0'), newSlot: null, areaId: null, from: '', to: '' },
        { memberId: ids.gast!, slotId: await slotId(r.id, 'alpha:0'), newSlot: null, areaId: null, from: '', to: '' },
      ],
      extraTraining: [{ areaId: ids.areaInf!, hours: 0.5 }],
    }))
    const [op] = await db.select().from(s.operation).where(eq(s.operation.id, res.operationId))
    expect(op!.creditHours).toBe(0)
    const h = await memberHours(db, ids.gast!)
    expect(h.areas.find(a => a.id === ids.areaMed)!.training).toBe(2)
    expect(h.areas.find(a => a.id === ids.areaInf)!.training).toBe(0.5)
    expect(h.totals.operation).toBe(0)
    const t = await memberHours(db, ids.ausb!)
    expect(t.areas.find(a => a.id === ids.areaMed)!.training).toBe(Math.round(2 * tf * 100) / 100)
    // Bogen bei Ausbildungen: Ausbildungsfragen statt Missionsblock, Ausbilder je Zeus (AAR Schritt 3)
    const keys = (fb: Awaited<ReturnType<typeof eventView>>) => (fb && 'form' in fb.feedback ? fb.feedback.form.map(q => q.key) : [])
    const gastKeys = keys(await eventView(db, res.operationId, viewer('gast')))
    expect(gastKeys).toEqual(expect.arrayContaining(['training', 'instructor', 'content']))
    expect(gastKeys).not.toEqual(expect.arrayContaining(['mission']))
    expect(gastKeys.some(k => k === 'mission' || k === 'zeus' || k === 'fps' || k === 'story')).toBe(false)
    // Der Ausbilder bewertet weder sich selbst noch die Ausbildung als Teilnehmer
    expect(keys(await eventView(db, res.operationId, viewer('ausb'))).some(k => k === 'training' || k === 'instructor' || k === 'content')).toBe(false)
  })

  it('Manöver: Pflicht für alle außer Anwärtern; Abmeldung offen bleibt offen (AA-17, AA-18)', async () => {
    const r = await createMission(db, viewer('chef', ALL), input({ type: 'drill', title: `${tag} Manöver`, zeusIds: [ids.chef!] }))
    const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
    await moveToPast(r.id, new Date(`${day}T18:00:00Z`), new Date(`${day}T20:00:00Z`))
    const res = await publishAar(db, viewer('chef', ALL), r.id, aar({ start: '19:00', end: '21:00', seats: [{ memberId: ids.chef!, slotId: await slotId(r.id, 'zeus:0'), newSlot: null, areaId: null, from: '', to: '' }] }))
    const [a] = await db.select().from(s.aar).where(eq(s.aar.operationId, res.operationId))
    const abs = await db.select().from(s.absence).where(eq(s.absence.aarId, a!.id))
    const mine = abs.filter(x => PEOPLE.some(k => ids[k] === x.memberId))
    expect(mine.some(x => x.memberId === ids.anw)).toBe(false)
    expect(mine.find(x => x.memberId === ids.muster)).toMatchObject({ status: 'unexcused', kind: 'drill' })
  })

  it('Stundennachweis, besondere Zeiten und Stichtag nur mit Recht (DO-08, DO-18, ZR-03, ZR-12)', async () => {
    await addSpecialTime(db, viewer('chef'), ids.muster!, { kind: 'operation', areaId: ids.areaLead!, hours: 2, reason: 'Zeus-Unterstützung' })
    await expectError(addSpecialTime(db, viewer('chef'), ids.muster!, { kind: 'operation', areaId: ids.areaLead!, hours: 2, reason: '' }), 400)
    const h = await memberHours(db, ids.muster!)
    expect(h.areas.find(a => a.id === ids.areaLead)!.operation).toBe(2)
    // Führung gibt an Infanterie weiter: 10 h (Medizin, nachbearbeitet) + 2 h (Führung)
    expect(h.areas.find(a => a.id === ids.areaInf)!.operation).toBe(12)
    // Phase 7: Fehlen im Manöver kann automatisch Einsatzzeit abziehen (SA-10, je nach Matrix der Datenbank)
    const penalty = (await db.select({ h: s.specialTime.hours }).from(s.specialTime)
      .where(and(eq(s.specialTime.memberId, ids.muster!), eq(s.specialTime.kind, 'operation'), isNotNull(s.specialTime.offenseRecordId)))).reduce((a, x) => a + Number(x.h), 0)
    expect(h.totals.operation).toBe(12 + penalty)
    const med = h.areas.find(a => a.id === ids.areaMed)!
    expect(med.roles[0]).toMatchObject({ role: `${tag} Sanitäter`, count: 1, hours: 10 })
    await setPromotionDate(db, viewer('chef'), ids.muster!, '2026-01-15')
    const [m] = await db.select({ d: s.member.lastPromotionOn }).from(s.member).where(eq(s.member.id, ids.muster!))
    expect(m!.d).toBe('2026-01-15')
  })

  it('06.2 Bereiche: Bereich in Benutzung ist nicht löschbar; nicht genannte Bereiche bleiben (AD-25)', async () => {
    const cur = await areasAdmin(db)
    const mine = cur.areas.filter(a => a.id === ids.areaInf)
    await expectError(saveAreas(db, viewer('chef'), { trainerFactor: cur.trainerFactor, areas: mine.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers })), removed: [ids.areaMed!] }), 409, 'in Benutzung')
    expect((await areasAdmin(db)).areas.some(a => a.id === ids.areaMed)).toBe(true)
    // Nur Infanterie genannt, umbenannt: Medizin und Führung bleiben samt ihren Weitergaben
    await saveAreas(db, viewer('chef'), { trainerFactor: cur.trainerFactor, areas: mine.map(a => ({ id: a.id, code: a.code, name: `${a.name} neu`, color: a.color, transfers: [] })) })
    const after = await areasAdmin(db)
    expect(after.areas.find(a => a.id === ids.areaInf)!.name).toBe(`${tag} I neu`)
    expect(after.areas.find(a => a.id === ids.areaLead)!.transfers).toEqual([{ toAreaId: ids.areaInf, factor: 1 }])
  })
})
