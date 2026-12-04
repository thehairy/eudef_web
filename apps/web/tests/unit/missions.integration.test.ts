/**
 * Missionen (Phase 5) gegen eine echte MySQL: Erstellen, Genehmigung, Rückmeldung, Slotten mit Freigaben und
 * Bedingungen, gleichzeitige Klicks, Zeus-Modus, Zufallsverteilung, Katalog. Ohne DATABASE_URL übersprungen.
 * Nur erfundene Personen und Rollen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, loadSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import {
  approveMission, autoAssign, decideAbsence, leaveSlot, randomSlot, rejectMission, saveSlotEdit, setGroupOpen, setReserve, setSignup,
  takeOverSlot, takeSlot, type Viewer, zeusAssign,
} from '../../server/lib/mission-actions.ts'
import { addCatalogEntry, removeCatalogEntry } from '../../server/lib/mission-admin.ts'
import { createMission, type MissionCreateInput } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'
import { missionList, missionPage } from '../../server/lib/mission-view.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Missionen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `x${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const ALL = ['mission.create', 'mission.manage', 'mission.approve', 'signup.offConfirm', 'signup.reserve', 'catalog.edit']
  let zeus: Viewer
  const viewer = (key: string, perms: string[] = []): Viewer => ({ id: ids[key]!, callsign: `${tag}-${key}`, permissions: perms })
  const future = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }

  const slot = (roleId: number, extra: Partial<StoredGroup['slots'][number]> = {}): StoredGroup['slots'][number] => ({
    roleId, areaId: ids.areaInf!, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [], ...extra,
  })
  const group = (key: string, name: string, slots: StoredGroup['slots'], extra: Partial<StoredGroup> = {}): StoredGroup => ({
    key, name, kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots, ...extra,
  })

  /** Standard-Slotliste: Zeus (Hauptzeus), Alpha (Schütze ×2, Sani), Delta öffnet bei vollem Alpha */
  function baseGroups(): StoredGroup[] {
    return [
      group('zeus', 'Zeus', [slot(ids.hz!, { areaId: ids.areaLead! })], { kind: 'fuehrung' }),
      group('alpha', 'Alpha', [slot(ids.rifle!), slot(ids.rifle!), slot(ids.medic!, { areaId: ids.areaMed! })]),
      group('delta', 'Delta', [slot(ids.rifle!, { condition: { k: 'full', teams: ['alpha'] } })]),
    ]
  }

  function input(extra: Partial<MissionCreateInput> = {}): MissionCreateInput {
    return {
      type: 'main_event', title: `${tag} Probeeinsatz`, date: future(10), start: '19:00', end: '23:00', mapId: null, mapName: 'Testinsel', loadoutId: null,
      dlcIds: [], zeusIds: [ids.zeus!], builderId: null, teamSetId: null, groups: baseGroups(), limitsOverridden: false, ...extra,
    }
  }

  beforeAll(async () => {
    const area = async (code: string) => insertId(db.insert(s.area).values({ code: `${code}${tag}`.slice(0, 16), name: `${tag} ${code}`, color: '#888888' }))
    ids.areaInf = await area('I')
    ids.areaMed = await area('M')
    ids.areaLead = await area('F')
    const role = async (name: string, areaId: number, baseUnlock = false) => insertId(db.insert(s.role).values({ name: `${tag} ${name}`, slug: `${tag}-${name.toLowerCase()}`, areaId, baseUnlock }))
    ids.hz = await role('Hauptzeus', ids.areaLead)
    ids.rifle = await role('Schütze', ids.areaInf, true)
    ids.medic = await role('Sanitäter', ids.areaMed)
    for (const k of ['zeus', 'muster', 'probe', 'neu', 'vorl', 'ersatz']) {
      ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}` }))
    }
    // muster: Sani freigeschaltet; vorl: Sani ab 1st UP; neu: keine Freigabe
    await db.insert(s.unlock).values([
      { memberId: ids.muster!, roleId: ids.medic, level: 'X' },
      { memberId: ids.vorl!, roleId: ids.medic, level: '1' },
      { memberId: ids.probe!, roleId: ids.medic, level: 'N' },
    ])
    zeus = viewer('zeus', ALL)
  })

  afterAll(async () => {
    const members = Object.entries(ids).filter(([k]) => ['zeus', 'muster', 'probe', 'neu', 'vorl', 'ersatz'].includes(k)).map(([, v]) => v)
    await db.delete(s.mission).where(like(s.mission.title, `${tag}%`))
    await db.delete(s.auditLog).where(inArray(s.auditLog.actorId, members))
    await db.delete(s.catalogMap).where(like(s.catalogMap.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('veröffentlicht ohne Abweichung sofort, Hauptzeus sitzt fest auf seinem Slot (ME-01, ME-12)', async () => {
    const r = await createMission(db, zeus, input())
    expect(r.pending).toBe(false)
    ids.m1 = r.id
    const st = (await loadMissionState(db, r.id))!
    expect(st.m.status).toBe('published')
    expect(st.m.eventNo).toBeGreaterThan(0)
    expect(st.assignment['zeus:0']).toBe(ids.zeus)
    expect(st.assignments.find(a => a.key === 'zeus:0')!.zeusConfirmed).toBe(true)
    const list = await missionList(db, { memberId: ids.muster!, permissions: [] })
    expect(list.upcoming.some(c => c.id === r.id)).toBe(true)
  })

  it('Slotten: frei nehmen, ohne Freigabe protokolliert, verboten gesperrt, Slot-Wechsel (MI-14, SR-06, SR-07)', async () => {
    const m = ids.m1!
    await takeSlot(db, viewer('neu'), m, 'alpha:2')
    const log1 = await db.select().from(s.slotLog).where(and(eq(s.slotLog.missionId, m), eq(s.slotLog.memberId, ids.neu!)))
    expect(log1.at(-1)!.action).toBe('no_unlock')
    await expectError(takeSlot(db, viewer('probe'), m, 'alpha:2'), 409, 'schon besetzt')
    await takeSlot(db, viewer('probe'), m, 'alpha:0')
    // Wechsel: alter Slot wird frei
    await takeSlot(db, viewer('probe'), m, 'alpha:1')
    const st = (await loadMissionState(db, m))!
    expect(st.assignment['alpha:0']).toBeUndefined()
    expect(st.assignment['alpha:1']).toBe(ids.probe)
    expect(st.signups.get(ids.probe!)?.status).toBe('yes')
  })

  it('Übernehmen nur mit besserer Freigabe; feste Slots bleiben (MI-15, SR-08)', async () => {
    const m = ids.m1!
    // vorl hat 1st UP (vor dem UP prio 1) > neu ohne Freigabe (prio 0)
    await takeOverSlot(db, viewer('vorl'), m, 'alpha:2')
    // muster (X) übernimmt von vorl (vorläufig)
    await takeOverSlot(db, viewer('muster'), m, 'alpha:2')
    // fest: niemand übernimmt
    await expectError(takeOverSlot(db, viewer('vorl'), m, 'alpha:2'), 409, 'fest vergeben')
    const page = (await missionPage(db, m, { memberId: ids.vorl!, permissions: [] }))!
    const tile = page.groups.find(g => g.key === 'alpha')!.slots[2]!
    expect(tile.occupant?.id).toBe(ids.muster)
    expect(tile.holder?.chip).toBe('✓ FEST')
    expect(tile.action).toBeNull()
    expect(page.me.displaced?.slot).toContain('Sanitäter')
  })

  it('zwei gleichzeitige Klicks auf denselben Slot: genau einer bekommt ihn (MI-20)', async () => {
    const m = ids.m1!
    await leaveSlot(db, viewer('probe'), m)
    const results = await Promise.allSettled([takeSlot(db, viewer('neu'), m, 'alpha:0'), takeSlot(db, viewer('ersatz'), m, 'alpha:0')])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const failed = results.find(r => r.status === 'rejected') as PromiseRejectedResult
    expect(failed.reason).toBeInstanceOf(ServiceError)
    const st = (await loadMissionState(db, m))!
    expect([ids.neu, ids.ersatz]).toContain(st.assignment['alpha:0'])
  })

  it('Bedingung „wenn Alpha voll“ öffnet erst, wenn Alpha belegt ist (SR-12 ff.)', async () => {
    const m = ids.m1!
    const st0 = (await loadMissionState(db, m))!
    const outsider = Object.values(st0.assignment).includes(ids.neu!) ? 'ersatz' : 'neu'
    await expectError(takeSlot(db, viewer('probe'), m, 'delta:0'), 409, 'gesperrt')
    await takeSlot(db, viewer('probe'), m, 'alpha:1')
    // Alpha jetzt voll (0, 1, 2) → Delta offen
    await takeSlot(db, viewer(outsider), m, 'delta:0')
    const page = (await missionPage(db, m, { memberId: ids.zeus!, permissions: ALL }))!
    expect(page.groups.find(g => g.key === 'delta')!.slots[0]!.occupant?.id).toBe(ids[outsider])
  })

  it('Reserve verliert den Slot und darf nur absagen (MI-13)', async () => {
    const m = ids.m1!
    await setReserve(db, zeus, m, ids.probe!, true)
    const st = (await loadMissionState(db, m))!
    expect(Object.values(st.assignment)).not.toContain(ids.probe)
    await expectError(setSignup(db, viewer('probe'), m, { status: 'yes', comment: '' }), 409, 'Reserve')
    await setSignup(db, viewer('probe'), m, { status: 'no', comment: '' })
  })

  it('Abweichender Bereich braucht Genehmigung; Ablehnen setzt auf den genehmigten Stand zurück (ME-13 bis ME-18)', async () => {
    const m = ids.m1!
    const groups = await loadSlotList(db, { missionId: m })
    groups.find(g => g.key === 'alpha')!.slots[0]!.areaId = ids.areaMed!
    const r = await saveSlotEdit(db, zeus, m, { groups, limitsOverridden: false, announce: true })
    expect(r.needsApproval).toBe(true)
    await expectError(takeSlot(db, viewer('vorl'), m, 'alpha:0'), 409, 'Genehmigung')
    await rejectMission(db, zeus, m, 'Bereich passt nicht')
    let st = (await loadMissionState(db, m))!
    expect(st.groups.find(g => g.key === 'alpha')!.slots[0]!.areaId).toBe(ids.areaInf)
    // Erneut ändern und genehmigen
    const again = await loadSlotList(db, { missionId: m })
    again.find(g => g.key === 'alpha')!.slots[0]!.areaId = ids.areaMed!
    await saveSlotEdit(db, zeus, m, { groups: again, limitsOverridden: false, announce: false })
    await approveMission(db, zeus, m)
    st = (await loadMissionState(db, m))!
    expect(st.approval?.approvedKeys.length).toBe(1)
    const page = (await missionPage(db, m, { memberId: ids.zeus!, permissions: ALL }))!
    expect(page.approval.pending).toBe(false)
    expect(page.missionLog.map(l => l.kind)).toEqual(expect.arrayContaining(['slots_changed', 'reset', 'approved']))
  })

  it('nie genehmigte Mission geht nach Ablehnung an den Ersteller zurück (ME-16)', async () => {
    const g = baseGroups()
    g[1]!.slots[0]!.areaId = ids.areaMed!
    const r = await createMission(db, zeus, input({ title: `${tag} Abweichung` }))
    expect(r.pending).toBe(false)
    const r2 = await createMission(db, zeus, input({ title: `${tag} Abweichung 2`, groups: g }))
    expect(r2.pending).toBe(true)
    expect(((await missionList(db, { memberId: ids.muster!, permissions: [] })).upcoming).some(c => c.id === r2.id)).toBe(false)
    await rejectMission(db, zeus, r2.id, 'Bitte Standard nutzen')
    expect((await loadMissionState(db, r2.id))!.m.status).toBe('rejected')
    const again = await createMission(db, zeus, input({ title: `${tag} Abweichung 2`, missionId: r2.id }))
    expect(again).toEqual({ id: r2.id, pending: false })
  })

  it('Manöver: Absage ohne Grund nicht möglich, Abmeldung wird bestätigt (SR-27, SR-28)', async () => {
    const r = await createMission(db, zeus, input({ type: 'drill', title: `${tag} Manöver` }))
    await expectError(setSignup(db, viewer('muster'), r.id, { status: 'no', comment: '' }), 400, 'Grund')
    await setSignup(db, viewer('muster'), r.id, { status: 'no', comment: 'Spätschicht' })
    const [req] = await db.select().from(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, r.id), eq(s.drillAbsenceRequest.memberId, ids.muster!)))
    expect(req!.status).toBe('pending')
    await decideAbsence(db, zeus, r.id, ids.muster!, true, '')
    const page = (await missionPage(db, r.id, { memberId: ids.neu!, permissions: [] }))!
    // Gründe sehen nur Berechtigte
    expect(page.participants.find(p => p.id === ids.muster)!.comment).toBe('')
    expect(page.participants.find(p => p.id === ids.muster)!.absence?.status).toBe('approved')
  })

  it('Zufallsverteilung bevorzugt Slots, die sofort fest wären; Zeus teilt fest ein (MI-17, SR-23, ME-19)', async () => {
    const groups = baseGroups()
    groups.push(group('sierra', 'Sierra', [slot(ids.rifle!)], { kind: 'unterstuetzung', mode: 'on_demand' }))
    const r = await createMission(db, zeus, input({ title: `${tag} Zufall`, groups }))
    const res = await randomSlot(db, viewer('muster'), r.id, {}, new Date(), () => 0.99)
    expect(['alpha:0', 'alpha:1', 'alpha:2']).toContain(res.key)
    await setSignup(db, viewer('neu'), r.id, { status: 'yes', comment: '' })
    await setSignup(db, viewer('ersatz'), r.id, { status: 'yes', comment: '' })
    const auto = await autoAssign(db, zeus, r.id)
    expect(auto.placed).toBe(2)
    await expectError(takeSlot(db, viewer('vorl'), r.id, 'sierra:0'), 409, 'gesperrt')
    await setGroupOpen(db, zeus, r.id, 'sierra', true)
    await takeSlot(db, viewer('vorl'), r.id, 'sierra:0')
    await zeusAssign(db, zeus, r.id, 'sierra:0', ids.probe!)
    const st = (await loadMissionState(db, r.id))!
    expect(st.assignment['sierra:0']).toBe(ids.probe)
    expect(st.assignments.find(a => a.key === 'sierra:0')!.zeusConfirmed).toBe(true)
  })

  it('Begrenzung: neuer Slot über dem Maximum wird abgelehnt, mit „Slotlimits überschreiben“ genehmigungspflichtig (ME-08 ff.)', async () => {
    const limit = await insertId(db.insert(s.slotLimit).values({ scope: 'gruppe', perRole: false, max: 1, note: tag }))
    await db.insert(s.slotLimitRole).values({ limitId: limit, roleId: ids.medic! })
    try {
      const r = await createMission(db, zeus, input({ title: `${tag} Limit` }))
      const groups = await loadSlotList(db, { missionId: r.id })
      groups.find(g => g.key === 'alpha')!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
      await expectError(saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: false, announce: false }), 409, 'Begrenzung')
      await expectError(saveSlotEdit(db, viewer('zeus', ['mission.create']), r.id, { groups, limitsOverridden: true, announce: false }), 403)
      const ok = await saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: true, announce: false })
      expect(ok.needsApproval).toBe(true)
    }
    finally {
      await db.delete(s.slotLimit).where(eq(s.slotLimit.id, limit))
    }
  })

  it('Katalog: genutzte Karte lässt sich nicht entfernen (06.3)', async () => {
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    const { id: mapId } = await addCatalogEntry(db, actor, 'map', `${tag} Karte`, 'wald')
    await createMission(db, zeus, input({ title: `${tag} Kartentest`, mapId }))
    await expectError(removeCatalogEntry(db, actor, 'map', mapId), 409, 'genutzt')
    await expectError(addCatalogEntry(db, actor, 'map', `${tag} Karte`), 409)
  })
})
