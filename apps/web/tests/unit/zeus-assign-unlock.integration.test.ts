/**
 * Recht „Ohne Freigabe einteilen“ (slots.assignAny) gegen eine echte MySQL: Ohne das Recht teilt die Leitung
 * (auch der Hauptzeus) andere nur auf Slots ein, für deren Rolle sie eine Freigabe haben – beim Einteilen, als
 * fester Inhaber, beim Bestätigen und beim Speichern der Slotliste. Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, inArray, like, loadSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { saveSlotEdit, takeSlot, type Viewer, zeusAssign, zeusConfirm } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Einteilen ohne Freigabe gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `z${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const PEOPLE = ['zeus', 'mit', 'ohne']
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
  const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const slot = (roleId: number): StoredGroup['slots'][number] => ({ roleId, areaId: ids.area!, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
  const input = (title: string): MissionCreateInput => ({
    type: 'main_event', title: `${tag} ${title}`, date: future(15), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
    dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, limitsOverridden: false,
    groups: [
      { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.hz!)] },
      { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.medic!), slot(ids.rifle!)] },
    ],
  })

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `Z${tag}`.slice(0, 16), name: `${tag} Z`, color: '#888888' }))
    const role = async (name: string, baseUnlock: boolean) => insertId(db.insert(s.role).values({ name: `${tag} ${name}`, slug: `${tag}-${name.toLowerCase()}`, areaId: ids.area!, baseUnlock }))
    ids.hz = await role('Hauptzeus', true)
    ids.medic = await role('Sanitaeter', false)
    ids.rifle = await role('Schuetze', true)
    for (const k of PEOPLE) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
    await db.insert(s.unlock).values({ memberId: ids.mit!, roleId: ids.medic!, level: 'X' })
  })

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Hauptzeus ohne Recht: nur mit Freigabe einteilen, auch fest und beim Bestätigen', async () => {
    const zeus = viewer('zeus', ['mission.create'])
    const r = await createMission(db, zeus, input('Einteilen'))
    await expectError(zeusAssign(db, zeus, r.id, 'alpha:0', ids.ohne!), 403, 'Ohne Freigabe einteilen')
    await expectError(zeusAssign(db, zeus, r.id, 'alpha:0', ids.ohne!, { fixed: true }), 403)
    await zeusAssign(db, zeus, r.id, 'alpha:0', ids.mit!)
    // Grundfreigabe zählt als Freigabe
    await zeusAssign(db, zeus, r.id, 'alpha:1', ids.ohne!)
    const st = (await loadMissionState(db, r.id))!
    expect(st.assignment['alpha:0']).toBe(ids.mit)
  })

  it('Bestätigen ohne Freigabe und Recht gesperrt, mit Recht erlaubt', async () => {
    const zeus = viewer('zeus', ['mission.create'])
    const r = await createMission(db, zeus, input('Bestaetigen'))
    await takeSlot(db, viewer('ohne'), r.id, 'alpha:0')
    await expectError(zeusConfirm(db, zeus, r.id, 'alpha:0'), 403, 'Keine Freigabe')
    await zeusConfirm(db, viewer('zeus', ['slots.assignAny']), r.id, 'alpha:0')
    await zeusAssign(db, viewer('zeus', ['slots.assignAny']), r.id, 'alpha:0', ids.ohne!, { fixed: true })
    expect((await loadMissionState(db, r.id))!.assignment['alpha:0']).toBe(ids.ohne)
  })

  it('Slotliste speichern: neuer fester Inhaber ohne Freigabe nur mit Recht; bestehende bleiben', async () => {
    const zeus = viewer('zeus', ['mission.create'])
    const r = await createMission(db, zeus, input('Liste'))
    const groups = async () => (await loadSlotList(db, { missionId: r.id })) as StoredGroup[]
    let g = await groups()
    g[1]!.slots[0]!.fixedMemberId = ids.ohne!
    await expectError(saveSlotEdit(db, zeus, r.id, { groups: g, limitsOverridden: false }), 403, 'Sanitaeter')
    await saveSlotEdit(db, viewer('zeus', ['slots.assignAny']), r.id, { groups: g, limitsOverridden: false })
    // unverändert: Speichern ohne Recht geht weiter
    g = await groups()
    g[1]!.slots[1]!.note = 'Notiz'
    await saveSlotEdit(db, zeus, r.id, { groups: g, limitsOverridden: false })
    expect((await groups())[1]!.slots[0]!.fixedMemberId).toBe(ids.ohne)
  })
})
