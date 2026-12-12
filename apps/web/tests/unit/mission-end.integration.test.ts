/**
 * Mission vorzeitig beenden und abbrechen gegen eine echte MySQL: Ende auf jetzt, AAR sofort offen,
 * Stundenregeln „Normale Zeit“, „Keine Zeit“, „Anteilig“, „Nur Kern-Infanterie“ beim Veröffentlichen.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen, Rollen und Bereiche mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s, type StoredGroup } from '@eudef/db'
import { aarDuration } from '@eudef/domain'
import { type AarInput, aarForm, pendingAars, publishAar } from '../../server/lib/aar.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { closeMissionsDue, endMission, leaveSlot, previewSlotEdit, saveSlotEdit, takeSlot, type Viewer, zeusAssign, zeusRemove } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMaster, loadMissionState } from '../../server/lib/mission-data.ts'
import { missionPage } from '../../server/lib/mission-view.ts'
import { loadMissionSettings, saveMissionSettings } from '../../server/lib/mission-settings.ts'
import { promotionAreas } from '../../server/lib/promotions.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Mission vorzeitig beenden und abbrechen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `e${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['zeus', 'muster', 'probe', 'gast']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const ALL = ['mission.create', 'mission.manage']
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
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
  const input = (title: string): MissionCreateInput => ({
    type: 'main_event', title: `${tag} ${title}`, date: future(12), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
    dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, limitsOverridden: false,
    groups: [
      { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.hz!, ids.areaLead!)] },
      { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.rifle!, ids.areaInf!), slot(ids.medic!, ids.areaMed!)] },
    ],
  })
  /** Mission läuft: vor 1 h begonnen, geplant bis in 2 h; zwei Personen geslottet */
  async function running(title: string) {
    const r = await createMission(db, viewer('zeus', ALL), input(title))
    await takeSlot(db, viewer('muster'), r.id, 'alpha:1')
    await takeSlot(db, viewer('probe'), r.id, 'alpha:0')
    const now = Date.now()
    await db.update(s.mission).set({ startsAt: new Date(now - 36e5), endsAt: new Date(now + 2 * 36e5) }).where(eq(s.mission.id, r.id))
    return r.id
  }
  async function seats(missionId: number) {
    const st = (await loadMissionState(db, missionId))!
    return [
      { memberId: ids.zeus!, slotId: st.slotIdOf.get('zeus:0')!, newSlot: null, areaId: null, from: '', to: '' },
      { memberId: ids.muster!, slotId: st.slotIdOf.get('alpha:1')!, newSlot: null, areaId: null, from: '', to: '' },
      { memberId: ids.probe!, slotId: st.slotIdOf.get('alpha:0')!, newSlot: null, areaId: null, from: '', to: '' },
    ]
  }
  async function publish(missionId: number, abort: AarInput['abort'], end?: string) {
    const f = (await aarForm(db, missionId, viewer('zeus', ALL)))!
    const e = end ?? f.defaults.end
    const res = await publishAar(db, viewer('zeus', ALL), missionId, {
      result: 'failed', summary: '', timeline: [], start: f.defaults.start, end: e, factor: '1',
      seats: await seats(missionId), absences: [], extraTraining: [], pronounce: [], abort,
    })
    const [op] = await db.select().from(s.operation).where(eq(s.operation.id, res.operationId))
    const parts = await db.select().from(s.participation).where(eq(s.participation.operationId, res.operationId))
    const [a] = await db.select().from(s.aar).where(eq(s.aar.operationId, res.operationId))
    return { f, op: op!, parts, aar: a!, expected: aarDuration(f.defaults.start, e) }
  }

  beforeAll(async () => {
    const area = async (code: string) => insertId(db.insert(s.area).values({ code: `${code}${tag}`.slice(0, 16), name: `${tag} ${code}`, color: '#888888' }))
    ids.areaInf = await area('I')
    ids.areaMed = await area('M')
    ids.areaLead = await area('F')
    const role = async (name: string, areaId: number) => insertId(db.insert(s.role).values({ name: `${tag} ${name}`, slug: `${tag}-${name.toLowerCase()}`, areaId, baseUnlock: true }))
    ids.hz = await role('Hauptzeus', ids.areaLead)
    ids.rifle = await role('Schütze', ids.areaInf)
    ids.medic = await role('Sanitäter', ids.areaMed)
    for (const k of PEOPLE) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    await db.delete(s.operation).where(like(s.operation.title, `${tag}%`))
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.recordEntry).where(inArray(s.recordEntry.memberId, members))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('früher beenden: Ende auf jetzt, geplantes Ende bleibt, AAR sofort offen; nur Leitung, nur während der Mission', async () => {
    const id = await running('Früh')
    await expectError(endMission(db, viewer('gast'), id, { aborted: false, reason: '', hours: null }), 403)
    const before = (await loadMissionState(db, id))!.m.endsAt
    const now = new Date()
    expect((await missionPage(db, id, { memberId: ids.zeus!, permissions: ALL }, now))!.perms.end).toBe(true)
    await endMission(db, viewer('zeus', ALL), id, { aborted: false, reason: 'ignoriert', hours: 'none' }, now)
    const m = (await loadMissionState(db, id))!.m
    expect(m.plannedEndsAt!.getTime()).toBe(before.getTime())
    expect(m.endsAt.getTime()).toBe(Math.floor(now.getTime() / 60_000) * 60_000)
    expect(m).toMatchObject({ abortedAt: null, abortReason: '', abortHours: null })
    expect((await pendingAars(db, { hauptzeusId: ids.zeus! })).some(x => x.id === id)).toBe(true)
    expect((await aarForm(db, id, viewer('zeus', ALL)))!.open).toBe(true)
    await expectError(endMission(db, viewer('zeus', ALL), id, { aborted: false, reason: '', hours: null }), 409)
    const r = await publish(id, null)
    expect(r.op.title).toBe(`${tag} Früh`)
    expect(Number(r.op.creditHours)).toBe(r.expected)
  })

  it('abbrechen: Grund und Stundenregel Pflicht, Verlauf; „Normale Zeit“ rechnet bis zum geplanten Ende', async () => {
    const id = await running('Normal')
    await expectError(endMission(db, viewer('zeus', ALL), id, { aborted: true, reason: 'Server', hours: null }), 400, 'Stunden')
    await endMission(db, viewer('zeus', ALL), id, { aborted: true, reason: 'Serverabsturz', hours: 'normal' })
    const d = (await missionPage(db, id, { memberId: ids.zeus!, permissions: ALL }))!
    expect(d.abort).toMatchObject({ reason: 'Serverabsturz', hours: 'normal', hoursLabel: 'Normale Zeit' })
    expect(d.perms.end).toBe(false)
    const logs = await db.select().from(s.missionLog).where(eq(s.missionLog.missionId, id))
    expect(logs.find(l => l.kind === 'ended')?.text).toContain('abgebrochen: „Serverabsturz“')
    await expectError(publish(id, { hours: null, reason: '' }), 400, 'Stunden')
    const r = await publish(id, { hours: 'normal', reason: 'Serverabsturz' })
    expect(r.f.end).toMatchObject({ early: true, aborted: true, hours: 'normal' })
    // Vorschlag „Ende“ = geplantes Ende → volle 3 h (vor 1 h begonnen, geplant bis in 2 h)
    expect(r.expected).toBe(3)
    expect(r.op.title).toBe(`${tag} Normal (abgebrochen)`)
    expect(Number(r.op.creditHours)).toBe(3)
    expect(r.aar).toMatchObject({ abortHours: 'normal', abortReason: 'Serverabsturz' })
    expect(r.aar.notes).toContain('Mission abgebrochen: Serverabsturz · Stunden: Normale Zeit')
  })

  it('„Keine Zeit“: niemand erhält Stunden, Teilnahme bleibt erfasst', async () => {
    const id = await running('Keine')
    await endMission(db, viewer('zeus', ALL), id, { aborted: true, reason: '', hours: 'none' })
    const r = await publish(id, { hours: 'none', reason: '' })
    expect(Number(r.op.creditHours)).toBe(0)
    expect(r.parts).toHaveLength(3)
    expect(r.parts.every(p => p.creditHours == null)).toBe(true)
    expect(r.aar.creditFactor).toBe(1)
    expect(r.aar.notes).toContain('Keine Einsatzzeit gutgeschrieben (abgebrochen)')
  })

  it('„Anteilig“: gespielte Zeit bis zum Abbruch im Slot-Bereich', async () => {
    const id = await running('Anteil')
    await endMission(db, viewer('zeus', ALL), id, { aborted: true, reason: 'Zu wenige', hours: 'partial' })
    const r = await publish(id, { hours: 'partial', reason: 'Zu wenige' })
    expect(r.expected).toBe(1)
    expect(Number(r.op.creditHours)).toBe(1)
    expect(r.parts.find(p => p.memberId === ids.muster)!.areaId).toBe(ids.areaMed)
  })

  it('„Nur Kern-Infanterie“: alle Teilnehmer im Bereich KI statt im Slot-Bereich; auch ohne „Beenden“ im AAR wählbar', async () => {
    const id = await running('Kern')
    // Mission ist regulär zu Ende gelaufen, der Abbruch wird erst im AAR vermerkt
    const now = Date.now()
    await db.update(s.mission).set({ startsAt: new Date(now - 3 * 36e5), endsAt: new Date(now - 36e5), closedAt: new Date(now - 36e5) }).where(eq(s.mission.id, id))
    const ki = promotionAreas((await loadMaster(db)).areas).ki
    const r = await publish(id, { hours: 'core_inf', reason: 'Mod-Probleme' })
    expect(r.f.end.early).toBe(false)
    expect(Number(r.op.creditHours)).toBe(2)
    expect(new Set(r.parts.map(p => p.areaId))).toEqual(new Set([ki]))
  })

  it('Überziehung: nach dem geplanten Ende läuft die Mission weiter, bis die Leitung beendet; AAR erst danach', async () => {
    const id = await running('Lang')
    const now = Date.now()
    const planned = new Date(now - 23 * 60_000)
    await db.update(s.mission).set({ startsAt: new Date(now - 4 * 36e5), endsAt: planned }).where(eq(s.mission.id, id))
    // Ohne automatischen Abschluss (Standard): läuft, kein AAR, Beenden geht
    expect(await closeMissionsDue(db, new Date(now + 5 * 36e5))).not.toContain(id)
    const page = (await missionPage(db, id, { memberId: ids.zeus!, permissions: ALL }))!
    expect(page).toMatchObject({ running: true, over: false, autoCloseAt: null })
    expect(page.perms.end).toBe(true)
    // Ausfüllen geht schon während der Mission (WUN-46), Veröffentlichen erst nach dem Beenden
    expect(await aarForm(db, id, viewer('zeus', ALL))).toMatchObject({ open: true, running: true, canPublish: false })
    expect((await pendingAars(db, { hauptzeusId: ids.zeus! })).some(x => x.id === id)).toBe(false)
    await endMission(db, viewer('zeus', ALL), id, { aborted: false, reason: '', hours: null })
    const m = (await loadMissionState(db, id))!.m
    expect(m.plannedEndsAt!.getTime()).toBe(planned.getTime())
    expect(m.closedAt!.getTime()).toBe(m.endsAt.getTime())
    expect(m.endsAt.getTime()).toBeGreaterThan(planned.getTime())
    const logs = await db.select().from(s.missionLog).where(eq(s.missionLog.missionId, id))
    expect(logs.find(l => l.kind === 'ended')?.text).toContain('überzogen')
    const f = (await aarForm(db, id, viewer('zeus', ALL)))!
    expect(f).toMatchObject({ open: true, running: false, canPublish: true })
    expect(f.end).toMatchObject({ early: false, overtime: true })
    await db.delete(s.mission).where(eq(s.mission.id, id))
  })

  it('automatisch abschließen: X Minuten nach dem geplanten Ende, wenn eingestellt', async () => {
    const id = await running('Auto')
    const now = Date.now()
    await db.update(s.mission).set({ startsAt: new Date(now - 4 * 36e5), endsAt: new Date(now - 40 * 60_000) }).where(eq(s.mission.id, id))
    const before = await loadMissionSettings(db)
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    try {
      await saveMissionSettings(db, actor, { ...before, autoClose: true, autoCloseAfter: 60 })
      expect(await closeMissionsDue(db, new Date(now))).not.toContain(id)
      const page = (await missionPage(db, id, { memberId: ids.zeus!, permissions: ALL }, new Date(now)))!
      expect(page.running).toBe(true)
      expect(page.autoCloseAt!.getTime()).toBe(page.endsAt.getTime() + 60 * 60_000)
      expect(await closeMissionsDue(db, new Date(now + 21 * 60_000))).toContain(id)
      const m = (await loadMissionState(db, id))!.m
      expect(m.closedAt!.getTime()).toBe(m.endsAt.getTime() + 60 * 60_000)
      expect(m.plannedEndsAt).toBeNull()
      expect((await aarForm(db, id, viewer('zeus', ALL), new Date(now + 21 * 60_000)))!.open).toBe(true)
    }
    finally {
      await saveMissionSettings(db, actor, before)
      await db.delete(s.mission).where(eq(s.mission.id, id))
    }
  })

  // Vor „vergangene Mission“: danach blockiert der offene AAR neue Missionen des Zeus
  it('Zeus-Modus: „Einteilen“ mit „Fester Slot“ setzt den festen Inhaber sofort; geht er runter, ist der Slot wieder normal', async () => {
    const id = await running('Einteilen')
    const zeus = viewer('zeus', ALL)
    const fixedOf = async (key: string) => {
      const st = (await loadMissionState(db, id))!
      return st.groups.flatMap(g => g.slots).find(x => x.id === st.slotIdOf.get(key))!.fixedMemberId
    }
    // muster sitzt auf alpha:1 → gast fest einteilen verdrängt muster, gast ist fester Inhaber
    await zeusAssign(db, zeus, id, 'alpha:1', ids.gast!, { fixed: true })
    let st = (await loadMissionState(db, id))!
    expect(st.assignment['alpha:1']).toBe(ids.gast)
    expect(Object.values(st.assignment)).not.toContain(ids.muster)
    expect(await fixedOf('alpha:1')).toBe(ids.gast)
    // Fest auf einen anderen Slot: alter Slot ist wieder normal
    await zeusAssign(db, zeus, id, 'alpha:0', ids.gast!, { fixed: true })
    expect(await fixedOf('alpha:0')).toBe(ids.gast)
    expect(await fixedOf('alpha:1')).toBeNull()
    // Anderer Spieler ohne Haken: kein fester Inhaber mehr, Spieler sitzt
    await zeusAssign(db, zeus, id, 'alpha:0', ids.muster!, { fixed: false })
    st = (await loadMissionState(db, id))!
    expect(st.assignment['alpha:0']).toBe(ids.muster)
    expect(await fixedOf('alpha:0')).toBeNull()
    // Fester Inhaber wird verdrängt (Einteilen ohne Angabe): Slot ist wieder normal
    await zeusAssign(db, zeus, id, 'alpha:1', ids.gast!, { fixed: true })
    await zeusAssign(db, zeus, id, 'alpha:1', ids.probe!)
    expect(await fixedOf('alpha:1')).toBeNull()
    // Fester Inhaber geht selbst runter: Slot ist wieder normal, andere können ihn nehmen
    await zeusAssign(db, zeus, id, 'alpha:1', ids.gast!, { fixed: true })
    // (vor Beginn: ab Beginn sind Slotten und Austragen gesperrt)
    const [{ startsAt }] = await db.select({ startsAt: s.mission.startsAt }).from(s.mission).where(eq(s.mission.id, id)) as [{ startsAt: Date }]
    const beforeStart = new Date(startsAt.getTime() - 60_000)
    await leaveSlot(db, viewer('gast'), id, beforeStart)
    expect(await fixedOf('alpha:1')).toBeNull()
    await takeSlot(db, viewer('probe'), id, 'alpha:1', {}, beforeStart)
    expect((await loadMissionState(db, id))!.assignment['alpha:1']).toBe(ids.probe)
    // Entfernen des festen Inhabers: Slot ist wieder normal
    await zeusAssign(db, zeus, id, 'alpha:1', ids.gast!, { fixed: true })
    await zeusRemove(db, zeus, id, 'alpha:1')
    expect(await fixedOf('alpha:1')).toBeNull()
    await expectError(zeusRemove(db, zeus, id, 'alpha:1'), 409, 'frei')
  })

  it('vergangene Mission: neuer „Fester Inhaber“ sitzt nach dem Speichern im Slot, Vorbesitzer wird verdrängt', async () => {
    const id = await running('Fest')
    const now = Date.now()
    await db.update(s.mission).set({ startsAt: new Date(now - 30 * 36e5), endsAt: new Date(now - 26 * 36e5), closedAt: new Date(now - 26 * 36e5) }).where(eq(s.mission.id, id))
    const st = (await loadMissionState(db, id))!
    const groups = structuredClone(st.groups) as StoredGroup[]
    groups.find(g => g.key === 'alpha')!.slots[1]!.fixedMemberId = ids.gast!
    const pv = await previewSlotEdit(db, viewer('zeus', ALL), id, { groups, limitsOverridden: false, announce: false })
    expect(pv.fixedMoves).toEqual([`${tag}-gast wird fest auf Alpha – ${tag} Sanitäter eingeteilt (statt ${tag}-muster).`])
    await saveSlotEdit(db, viewer('zeus', ALL), id, { groups, limitsOverridden: false, announce: false })
    const after = (await loadMissionState(db, id))!
    expect(after.assignment['alpha:1']).toBe(ids.gast)
    expect(Object.values(after.assignment)).not.toContain(ids.muster)
    expect(after.assignments.find(a => a.key === 'alpha:1')?.zeusConfirmed).toBe(true)
    // Erneut speichern ohne Änderung am festen Inhaber: Zeus-Einteilung bleibt unangetastet
    await saveSlotEdit(db, viewer('zeus', ALL), id, { groups: structuredClone(after.groups) as StoredGroup[], limitsOverridden: false, announce: false })
    expect((await loadMissionState(db, id))!.assignment['alpha:1']).toBe(ids.gast)
  })
})
