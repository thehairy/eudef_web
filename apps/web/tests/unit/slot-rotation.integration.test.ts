/**
 * Slot-Rotation gegen Dauerbesetzung gegen eine echte MySQL: Serie aus vergangenen Missionen, Sperre, Wartezeit,
 * kein Übernehmen, nur vorläufig, Ausnahmen (Zeus-Einteilung, Führung), Einstellungen speichern.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Personen und Rollen mit Lauf-Präfix; die Regeln greifen nur auf
 * die Rollen dieses Laufs, die vorherige Einstellung wird danach wiederhergestellt.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s, type StoredGroup } from '@eudef/db'
import { newRotationRule, ROTATION_SETTING, type RotationRule } from '@eudef/domain'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { randomSlot, takeOverSlot, takeSlot, type Viewer, zeusAssign } from '../../server/lib/mission-actions.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'
import { missionPage } from '../../server/lib/mission-view.ts'
import { loadRotationSettings, saveRotationSettings } from '../../server/lib/slot-rotation.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Slot-Rotation gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `r${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const ALL = ['mission.create', 'mission.manage', 'mission.approve']
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
  const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)
  let previous: unknown = null

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }

  const slot = (roleId: number, extra: Partial<StoredGroup['slots'][number]> = {}): StoredGroup['slots'][number] => ({
    roleId, areaId: ids.area!, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [], ...extra,
  })
  const groups = (): StoredGroup[] => [
    { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.hz!)] },
    { key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.tf!, { squadKey: '' }), slot(ids.rifle!), slot(ids.lead!)] },
    { key: 'bravo', name: 'Bravo', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(ids.tf!), slot(ids.rifle!)] },
  ]
  const input = (title: string, days: number): MissionCreateInput => ({
    type: 'main_event', title: `${tag} ${title}`, date: future(days), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
    dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, groups: groups(), limitsOverridden: false,
  })
  const rule = (extra: Partial<RotationRule>): RotationRule => ({ ...newRotationRule('t1'), name: `${tag} Regel`, roleIds: [ids.tf!, ids.lead!], ...extra })
  const setRules = (rules: RotationRule[]) => saveRotationSettings(db, { id: ids.zeus!, callsign: 'zeus', permissions: ALL } as never, { enabled: true, rules })

  /** Vergangene Mission: angelegt, Belegung gesetzt, dann in die Vergangenheit geschoben */
  async function past(daysAgo: number, assign: Record<string, string>) {
    const r = await createMission(db, viewer('zeus', ALL), input(`Alt ${daysAgo}`, 30))
    for (const [key, who] of Object.entries(assign)) await takeSlot(db, viewer(who), r.id, key)
    const start = new Date(Date.now() - daysAgo * 864e5)
    await db.update(s.mission).set({ startsAt: start, endsAt: new Date(start.getTime() + 4 * 36e5), status: 'ended' }).where(eq(s.mission.id, r.id))
    return r.id
  }

  beforeAll(async () => {
    const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ROTATION_SETTING))
    previous = row?.value ?? null
    ids.area = await insertId(db.insert(s.area).values({ code: `I${tag}`.slice(0, 16), name: `${tag} I`, color: '#888888' }))
    const role = async (name: string, extra: Partial<typeof s.role.$inferInsert> = {}) => insertId(db.insert(s.role).values({ name: `${tag} ${name}`, slug: `${tag}-${name.toLowerCase()}`, areaId: ids.area!, baseUnlock: true, ...extra }))
    ids.hz = await role('Hauptzeus')
    ids.tf = await role('Truppfuehrer', { baseUnlock: false })
    ids.rifle = await role('Schuetze')
    ids.lead = await role('Gruppenfuehrer', { leadLevel: 'group' })
    for (const k of ['zeus', 'dauer', 'wechsel', 'frisch', 'chef', 'ohne']) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
    await db.insert(s.unlock).values([
      ...['dauer', 'wechsel', 'frisch', 'chef'].map(k => ({ memberId: ids[k]!, roleId: ids.tf!, level: 'X' as const })),
    ])
    // dauer: 3× Alpha TF; wechsel: Alpha, Bravo, Alpha TF; chef: 3× Gruppenführer (Führungsrolle)
    await past(30, { 'alpha:0': 'dauer', 'bravo:0': 'wechsel', 'alpha:2': 'chef' })
    await past(20, { 'alpha:0': 'dauer', 'alpha:2': 'chef' })
    await past(10, { 'alpha:0': 'dauer', 'alpha:2': 'chef' })
  })

  afterAll(async () => {
    if (previous) await db.insert(s.setting).values({ key: ROTATION_SETTING, value: previous }).onDuplicateKeyUpdate({ set: { value: previous } })
    else await db.delete(s.setting).where(eq(s.setting.key, ROTATION_SETTING))
    const members = ['zeus', 'dauer', 'wechsel', 'frisch', 'chef', 'ohne'].map(k => ids[k]!)
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('Einstellungen: aus ohne Regeln, speichern prüft', async () => {
    await setRules([rule({ action: 'block' })])
    expect((await loadRotationSettings(db)).rules[0]).toMatchObject({ action: 'block', streak: 3 })
    await expectError(setRules([rule({ eventTypes: [] })]), 400, 'Eventart')
  })

  it('Gesperrt: 3× hintereinander derselbe Slot, anderer Slot und andere Personen gehen', async () => {
    await setRules([rule({ action: 'block' })])
    const r = await createMission(db, viewer('zeus', ALL), input('Neu Sperre', 12))
    await expectError(takeSlot(db, viewer('dauer'), r.id, 'alpha:0'), 409, 'Rotation')
    // Bravo TF ist ein anderer Slot (Scope „Slot“)
    await takeSlot(db, viewer('dauer'), r.id, 'bravo:0')
    // Serie unterbrochen
    await takeSlot(db, viewer('wechsel'), r.id, 'alpha:0')
    // Ansicht: Hinweis für den Betroffenen
    const page = (await missionPage(db, r.id, { memberId: ids.dauer!, permissions: [] }))!
    expect(page.me.rotation.join(' ')).toContain('3× hintereinander Alpha')
    // Führungsrolle ist standardmäßig ausgenommen
    await takeSlot(db, viewer('chef'), r.id, 'alpha:2')
  })

  it('Scope Rolle, Führung nicht ausgenommen, Zeus darf trotzdem einteilen', async () => {
    await setRules([rule({ action: 'block', scope: 'role', exceptLeadRoles: false })])
    const r = await createMission(db, viewer('zeus', ALL), input('Neu Rolle', 13))
    await expectError(takeSlot(db, viewer('dauer'), r.id, 'bravo:0'), 409, 'Rotation')
    await expectError(takeSlot(db, viewer('chef'), r.id, 'alpha:2'), 409, 'Rotation')
    // Zufallsslot meidet gesperrte Slots
    const { key } = await randomSlot(db, viewer('dauer'), r.id, {}, new Date(), () => 0)
    expect(key).not.toMatch(/^(alpha:0|bravo:0)$/)
    await zeusAssign(db, viewer('zeus', ALL), r.id, 'alpha:0', ids.dauer!)
    expect((await loadMissionState(db, r.id))!.assignment['alpha:0']).toBe(ids.dauer)
  })

  it('Wartezeit ab Öffnung, kein Übernehmen, nur vorläufig', async () => {
    const r = await createMission(db, viewer('zeus', ALL), input('Neu Warten', 14))
    await db.update(s.mission).set({ signupOpensAt: new Date(Date.now() - 36e5) }).where(eq(s.mission.id, r.id))
    await setRules([rule({ action: 'wait', waitHours: 6 })])
    await expectError(takeSlot(db, viewer('dauer'), r.id, 'alpha:0'), 409, 'erst ab')
    await takeSlot(db, viewer('dauer'), r.id, 'alpha:0', {}, new Date(Date.now() + 6 * 36e5))

    // nur vorläufig: frisch (X) darf dauer übernehmen
    await setRules([rule({ action: 'soft' })])
    const page = (await missionPage(db, r.id, { memberId: ids.frisch!, permissions: [] }))!
    const tile = page.groups.find(g => g.key === 'alpha')!.slots[0]!
    expect(tile.holder?.chip).toBe('VORLÄUFIG · ROTATION')
    expect(tile.action).toBe('take')
    await takeOverSlot(db, viewer('frisch'), r.id, 'alpha:0')
    // kein Übernehmen (Scope Rolle): dauer verdrängt „ohne“ (ohne Freigabe) nicht, frisch schon
    await takeSlot(db, viewer('ohne'), r.id, 'bravo:0')
    await setRules([rule({ action: 'noTakeover', scope: 'role' })])
    await expectError(takeOverSlot(db, viewer('dauer'), r.id, 'bravo:0'), 409, 'niemanden übernehmen')
    await takeSlot(db, viewer('dauer'), r.id, 'alpha:1')
    await takeOverSlot(db, viewer('wechsel'), r.id, 'bravo:0')
  })
})
