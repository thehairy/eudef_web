/**
 * Persönliche Discord-Nachrichten zu Slots (Discord → Nachrichten) gegen eine echte MySQL: „Slot geändert“ (Standard an,
 * Direktnachricht) beim Speichern mit Ankündigung; „ausgetragen“ und „eingeteilt“ sind ohne Einstellung aus.
 * Nur veröffentlichte Missionen, nur bestätigt verknüpfte Konten. Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, loadSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { saveSlotEdit, setGroupOpen, type Viewer, zeusAssign, zeusRemove } from '../../server/lib/mission-actions.ts'
import { slotsOpenedVars } from '../../server/lib/slots-opened.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Slot-Nachrichten gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `sm${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n + 7000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const PEOPLE = ['zeus', 'eins', 'zwei']
  const viewer = (key: string): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: ['mission.create', 'mission.manage', 'slots.assignAny'] })
  const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)
  const slot = (roleId: number): StoredGroup['slots'][number] => ({ roleId, areaId: ids.area!, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
  const input = (title: string): MissionCreateInput => ({
    type: 'main_event', title: `${tag} ${title}`, date: future(20), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
    dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, limitsOverridden: true,
    groups: [{ key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.a!), slot(ids.a!)] }],
  })
  const missionIds: number[] = []
  const rows = async () => (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm')))
    .filter(r => [1, 2, 3].map(did).includes((r.payload as { discordId: string }).discordId))
  const dms = async () => (await rows()).map(r => r.payload as { discordId: string, message: { content?: string } })

  beforeAll(async () => {
    ids.area = await insertId(db.insert(s.area).values({ code: `S${tag}`.slice(0, 16), name: `${tag} S`, color: '#888888' }))
    ids.a = await insertId(db.insert(s.role).values({ name: `${tag} Schuetze`, slug: `${tag}-schuetze`, areaId: ids.area!, baseUnlock: true }))
    ids.b = await insertId(db.insert(s.role).values({ name: `${tag} Funker`, slug: `${tag}-funker`, areaId: ids.area!, baseUnlock: true }))
    for (const [i, k] of PEOPLE.entries()) {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
      await db.insert(s.externalIdentity).values({ memberId: ids[k]!, provider: 'discord', externalId: did(i + 1), confirmedAt: new Date() })
    }
  })

  const opened = async (missionId: number) => (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.slotsOpened')))
    .filter(r => (r.payload as { missionId: number }).missionId === missionId)

  afterAll(async () => {
    const members = PEOPLE.map(k => ids[k]!)
    const mine = [...(await rows()).map(r => r.id), ...(await db.select({ id: s.outbox.id, p: s.outbox.payload }).from(s.outbox).where(eq(s.outbox.kind, 'discord.slotsOpened')))
      .filter(r => missionIds.includes((r.p as { missionId: number }).missionId)).map(r => r.id)]
    if (mine.length) await db.delete(s.outbox).where(inArray(s.outbox.id, mine))
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.externalIdentity).where(inArray(s.externalIdentity.memberId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Entwurf: nichts; veröffentlicht: Slot geändert an die betroffene Person, eingeteilt/ausgetragen standardmäßig aus', async () => {
    const zeus = viewer('zeus')
    const r = await createMission(db, zeus, input('Slots'))
    await zeusAssign(db, zeus, r.id, 'alpha:0', ids.eins!)
    expect(await dms()).toHaveLength(0)
    await db.update(s.mission).set({ status: 'published' }).where(eq(s.mission.id, r.id))
    await zeusAssign(db, zeus, r.id, 'alpha:1', ids.zwei!)
    await zeusRemove(db, zeus, r.id, 'alpha:1')
    expect(await dms()).toHaveLength(0)

    // Rolle des besetzten Slots ändern, mit Ankündigung
    const g = (await loadSlotList(db, { missionId: r.id })) as StoredGroup[]
    g[0]!.slots[0]!.roleId = ids.b!
    await saveSlotEdit(db, zeus, r.id, { groups: g, limitsOverridden: true, announce: true })
    const list = await dms()
    expect(list).toHaveLength(1)
    expect(list[0]!.discordId).toBe(did(2))
    expect(list[0]!.message.content).toContain(`**${tag} Slots**`)
    expect(list[0]!.message.content).toContain(`Alpha · ${tag} Schuetze`)
    expect(list[0]!.message.content).toContain(`Rolle ${tag} Schuetze → ${tag} Funker, du bleibst eingetragen`)
    // Direktnachricht: keine Erwähnung im Text
    expect(list[0]!.message.content).not.toContain('<@')

    // Ohne Ankündigung: nichts Neues
    const g2 = (await loadSlotList(db, { missionId: r.id })) as StoredGroup[]
    g2[0]!.slots[0]!.roleId = ids.a!
    await saveSlotEdit(db, zeus, r.id, { groups: g2, limitsOverridden: true, announce: false })
    expect(await dms()).toHaveLength(1)
  })

  it('Slots geöffnet: Gruppe „Bei Bedarf“ freigeben und neue Slots, gesammelt in einem Auftrag mit Wartezeit', async () => {
    const zeus = viewer('zeus')
    const base = input('Bedarf')
    base.groups.push({ key: 'bravo', name: 'Bravo', kind: 'gruppe', side: 'BLUFOR', mode: 'on_demand', isOpen: false, note: '', squads: [], slots: [slot(ids.a!), slot(ids.b!)] })
    const r = await createMission(db, zeus, base)
    missionIds.push(r.id)
    // Nicht veröffentlicht: nichts
    await db.update(s.mission).set({ status: 'pending_approval' }).where(eq(s.mission.id, r.id))
    await setGroupOpen(db, zeus, r.id, 'bravo', true)
    await setGroupOpen(db, zeus, r.id, 'bravo', false)
    expect(await opened(r.id)).toHaveLength(0)

    await db.update(s.mission).set({ status: 'published' }).where(eq(s.mission.id, r.id))
    const now = new Date()
    await setGroupOpen(db, zeus, r.id, 'bravo', true, now)
    let list = await opened(r.id)
    expect(list).toHaveLength(1)
    expect(list[0]!.runAfter.getTime()).toBeGreaterThanOrEqual(now.getTime() + 2 * 60_000 - 1000)

    // Nachträglich ein Slot in Alpha: kommt in denselben Auftrag
    const g = (await loadSlotList(db, { missionId: r.id })) as StoredGroup[]
    g[0]!.slots.push(slot(ids.b!))
    await saveSlotEdit(db, zeus, r.id, { groups: g, limitsOverridden: true, announce: false })
    list = await opened(r.id)
    expect(list).toHaveLength(1)
    const v = slotsOpenedVars((list[0]!.payload as { groups: { group: string, roles: string[] }[] }).groups)
    expect(v.anzahl).toBe('3')
    expect(v.slots).toContain(`Bravo: 2 Slots (${tag} Schuetze, ${tag} Funker)`)
    expect(v.slots).toContain(`Alpha: 1 Slot (${tag} Funker)`)
  })
})
