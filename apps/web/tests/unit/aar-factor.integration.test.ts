/**
 * WUN-47: Faktor auf die Missionszeit im AAR. Ohne „Alle Missionen verwalten“ wird ein Faktor ≠ 1 nicht sofort
 * gutgeschrieben, sondern wartet auf Genehmigung (bis dahin Faktor 1); Genehmigen bucht nach, Ablehnen lässt Faktor 1.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen, Rollen und Bereiche mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s, type StoredGroup } from '@eudef/db'
import { factorNeedsApproval } from '@eudef/domain'
import { type AarInput, aarForm, publishAar } from '../../server/lib/aar.ts'
import { decideAarFactor, pendingFactorRequests } from '../../server/lib/aar-factor.ts'
import { dashboardTasks } from '../../server/lib/dashboard.ts'
import { eventView } from '../../server/lib/event.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { takeSlot, type Viewer } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'

const url = process.env.DATABASE_URL

describe('factorNeedsApproval', () => {
  it('nur ohne „Alle Missionen verwalten“ und nur bei gültigem Faktor ≠ 1', () => {
    expect(factorNeedsApproval('main_event', '2', null, false)).toBe(true)
    expect(factorNeedsApproval('main_event', '0,5', null, false)).toBe(true)
    expect(factorNeedsApproval('main_event', '2', null, true)).toBe(false)
    expect(factorNeedsApproval('main_event', '1', null, false)).toBe(false)
    expect(factorNeedsApproval('main_event', '1,0', null, false)).toBe(false)
    // ungültig = 1
    expect(factorNeedsApproval('main_event', '9', null, false)).toBe(false)
    expect(factorNeedsApproval('main_event', 'x', null, false)).toBe(false)
    // schreibt ohnehin nichts gut
    expect(factorNeedsApproval('off_duty', '2', null, false)).toBe(false)
    expect(factorNeedsApproval('main_event', '2', 'none', false)).toBe(false)
    expect(factorNeedsApproval('training', '2', null, false)).toBe(true)
  })
})

describe.skipIf(!url)('Faktor im AAR genehmigen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `f${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['zeus', 'muster', 'probe', 'chef']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const LEAD = ['mission.create']
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
  const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)
  const expectError = async (p: Promise<unknown>, status: number) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
  }
  const slot = (roleId: number, areaId: number): StoredGroup['slots'][number] => ({ roleId, areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
  const input = (title: string): MissionCreateInput => ({
    type: 'main_event', title: `${tag} ${title}`, date: future(10), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
    dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, limitsOverridden: false,
    groups: [
      { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.hz!, ids.area!)] },
      { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.rifle!, ids.area!), slot(ids.rifle!, ids.area!)] },
    ],
  })
  const aar = (extra: Partial<AarInput> = {}): AarInput => ({ result: 'fulfilled', summary: '', timeline: [], start: '19:00', end: '23:00', factor: '1', seats: [], absences: [], extraTraining: [], pronounce: [], ...extra })

  /** Mission anlegen, besetzen, in die Vergangenheit legen; gibt die Sitzplätze für den AAR zurück */
  async function pastMission(title: string, daysAgo: number) {
    const r = await createMission(db, viewer('zeus', LEAD), input(title))
    await takeSlot(db, viewer('muster'), r.id, 'alpha:0')
    await takeSlot(db, viewer('probe'), r.id, 'alpha:1')
    const day = new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10)
    await db.update(s.mission).set({ startsAt: new Date(`${day}T18:00:00Z`), endsAt: new Date(`${day}T22:00:00Z`), closedAt: new Date(`${day}T22:00:00Z`) }).where(eq(s.mission.id, r.id))
    const st = (await loadMissionState(db, r.id))!
    const sid = (key: string) => st.slotIdOf.get(key)!
    return {
      id: r.id,
      seats: [
        { memberId: ids.zeus!, slotId: sid('zeus:0'), newSlot: null, areaId: null, from: '', to: '' },
        { memberId: ids.muster!, slotId: sid('alpha:0'), newSlot: null, areaId: null, from: '', to: '' },
        // anteilig: 21:00 bis Ende = 2 h (× Faktor)
        { memberId: ids.probe!, slotId: sid('alpha:1'), newSlot: null, areaId: null, from: '21:00', to: '' },
      ],
    }
  }
  const credits = async (op: number) => {
    const [o] = await db.select().from(s.operation).where(eq(s.operation.id, op))
    const parts = await db.select().from(s.participation).where(eq(s.participation.operationId, op))
    return { op: o!.creditHours, probe: parts.find(p => p.memberId === ids.probe)!.creditHours }
  }

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `F${tag}`.slice(0, 16), name: `${tag} F`, color: '#888888' }))
    ids.hz = await insertId(db.insert(s.role).values({ name: `${tag} Hauptzeus`, slug: `${tag}-hz`, areaId: ids.area }))
    ids.rifle = await insertId(db.insert(s.role).values({ name: `${tag} Schütze`, slug: `${tag}-rifle`, areaId: ids.area, baseUnlock: true }))
    for (const k of PEOPLE) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, members))
    await db.delete(s.notification).where(like(s.notification.body, `%${tag}%`))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('mit „Alle Missionen verwalten“ gilt der Faktor sofort, ohne Genehmigung', async () => {
    const m = await pastMission('Frei', 3)
    expect((await aarForm(db, m.id, viewer('zeus', ['mission.manage'])))!.factorFree).toBe(true)
    const { operationId } = await publishAar(db, viewer('zeus', ['mission.manage']), m.id, aar({ factor: '2', seats: m.seats }))
    expect(await credits(operationId)).toEqual({ op: 8, probe: 4 })
    const [a] = await db.select().from(s.aar).where(eq(s.aar.operationId, operationId))
    expect(a).toMatchObject({ creditFactor: 2, factorStatus: null, factorRequest: null })
    expect((await eventView(db, operationId, viewer('zeus')))!.factorRequest).toBeNull()
  })

  it('ohne das Recht: AAR wird veröffentlicht, Faktor 1 zählt, Antrag wartet; Genehmigen bucht nach', async () => {
    const m = await pastMission('Antrag', 2)
    expect((await aarForm(db, m.id, viewer('zeus', LEAD)))!.factorFree).toBe(false)
    const { operationId } = await publishAar(db, viewer('zeus', LEAD), m.id, aar({ factor: '2', seats: m.seats }))
    expect(await credits(operationId)).toEqual({ op: 4, probe: 2 })
    const [a] = await db.select().from(s.aar).where(eq(s.aar.operationId, operationId))
    expect(a).toMatchObject({ creditFactor: 1, factorStatus: 'pending', factorRequest: 2 })
    expect(a!.notes!.some(n => n.startsWith('Faktor 2 beantragt'))).toBe(true)

    // Sichtbar auf der Einsatzseite und im Dashboard, entscheiden nur mit „Alle Missionen verwalten“
    expect((await eventView(db, operationId, viewer('muster')))!.factorRequest).toMatchObject({ status: 'pending', factor: 2, canDecide: false, by: `${tag}-zeus` })
    expect((await eventView(db, operationId, viewer('chef', ['mission.manage'])))!.factorRequest!.canDecide).toBe(true)
    expect((await pendingFactorRequests(db)).map(r => r.operationId)).toContain(operationId)
    expect((await dashboardTasks(db, { memberId: ids.chef!, permissions: ['mission.manage'], isSuperuser: false })).factorRequests.map(r => r.operationId)).toContain(operationId)
    expect((await dashboardTasks(db, { memberId: ids.zeus!, permissions: LEAD, isSuperuser: false })).factorRequests).toEqual([])

    await expectError(decideAarFactor(db, viewer('zeus', LEAD), operationId, { approve: true, reason: '' }), 403)
    await decideAarFactor(db, viewer('chef', ['mission.manage']), operationId, { approve: true, reason: '' })
    expect(await credits(operationId)).toEqual({ op: 8, probe: 4 })
    const [b] = await db.select().from(s.aar).where(eq(s.aar.operationId, operationId))
    expect(b).toMatchObject({ creditFactor: 2, factorStatus: 'approved', factorDecidedById: ids.chef })
    expect(b!.notes!.some(n => n.startsWith('Faktor 2 beantragt'))).toBe(false)
    expect(b!.notes).toContain(`Faktor 2 genehmigt von ${tag}-chef`)
    expect((await eventView(db, operationId, viewer('muster')))!.factorRequest).toMatchObject({ status: 'approved', decidedBy: `${tag}-chef` })
    expect((await pendingFactorRequests(db)).map(r => r.operationId)).not.toContain(operationId)
    // Akteneintrag zur Korrektur und Protokoll der Nachbearbeitung
    const rec = await db.select().from(s.recordEntry).where(eq(s.recordEntry.operationId, operationId))
    expect(rec.some(r => r.memberId === ids.muster && r.text.includes('korrigiert'))).toBe(true)
    const edits = await db.select().from(s.eventEdit).where(eq(s.eventEdit.operationId, operationId))
    expect(edits.some(e => e.text.startsWith('Faktor 2 genehmigt'))).toBe(true)
    // zweimal entscheiden geht nicht
    await expectError(decideAarFactor(db, viewer('chef', ['mission.manage']), operationId, { approve: false, reason: 'doch nicht' }), 409)
  })

  it('Ablehnen braucht eine Begründung und lässt Faktor 1', async () => {
    const m = await pastMission('Abgelehnt', 1)
    const { operationId } = await publishAar(db, viewer('zeus', LEAD), m.id, aar({ factor: '1,5', seats: m.seats }))
    await expectError(decideAarFactor(db, viewer('chef', ['mission.manage']), operationId, { approve: false, reason: '  ' }), 400)
    await decideAarFactor(db, viewer('chef', ['mission.manage']), operationId, { approve: false, reason: 'Nicht abgesprochen' })
    expect(await credits(operationId)).toEqual({ op: 4, probe: 2 })
    const [a] = await db.select().from(s.aar).where(eq(s.aar.operationId, operationId))
    expect(a).toMatchObject({ creditFactor: 1, factorStatus: 'rejected', factorRequest: 1.5, factorDecisionReason: 'Nicht abgesprochen' })
    expect(a!.notes!.some(n => n.includes('abgelehnt') && n.includes('Nicht abgesprochen'))).toBe(true)
    expect((await eventView(db, operationId, viewer('zeus')))!.factorRequest).toMatchObject({ status: 'rejected', reason: 'Nicht abgesprochen' })
  })
})
