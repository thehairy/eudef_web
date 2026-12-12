/**
 * AAR schon während der Mission ausfüllen (WUN-46) gegen eine echte MySQL: Formular ab Missionsbeginn offen,
 * Zwischenstand speichern mit Konflikterkennung, Veröffentlichen erst nach Missionsende, Zwischenstand danach weg.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen, Rollen und Bereiche mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s, type StoredGroup } from '@eudef/db'
import { aarForm, deleteAarDraft, publishAar, saveAarDraft } from '../../server/lib/aar.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { takeSlot, type Viewer } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('AAR-Zwischenstand während der Mission gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `d${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const PEOPLE = ['zeus', 'chef', 'muster']
  const ALL = ['mission.create', 'mission.manage']
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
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
  const input = (): MissionCreateInput => ({
    type: 'main_event', title: `${tag} Probeeinsatz`, date: future(10), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
    dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, limitsOverridden: false,
    groups: [
      { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.hz!, ids.area!)] },
      { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.rifle!, ids.area!)] },
    ],
  })

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `Z${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' }))
    ids.hz = await insertId(db.insert(s.role).values({ name: `${tag} Hauptzeus`, slug: `${tag}-hz`, areaId: ids.area }))
    ids.rifle = await insertId(db.insert(s.role).values({ name: `${tag} Schütze`, slug: `${tag}-rifle`, areaId: ids.area, baseUnlock: true }))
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

  it('vor Beginn zu, ab Beginn offen (Zwischenstand), Veröffentlichen erst nach dem Ende', async () => {
    const zeus = viewer('zeus', ALL)
    const r = await createMission(db, zeus, input())
    ids.m = r.id
    await takeSlot(db, viewer('muster'), r.id, 'alpha:0')

    // Vor Beginn: Formular zu, Speichern abgelehnt
    const before = (await aarForm(db, r.id, zeus))!
    expect(before).toMatchObject({ open: false, running: false, canPublish: false, draft: null })
    await expectError(saveAarDraft(db, zeus, r.id, { data: { summary: 'x' }, rev: 0 }), 409, 'Missionsbeginn')

    // Läuft seit einer Stunde, Ende in drei Stunden, nicht abgeschlossen
    await db.update(s.mission).set({ startsAt: new Date(Date.now() - 36e5), endsAt: new Date(Date.now() + 3 * 36e5), closedAt: null }).where(eq(s.mission.id, r.id))
    const running = (await aarForm(db, r.id, zeus))!
    expect(running).toMatchObject({ open: true, running: true, canPublish: false, mayEdit: true, draft: null })
    // Wer den AAR nicht schreibt, sieht keinen Zwischenstand und darf nicht speichern
    expect((await aarForm(db, r.id, viewer('muster')))!.mayEdit).toBe(false)
    await expectError(saveAarDraft(db, viewer('muster'), r.id, { data: {}, rev: 0 }), 403)

    const sid = (await loadMissionState(db, r.id))!.slotIdOf.get('alpha:0')!
    const seats = [{ memberId: ids.muster!, slotId: sid, newSlot: null, areaId: null, from: '19:30', to: '' }]
    await expectError(publishAar(db, zeus, r.id, { result: 'fulfilled', summary: '', timeline: [], start: '19:00', end: '23:00', factor: '1', seats, absences: [], extraTraining: [], pronounce: [] }), 409, 'beendet')
  })

  it('Zwischenstand: gemeinsam, mit Konflikterkennung, bewusst überschreiben, verwerfen', async () => {
    const m = ids.m!
    const zeus = viewer('zeus', ALL)
    const chef = viewer('chef', ALL)
    const a = await saveAarDraft(db, zeus, m, { data: { summary: 'Phase 1 läuft', rows: [{ memberId: ids.muster, present: true }] }, rev: 0 })
    expect(a).toMatchObject({ conflict: false, draft: { rev: 1, updatedBy: `${tag}-zeus` } })
    // Zweite Person auf altem Stand: kein stilles Überschreiben
    const b = await saveAarDraft(db, chef, m, { data: { summary: 'anderer Stand' }, rev: 0 })
    expect(b).toMatchObject({ conflict: true, draft: { rev: 1, data: { summary: 'Phase 1 läuft' } } })
    // Auf aktuellem Stand weiter
    expect((await saveAarDraft(db, chef, m, { data: { summary: 'Phase 2' }, rev: 1 })).draft.rev).toBe(2)
    // Bewusst überschreiben
    const c = await saveAarDraft(db, zeus, m, { data: { summary: 'Meins' }, rev: 1, force: true })
    expect(c).toMatchObject({ conflict: false, draft: { rev: 3, updatedBy: `${tag}-zeus` } })
    expect((await aarForm(db, m, chef))!.draft).toMatchObject({ rev: 3, data: { summary: 'Meins' } })

    await deleteAarDraft(db, zeus, m)
    expect((await aarForm(db, m, zeus))!.draft).toBeNull()
    expect((await saveAarDraft(db, zeus, m, { data: { summary: 'neu' }, rev: 0 })).draft.rev).toBe(1)
  })

  it('nach Missionsende veröffentlichen löscht den Zwischenstand; danach kein Speichern mehr', async () => {
    const m = ids.m!
    const zeus = viewer('zeus', ALL)
    const ended = new Date(Date.now() - 6e4)
    await db.update(s.mission).set({ startsAt: new Date(Date.now() - 4 * 36e5), endsAt: ended, closedAt: ended }).where(eq(s.mission.id, m))
    const f = (await aarForm(db, m, zeus))!
    expect(f).toMatchObject({ open: true, running: false, canPublish: true })
    expect(f.draft?.data).toMatchObject({ summary: 'neu' })

    const st = (await loadMissionState(db, m))!
    const res = await publishAar(db, zeus, m, {
      result: 'fulfilled', summary: 'Auftrag erfüllt.', timeline: [], start: f.defaults.start, end: f.defaults.end, factor: '1', absences: [], extraTraining: [], pronounce: [],
      seats: [{ memberId: ids.muster!, slotId: st.slotIdOf.get('alpha:0')!, newSlot: null, areaId: null, from: '', to: '' }],
    })
    expect(res.operationId).toBeGreaterThan(0)
    expect(await db.select().from(s.aarDraft).where(eq(s.aarDraft.missionId, m))).toHaveLength(0)
    await expectError(saveAarDraft(db, zeus, m, { data: {}, rev: 0 }), 409)
  })
})
