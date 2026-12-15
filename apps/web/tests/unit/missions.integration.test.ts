/**
 * Missionen (Phase 5) gegen eine echte MySQL: Erstellen, Genehmigung, Rückmeldung, Slotten mit Freigaben und
 * Bedingungen, gleichzeitige Klicks, Zeus-Modus, Zufallsverteilung, Katalog. Ohne DATABASE_URL übersprungen.
 * Nur erfundene Personen und Rollen mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, isNull, like, loadSlotList, saveSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import {
  approveMission, autoAssign, autoAssignDue, decideAbsence, editParticipation, leaveSlot, previewSlotEdit, randomSlot, rejectMission, saveSlotEdit, setApprovalNote, setGroupOpen, setReserve, setSignup,
  takeOverSlot, takeSlot, type Viewer, zeusAssign, zeusGuest, zeusRemove,
} from '../../server/lib/mission-actions.ts'
import { addCatalogEntry, deleteTeamSet, removeCatalogEntry, saveTeamSet, savePresetGroup, setPresetDisabled, setStandardTeamSet, setTeamSetDisabled, templateData } from '../../server/lib/mission-admin.ts'
import { createMission, type MissionCreateInput, updateDetails, wizardData } from '../../server/lib/mission-create.ts'
import { loadMissionState } from '../../server/lib/mission-data.ts'
import { missionList, missionPage } from '../../server/lib/mission-view.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Missionen gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 6 })
  const tag = `x${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const ALL = ['mission.create', 'mission.training', 'mission.drill', 'mission.manage', 'mission.approve', 'signup.offConfirm', 'signup.reserve', 'catalog.edit']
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
    await db.delete(s.teamSet).where(like(s.teamSet.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, members))
    await db.delete(s.role).where(like(s.role.slug, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag}%`))
    await pool.end()
  })

  it('veröffentlicht ohne Abweichung sofort, Hauptzeus sitzt fest auf seinem Slot (ME-01, ME-12)', async () => {
    const r = await createMission(db, zeus, { ...input(), reminderNote: ' Erinnerung 1 ', reminder2Note: ' Erinnerung 2 ' })
    expect(r.pending).toBe(false)
    ids.m1 = r.id
    const st = (await loadMissionState(db, r.id))!
    expect(st.m.status).toBe('published')
    expect(st.m).toMatchObject({ reminderNote: 'Erinnerung 1', reminder2Note: 'Erinnerung 2' })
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

  it('Übernehmen nur mit besserer Freigabe; feste Slots bleiben; Verdrängte sehen, wer übernommen hat (MI-15, SR-08, MI-29)', async () => {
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
    expect(page.me.displaced).toMatchObject({ by: `${tag}-muster`, zeus: false })
  })

  it('Wer im genehmigten Urlaub ist, erscheint automatisch als Urlaub (MI-12)', async () => {
    const day = future(10)
    const leaveId = await insertId(db.insert(s.leave).values({ memberId: ids.ersatz!, fromOn: day, toOn: day, status: 'approved' }))
    try {
      const st = (await loadMissionState(db, ids.m1!))!
      expect(st.onLeave.has(ids.ersatz!)).toBe(true)
      const page = (await missionPage(db, ids.m1!, { memberId: ids.zeus!, permissions: [] }))!
      expect(page.participants.find(p => p.id === ids.ersatz)?.status).toBe('leave')
      // offener Antrag zählt nicht
      await db.update(s.leave).set({ status: 'pending' }).where(eq(s.leave.id, leaveId))
      expect((await loadMissionState(db, ids.m1!))!.onLeave.has(ids.ersatz!)).toBe(false)
    }
    finally {
      await db.delete(s.leave).where(eq(s.leave.id, leaveId))
    }
  })

  it('gleichzeitige Neuanlagen bekommen verschiedene Event-Nummern', async () => {
    const rs = await Promise.all([1, 2, 3].map(n => createMission(db, zeus, input({ title: `${tag} Parallel ${n}` }))))
    const nos = await db.select({ no: s.mission.eventNo }).from(s.mission).where(inArray(s.mission.id, rs.map(r => r.id)))
    expect(new Set(nos.map(n => n.no)).size).toBe(3)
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

  it('Ausbildung und Manöver nur mit eigener Funktion; Typ wechseln ebenso, unverändert lassen geht (FED-8)', async () => {
    const creator = viewer('zeus', ['mission.create'])
    await expectError(createMission(db, creator, input({ type: 'drill', title: `${tag} Typ Manöver` })), 403, 'Manöver erstellen')
    await expectError(createMission(db, creator, input({ type: 'training', title: `${tag} Typ Ausbildung` })), 403, 'Ausbildungen erstellen')
    const main = await createMission(db, creator, input({ title: `${tag} Typ Hauptevent` }))
    await expectError(updateDetails(db, creator, main.id, input({ type: 'drill', title: `${tag} Typ Hauptevent` })), 403, 'Manöver erstellen')
    const drill = await createMission(db, viewer('zeus', ['mission.create', 'mission.drill']), input({ type: 'drill', title: `${tag} Typ Manöver 2` }))
    // Ohne die Funktion bleibt ein bestehendes Manöver bearbeitbar, solange der Typ bleibt
    await updateDetails(db, creator, drill.id, input({ type: 'drill', title: `${tag} Typ Manöver 2b` }))
    expect((await loadMissionState(db, drill.id))!.m.title).toBe(`${tag} Typ Manöver 2b`)
    // WUN-63: Protokoll nennt die Änderung; unverändert gespeichert → kein neuer Eintrag
    const logs = () => db.select().from(s.missionLog).where(and(eq(s.missionLog.missionId, drill.id), eq(s.missionLog.kind, 'details')))
    const [entry] = await logs()
    expect(entry!.items).toEqual([`Titel: „${tag} Typ Manöver 2“ → „${tag} Typ Manöver 2b“`])
    await updateDetails(db, creator, drill.id, input({ type: 'drill', title: `${tag} Typ Manöver 2b` }))
    expect(await logs()).toHaveLength(1)
  })

  it('Manöver: Absage ohne Grund gilt als unentschuldigt, mit Grund wird die Abmeldung bestätigt (SR-27, SR-28, MI-21)', async () => {
    const r = await createMission(db, zeus, input({ type: 'drill', title: `${tag} Manöver` }))
    await setSignup(db, viewer('muster'), r.id, { status: 'no', comment: '' })
    const before = (await missionPage(db, r.id, { memberId: ids.zeus!, permissions: ['signup.offConfirm'] }))!.participants.find(p => p.id === ids.muster)!
    expect(before).toMatchObject({ status: 'no', noReason: true, absence: null })
    await setSignup(db, viewer('muster'), r.id, { status: 'no', comment: 'Spätschicht' })
    const [req] = await db.select().from(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, r.id), eq(s.drillAbsenceRequest.memberId, ids.muster!)))
    expect(req!.status).toBe('pending')
    await decideAbsence(db, zeus, r.id, ids.muster!, true, '')
    const page = (await missionPage(db, r.id, { memberId: ids.neu!, permissions: [] }))!
    // Gründe sehen nur Berechtigte
    expect(page.participants.find(p => p.id === ids.muster)!.comment).toBe('')
    expect(page.participants.find(p => p.id === ids.muster)!.absence?.status).toBe('approved')
  })

  it('Teilnahme anderer ändern: Nein trägt aus, Entfernen löscht die Anmeldung; nur die Leitung der Mission', async () => {
    const r = await createMission(db, zeus, input({ type: 'drill', title: `${tag} Teilnahme`, groups: baseGroups().slice(0, 2) }))
    await takeSlot(db, viewer('probe'), r.id, 'alpha:0')
    // ohne Recht nicht, auch nicht mit „Abmeldungen bestätigen“
    await expectError(editParticipation(db, viewer('neu', ['signup.offConfirm']), r.id, ids.probe!, { status: 'no', comment: '' }), 403, 'Leitung der Mission')
    // „Missionen erstellen“ ohne Leitung dieser Mission darf nicht mehr
    await expectError(editParticipation(db, viewer('ersatz', ['mission.create']), r.id, ids.probe!, { status: 'no', comment: '' }), 403, 'Leitung der Mission')
    // „Alle Missionen verwalten“ darf; Nein mit Grund → Abmeldung (offen, da ohne Bestätigungsrecht)
    const creator = viewer('ersatz', ['mission.manage'])
    await editParticipation(db, creator, r.id, ids.probe!, { status: 'no', comment: 'Kein Zugriff auf den PC' })
    let st = (await loadMissionState(db, r.id))!
    expect(Object.values(st.assignment)).not.toContain(ids.probe)
    expect(st.signups.get(ids.probe!)).toMatchObject({ status: 'no', comment: 'Kein Zugriff auf den PC' })
    const [req] = await db.select().from(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, r.id), eq(s.drillAbsenceRequest.memberId, ids.probe!)))
    expect(req!.status).toBe('pending')
    // Entfernen: keine Rückmeldung, keine Abmeldung mehr
    await editParticipation(db, creator, r.id, ids.probe!, { status: 'remove', comment: '' })
    st = (await loadMissionState(db, r.id))!
    expect(st.signups.has(ids.probe!)).toBe(false)
    expect(await db.select().from(s.drillAbsenceRequest).where(and(eq(s.drillAbsenceRequest.missionId, r.id), eq(s.drillAbsenceRequest.memberId, ids.probe!)))).toHaveLength(0)
    await expectError(editParticipation(db, creator, r.id, ids.probe!, { status: 'remove', comment: '' }), 409, 'keine Rückmeldung')
    // Jemanden ohne Rückmeldung auf Ja setzen (Zeus)
    await editParticipation(db, zeus, r.id, ids.vorl!, { status: 'yes', comment: '' })
    expect((await loadMissionState(db, r.id))!.signups.get(ids.vorl!)?.status).toBe('yes')
    const page = (await missionPage(db, r.id, { memberId: ids.ersatz!, permissions: ['mission.manage'] }))!
    expect(page.perms.participation).toBe(true)
    expect((await missionPage(db, r.id, { memberId: ids.ersatz!, permissions: ['mission.create'] }))!.perms.participation).toBe(false)
    expect(page.missionLog.some(l => l.text.includes('Anmeldung entfernt'))).toBe(true)
    expect((await missionPage(db, r.id, { memberId: ids.neu!, permissions: [] }))!.perms.participation).toBe(false)
  })

  it('Zufallsverteilung bevorzugt Slots, die sofort fest wären; Zeus teilt fest ein (MI-17, SR-23, ME-19)', async () => {
    const groups = baseGroups()
    groups.push(group('sierra', 'Sierra', [slot(ids.rifle!)], { kind: 'unterstuetzung', mode: 'on_demand' }))
    const r = await createMission(db, zeus, input({ title: `${tag} Zufall`, groups }))
    // Discord: „Per Zufall eingeteilt“ als Direktnachricht mit dem Slot (Standard an)
    const dcId = `8${String(Date.now()).padStart(17, '0')}`
    await db.insert(s.externalIdentity).values({ memberId: ids.muster!, provider: 'discord', externalId: dcId, confirmedAt: new Date() })
    try {
      const res = await randomSlot(db, viewer('muster'), r.id, {}, new Date(), () => 0.99)
      expect(['alpha:0', 'alpha:1', 'alpha:2']).toContain(res.key)
      const dms = (await db.select().from(s.outbox).where(eq(s.outbox.kind, 'discord.dm')))
        .filter(o => (o.payload as { discordId?: string }).discordId === dcId)
      expect(dms).toHaveLength(1)
      const text = JSON.stringify(dms[0]!.payload)
      expect(text).toContain('per Zufall')
      expect(text).toContain('Zufälliger Slot')
      expect(text).toContain(`${tag} Zufall`)
      await db.delete(s.outbox).where(inArray(s.outbox.id, dms.map(o => o.id)))
    }
    finally {
      await db.delete(s.externalIdentity).where(eq(s.externalIdentity.externalId, dcId))
    }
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

  it('Begrenzung: neuer Slot über dem Maximum wird abgelehnt, mit „Slotlimits überschreiten“ genehmigungspflichtig (ME-08 ff.)', async () => {
    const limit = await insertId(db.insert(s.slotLimit).values({ scope: 'gruppe', perRole: false, max: 1, note: tag }))
    await db.insert(s.slotLimitRole).values({ limitId: limit, roleId: ids.medic! })
    try {
      const r = await createMission(db, zeus, input({ title: `${tag} Limit` }))
      const groups = await loadSlotList(db, { missionId: r.id })
      groups.find(g => g.key === 'alpha')!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
      await expectError(saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: false, announce: false }), 409, 'Begrenzung')
      // Überschreiten darf auch die Leitung ohne „Alle Missionen verwalten“ (genehmigungspflichtig)
      expect((await previewSlotEdit(db, viewer('zeus', ['mission.create']), r.id, { groups, limitsOverridden: true, announce: false })).needsApproval).toBe(true)
      const ok = await saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: true, announce: false })
      expect(ok.needsApproval).toBe(true)
    }
    finally {
      await db.delete(s.slotLimit).where(eq(s.slotLimit.id, limit))
    }
  })

  it('„Ohne Genehmigung“: jeder Ersteller, einmal genehmigen, danach keine Limit-Genehmigung; Genehmiger direkt', async () => {
    const limit = await insertId(db.insert(s.slotLimit).values({ scope: 'gruppe', perRole: false, max: 1, note: tag }))
    await db.insert(s.slotLimitRole).values({ limitId: limit, roleId: ids.medic! })
    try {
      const two = () => {
        const g = baseGroups()
        g[1]!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
        return g
      }
      // Ersteller ohne „Alle Missionen verwalten“: Überschreiten erlaubt, echter Verstoß wartet auf Genehmigung
      const creator = viewer('zeus', ['mission.create'])
      const r0 = await createMission(db, creator, input({ title: `${tag} Frei 0`, groups: two(), limitsOverridden: true }))
      expect(r0.pending).toBe(true)
      expect((await loadMissionState(db, r0.id))!.m.limitsOverridden).toBe(true)
      // Überschreiten ohne echten Verstoß: sofort veröffentlicht
      const r00 = await createMission(db, creator, input({ title: `${tag} Frei 00`, limitsOverridden: true }))
      expect(r00.pending).toBe(false)
      // „Spezialevent ohne Slotlimits“ erlaubt, aber genehmigungspflichtig
      const r = await createMission(db, creator, input({ title: `${tag} Frei`, groups: two(), limitsOverridden: false, limitsFree: true }))
      expect(r.pending).toBe(true)
      let st = (await loadMissionState(db, r.id))!
      expect([st.m.limitsOverridden, st.m.limitsFree]).toEqual([true, true])
      await approveMission(db, zeus, r.id)
      // Nach der Genehmigung: weiterer Sani ohne neue Genehmigung
      const groups = await loadSlotList(db, { missionId: r.id })
      groups.find(g => g.key === 'alpha')!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
      const ok = await saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: true, announce: false })
      expect(ok.needsApproval).toBe(false)
      st = (await loadMissionState(db, r.id))!
      expect(st.m.status).toBe('published')
      expect(st.m.limitsFree).toBe(true)
      // Genehmiger: sofort veröffentlicht
      const r2 = await createMission(db, zeus, input({ title: `${tag} Frei 2`, groups: two(), limitsOverridden: false, limitsFree: true }))
      expect(r2.pending).toBe(false)
      // Zeus-Modus: Leitung ohne Genehmigungsrecht schaltet es ein → braucht Genehmigung; Genehmiger direkt
      const r3 = await createMission(db, zeus, input({ title: `${tag} Frei 3` }))
      const g3 = await loadSlotList(db, { missionId: r3.id })
      const lead = viewer('zeus', ['mission.create'])
      const pre = await previewSlotEdit(db, lead, r3.id, { groups: g3, limitsOverridden: true, limitsFree: true, announce: false })
      expect(pre.needsApproval).toBe(true)
      // Leitung ohne „Alle Missionen verwalten“ darf überschreiten; ein echter Verstoß braucht dann eine Genehmigung
      const over = await previewSlotEdit(db, lead, r3.id, { groups: g3, limitsOverridden: true, announce: false })
      expect(over.needsApproval).toBe(false)
      const g3v = structuredClone(g3)
      g3v.find(g => g.key === 'alpha')!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }), slot(ids.medic!, { areaId: ids.areaMed! }))
      const overV = await previewSlotEdit(db, lead, r3.id, { groups: g3v, limitsOverridden: true, announce: false })
      expect(overV.needsApproval).toBe(true)
      const self = await saveSlotEdit(db, zeus, r3.id, { groups: g3, limitsOverridden: true, limitsFree: true, announce: false })
      expect(self.needsApproval).toBe(false)
    }
    finally {
      await db.delete(s.slotLimit).where(eq(s.slotLimit.id, limit))
    }
  })

  it('Offduty (WUN-41): Begrenzungen nur als Hinweis, keine Sperre und keine Genehmigung', async () => {
    const limit = await insertId(db.insert(s.slotLimit).values({ scope: 'gruppe', perRole: false, max: 1, note: tag }))
    await db.insert(s.slotLimitRole).values({ limitId: limit, roleId: ids.medic! })
    try {
      const g = baseGroups()
      g[1]!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
      const lead = viewer('zeus', ['mission.create'])
      const r = await createMission(db, lead, input({ title: `${tag} Offduty`, type: 'off_duty', groups: g, limitsOverridden: true, limitsFree: true }))
      expect(r.pending).toBe(false)
      const st = (await loadMissionState(db, r.id))!
      expect([st.m.status, st.m.limitsOverridden, st.m.limitsFree]).toEqual(['published', false, false])
      // Zeus-Modus: weiterer Sani ohne Überschreiten speicherbar, Hinweis statt Fehler
      const groups = await loadSlotList(db, { missionId: r.id })
      groups.find(x => x.key === 'alpha')!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
      const pre = await previewSlotEdit(db, lead, r.id, { groups, limitsOverridden: false, announce: false })
      expect([pre.limitErrors, pre.needsApproval]).toEqual([[], false])
      expect(pre.limitHints.length).toBeGreaterThan(0)
      const ok = await saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: false, announce: false })
      expect(ok.needsApproval).toBe(false)
    }
    finally {
      await db.delete(s.slotLimit).where(eq(s.slotLimit.id, limit))
    }
  })

  it('Kommentar zur Genehmigung: beim Speichern, nachträglich änderbar, nach der Genehmigung weg und im Verlauf', async () => {
    const limit = await insertId(db.insert(s.slotLimit).values({ scope: 'gruppe', perRole: false, max: 1, note: tag }))
    await db.insert(s.slotLimitRole).values({ limitId: limit, roleId: ids.medic! })
    try {
      const r = await createMission(db, zeus, input({ title: `${tag} Kommentar` }))
      const groups = await loadSlotList(db, { missionId: r.id })
      groups.find(g => g.key === 'alpha')!.slots.push(slot(ids.medic!, { areaId: ids.areaMed! }))
      const ok = await saveSlotEdit(db, zeus, r.id, { groups, limitsOverridden: true, announce: false, approvalNote: '  Zweiter Sani für lange Mission  ' })
      expect(ok.needsApproval).toBe(true)
      let page = (await missionPage(db, r.id, { memberId: ids.muster!, permissions: ['mission.approve'] }))!
      expect(page.approval.note).toEqual({ text: 'Zweiter Sani für lange Mission', by: `${tag}-zeus` })
      await expectError(setApprovalNote(db, viewer('muster', ['mission.approve']), r.id, 'fremd'), 403)
      await setApprovalNote(db, zeus, r.id, 'Geändert')
      await approveMission(db, zeus, r.id)
      page = (await missionPage(db, r.id, { memberId: ids.zeus!, permissions: ALL }))!
      expect(page.approval.note).toBeNull()
      expect(page.missionLog.find(l => l.kind === 'approved')!.items).toContain('Kommentar: „Geändert“')
      await expectError(setApprovalNote(db, zeus, r.id, 'zu spät'), 409)
      // Mission anlegen mit Kommentar
      const g = baseGroups()
      g[1]!.slots[0]!.areaId = ids.areaMed!
      const r2 = await createMission(db, zeus, input({ title: `${tag} Kommentar 2`, groups: g, approvalNote: 'Bereich bewusst' }))
      expect(r2.pending).toBe(true)
      expect((await loadMissionState(db, r2.id))!.m.approvalNote).toBe('Bereich bewusst')
    }
    finally {
      await db.delete(s.slotLimit).where(eq(s.slotLimit.id, limit))
    }
  })

  it('Gast per Freitext: belegt den Slot, verdrängt bzw. wird verdrängt, nur die Leitung, Gastname intern', async () => {
    const r = await createMission(db, zeus, input({ title: `${tag} Gast` }))
    await takeSlot(db, viewer('muster'), r.id, 'alpha:0')
    await expectError(zeusGuest(db, viewer('probe', ['mission.create']), r.id, 'alpha:1', 'Gast'), 403)
    await expectError(zeusGuest(db, zeus, r.id, 'alpha:1', '   '), 400)
    await zeusGuest(db, zeus, r.id, 'alpha:1', '  Gast   Eins ')
    // Mitglied auf dem Slot wird durch den Gast ausgetragen
    await zeusGuest(db, zeus, r.id, 'alpha:0', 'Gast Zwei')
    let st = (await loadMissionState(db, r.id))!
    expect(st.guests).toEqual({ 'alpha:0': 'Gast Zwei', 'alpha:1': 'Gast Eins' })
    expect(st.assignment['alpha:0']).toBeUndefined()
    await expectError(takeSlot(db, viewer('muster'), r.id, 'alpha:1'), 409, 'besetzt')
    // Ansicht: Kachel belegt, Gast markiert, fest; Liste zählt den Gast mit
    const page = (await missionPage(db, r.id, { memberId: ids.muster!, permissions: [] }))!
    const tile = page.groups.find(g => g.key === 'alpha')!.slots[1]!
    expect(tile).toMatchObject({ state: 'taken', guest: true, occupant: { id: 0, callsign: 'Gast Eins' }, holder: { chip: 'GAST', fest: true }, action: null })
    expect(page.participants.some(p => p.callsign === 'Gast Eins')).toBe(false)
    const card = (await missionList(db, { memberId: ids.muster!, permissions: [] })).upcoming.find(c => c.id === r.id)!
    expect(card.slots.filled).toBe(3) // Hauptzeus + 2 Gäste
    // Zeus teilt ein Mitglied auf den Gast-Slot ein → Gast weg; Entfernen nimmt den anderen Gast raus
    await zeusAssign(db, zeus, r.id, 'alpha:1', ids.muster!)
    await zeusRemove(db, zeus, r.id, 'alpha:0')
    st = (await loadMissionState(db, r.id))!
    expect(st.guests).toEqual({})
    expect(st.assignment['alpha:1']).toBe(ids.muster)
    const log = (await missionPage(db, r.id, { memberId: ids.zeus!, permissions: ALL }))!.missionLog.map(l => l.text)
    expect(log.some(x => x.includes('Gast „Gast Eins“') && x.includes('eingetragen'))).toBe(true)
    expect(log.some(x => x.includes('Gast „Gast Zwei“') && x.includes('entfernt'))).toBe(true)
  })

  it('Zum Missionsbeginn verteilt der Worker alle „Ja“ ohne Slot, genau einmal (MI-25)', async () => {
    const r = await createMission(db, zeus, input({ title: `${tag} Automatik`, date: future(40) }))
    await setSignup(db, viewer('neu'), r.id, { status: 'yes', comment: '' })
    await setSignup(db, viewer('ersatz'), r.id, { status: 'yes', comment: '' })
    const [m] = await db.select({ startsAt: s.mission.startsAt }).from(s.mission).where(eq(s.mission.id, r.id))
    // vor Beginn passiert nichts
    expect((await autoAssignDue(db, new Date(m!.startsAt.getTime() - 60_000))).some(x => x.missionId === r.id)).toBe(false)
    const at = new Date(m!.startsAt.getTime() + 60_000)
    const run = (await autoAssignDue(db, at, () => 0)).find(x => x.missionId === r.id)
    expect(run).toEqual({ missionId: r.id, placed: 2, left: 0 })
    const st = (await loadMissionState(db, r.id))!
    expect(Object.values(st.assignment)).toEqual(expect.arrayContaining([ids.neu, ids.ersatz]))
    const logs = await db.select().from(s.slotLog).where(and(eq(s.slotLog.missionId, r.id), eq(s.slotLog.action, 'auto')))
    expect(logs).toHaveLength(2)
    expect((await autoAssignDue(db, at)).some(x => x.missionId === r.id)).toBe(false)
    await db.delete(s.auditLog).where(and(eq(s.auditLog.action, 'mission.autoassign'), eq(s.auditLog.entityId, String(r.id))))
  })

  it('Laufende Mission: kein Slotten, Übernehmen oder Austragen; Ja/Später/Nein geht, der Slot bleibt; UPs relativ zum Beginn', async () => {
    const r = await createMission(db, zeus, input({ title: `${tag} Laufend`, date: future(45) }))
    const [m] = await db.select({ startsAt: s.mission.startsAt }).from(s.mission).where(eq(s.mission.id, r.id))
    const start = m!.startsAt
    // Standard: 1st UP 3 Tage, 2nd UP 1 Tag vor Beginn
    const ups = (await loadMissionState(db, r.id))!.ups.map(u => u.getTime())
    expect(ups).toEqual([start.getTime() - 3 * 864e5, start.getTime() - 864e5])
    const before = new Date(start.getTime() - 60_000)
    const during = new Date(start.getTime() + 60_000)
    await takeSlot(db, viewer('probe'), r.id, 'alpha:0', {}, before)
    await setSignup(db, viewer('neu'), r.id, { status: 'yes', comment: '' }, before)
    // Läuft: nichts mehr an Slots
    await expectError(takeSlot(db, viewer('neu'), r.id, 'alpha:1', {}, during), 409, 'Mission läuft')
    await expectError(randomSlot(db, viewer('neu'), r.id, {}, during), 409, 'Mission läuft')
    await expectError(leaveSlot(db, viewer('probe'), r.id, during), 409, 'Austragen ist gesperrt')
    // Nein geht, der Slot bleibt
    await setSignup(db, viewer('probe'), r.id, { status: 'no', comment: '' }, during)
    let st = (await loadMissionState(db, r.id))!
    expect(st.signups.get(ids.probe!)?.status).toBe('no')
    expect(st.assignment['alpha:0']).toBe(ids.probe)
    await setSignup(db, viewer('probe'), r.id, { status: 'later', comment: '' }, during)
    // Leitung: Nein lässt den Slot stehen, Zeus-Modus teilt weiter ein
    await editParticipation(db, zeus, r.id, ids.probe!, { status: 'no', comment: '' }, during)
    expect((await loadMissionState(db, r.id))!.assignment['alpha:0']).toBe(ids.probe)
    await zeusAssign(db, zeus, r.id, 'alpha:1', ids.neu!, { now: during })
    st = (await loadMissionState(db, r.id))!
    expect(st.assignment['alpha:1']).toBe(ids.neu)
    // Ansicht: gesperrt mit Hinweis, kein Austragen am eigenen Slot
    const page = (await missionPage(db, r.id, { memberId: ids.probe!, permissions: [] }, during))!
    expect(page.gate).toMatchObject({ ok: false, why: 'running' })
    expect(page.gate.text).toContain('Mission läuft')
    expect(page.groups.flatMap(g => g.slots).find(x => x.key === 'alpha:0')!.action).toBeNull()
    expect((await missionPage(db, r.id, { memberId: ids.probe!, permissions: [] }, before))!.groups.flatMap(g => g.slots).find(x => x.key === 'alpha:0')!.action).toBe('leave')
  })

  it('Team-Vorlage löschen: Missionen behalten ihre Slots und prüfen künftig gegen „Standard“ (AD-24)', async () => {
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    let [std] = await db.select({ id: s.teamSet.id }).from(s.teamSet).where(and(isNull(s.teamSet.ownerMemberId), eq(s.teamSet.isStandard, true)))
    if (!std) std = { id: await insertId(db.insert(s.teamSet).values({ name: `${tag} Standard`, isStandard: true })) }
    const setId = await insertId(db.insert(s.teamSet).values({ name: `${tag} Wegwerf` }))
    await saveSlotList(db, { teamSetId: setId }, baseGroups())
    const r = await createMission(db, zeus, input({ title: `${tag} Vorlagentest`, teamSetId: setId }))
    await expectError(deleteTeamSet(db, actor, null, std.id), 409, 'Standard')
    await deleteTeamSet(db, actor, null, setId)
    const [m] = await db.select({ src: s.mission.sourceTeamSetId }).from(s.mission).where(eq(s.mission.id, r.id))
    expect(m!.src).toBe(std.id)
    expect((await loadSlotList(db, { missionId: r.id })).flatMap(g => g.slots)).toHaveLength(5)
  })

  it('„Alle Missionen verwalten“ darf fremde Missionen bearbeiten, sonst nur Zeus und Missionsbauer (RE-04)', async () => {
    const m = ids.m1!
    await expectError(zeusAssign(db, viewer('probe', ['mission.create']), m, 'alpha:0', ids.muster!), 403, 'Alle Missionen verwalten')
    await expectError(autoAssign(db, viewer('probe'), m), 403)
    await zeusAssign(db, viewer('probe', ['mission.manage']), m, 'alpha:0', ids.muster!)
    expect((await loadMissionState(db, m))!.assignment['alpha:0']).toBe(ids.muster)
  })

  it('Meine Vorlagen: eigene Team-Vorlagen und Presets sieht und ändert nur ihr Besitzer (AD-07)', async () => {
    const a = { id: ids.muster!, callsign: `${tag}-muster` }
    const b = { id: ids.probe!, callsign: `${tag}-probe` }
    const { id: setId } = await saveTeamSet(db, a, a.id, { name: `${tag} Meine`, groups: baseGroups() })
    const { id: presetId } = await savePresetGroup(db, a, a.id, group('trupp', 'Mein Trupp', [slot(ids.rifle!)], { kind: 'trupp' }))
    const mine = await templateData(db, a.id)
    expect(mine.teamSets.map(t => t.id)).toContain(setId)
    expect(mine.presets.map(p => p.id)).toContain(presetId)
    const other = await templateData(db, b.id)
    expect(other.teamSets.map(t => t.id)).not.toContain(setId)
    expect(other.presets.map(p => p.id)).not.toContain(presetId)
    expect((await templateData(db, null)).teamSets.map(t => t.id)).not.toContain(setId)
    await expectError(deleteTeamSet(db, b, b.id, setId), 404)
    await deleteTeamSet(db, a, a.id, setId)
  })

  it('Vorlagen deaktivieren: bleiben in der Verwaltung, Presets fehlen beim Missionsbau, der Vorschlag bleibt aktiv', async () => {
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    const a = { id: ids.muster!, callsign: `${tag}-muster` }
    const { id: setId } = await saveTeamSet(db, actor, null, { name: `${tag} Abschaltbar`, groups: baseGroups() })
    const { id: presetId } = await savePresetGroup(db, actor, null, group('panzer', 'Panzer', [slot(ids.rifle!)]))
    const { id: ownPresetId } = await savePresetGroup(db, a, a.id, group('heli', 'Heli', [slot(ids.rifle!)]))
    await setTeamSetDisabled(db, actor, null, setId, true)
    await setPresetDisabled(db, actor, null, presetId, true)
    await setPresetDisabled(db, a, a.id, ownPresetId, true)
    // Verwaltung zeigt sie weiter, markiert
    const admin = await templateData(db, null)
    expect(admin.teamSets.find(t => t.id === setId)?.disabled).toBe(true)
    expect(admin.presets.find(p => p.id === presetId)?.disabled).toBe(true)
    expect((await templateData(db, a.id)).presets.find(p => p.id === ownPresetId)?.disabled).toBe(true)
    // Missionsbau: Vorlage als Bezug markiert dabei, Presets gar nicht
    const wiz = await wizardData(db, viewer('muster', ['mission.create', 'slots.own']))
    expect(wiz.teamSets.find(t => t.id === setId)?.disabled).toBe(true)
    expect(wiz.presets.map(p => p.id)).not.toContain(presetId)
    expect(wiz.presets.map(p => p.id)).not.toContain(ownPresetId)
    // Speichern ändert den Schalter nicht
    await savePresetGroup(db, actor, null, { ...group('panzer', 'Panzer 2', [slot(ids.rifle!)]), id: presetId })
    expect((await templateData(db, null)).presets.find(p => p.id === presetId)?.disabled).toBe(true)
    // Fremde dürfen nicht, der Vorschlag lässt sich nicht deaktivieren und wird beim Vorschlagen wieder aktiv
    await expectError(setPresetDisabled(db, viewer('probe'), ids.probe!, ownPresetId, false), 404)
    let [std] = await db.select({ id: s.teamSet.id }).from(s.teamSet).where(and(isNull(s.teamSet.ownerMemberId), eq(s.teamSet.isStandard, true)))
    if (!std) std = { id: await insertId(db.insert(s.teamSet).values({ name: `${tag} Standard`, isStandard: true })) }
    await expectError(setTeamSetDisabled(db, actor, null, std.id, true), 409, 'Vorschlag')
    await setStandardTeamSet(db, actor, setId)
    expect((await templateData(db, null)).teamSets.find(t => t.id === setId)).toMatchObject({ isStandard: true, disabled: false })
    await setStandardTeamSet(db, actor, std.id)
    // Wieder aktivieren
    await setPresetDisabled(db, actor, null, presetId, false)
    expect((await wizardData(db, viewer('muster', ['mission.create']))).presets.map(p => p.id)).toContain(presetId)
    await deleteTeamSet(db, actor, null, setId)
    await db.delete(s.slotGroup).where(inArray(s.slotGroup.id, [presetId, ownPresetId]))
  })

  it('feste Inhaber aus der Vorlage standardmäßig übernehmen, ohne „Feste Slots verwenden“ nicht', async () => {
    const withHolder = () => {
      const g = baseGroups()
      g[1]!.slots[1]!.fixedMemberId = ids.muster!
      return g
    }
    const off = await createMission(db, zeus, input({ title: `${tag} Ohne feste Slots`, groups: withHolder(), useFixedHolders: false }))
    const a = (await loadMissionState(db, off.id))!
    expect(a.groups.flatMap(g => g.slots).some(x => x.fixedMemberId)).toBe(false)
    expect(a.assignment['alpha:1']).toBeUndefined()
    expect(a.assignment['zeus:0']).toBe(ids.zeus)

    const on = await createMission(db, zeus, input({ title: `${tag} Mit festen Slots`, groups: withHolder() }))
    const b = (await loadMissionState(db, on.id))!
    expect(b.groups.find(g => g.key === 'alpha')!.slots[1]!.fixedMemberId).toBe(ids.muster)
    expect(b.assignment['alpha:1']).toBe(ids.muster)
  })

  it('ausgeschaltete Teams werden nicht mit angelegt (BUG-23)', async () => {
    const g = baseGroups()
    g[1]!.mode = 'off'
    const r = await createMission(db, zeus, input({ title: `${tag} Ohne Alpha`, groups: g }))
    const st = (await loadMissionState(db, r.id))!
    expect(st.groups.map(x => x.key)).toEqual(['zeus', 'delta'])
    // Bezug „wenn Alpha voll“ entfällt wie beim Löschen des Teams
    expect(st.groups[1]!.slots[0]!.condition).toEqual({ k: 'full', teams: [] })
  })

  it('Katalog: genutzte Karte lässt sich nicht entfernen (06.3)', async () => {
    const actor = { id: ids.zeus!, callsign: `${tag}-zeus` }
    const { id: mapId } = await addCatalogEntry(db, actor, 'map', `${tag} Karte`, 'wald')
    await createMission(db, zeus, input({ title: `${tag} Kartentest`, mapId }))
    await expectError(removeCatalogEntry(db, actor, 'map', mapId), 409, 'genutzt')
    await expectError(addCatalogEntry(db, actor, 'map', `${tag} Karte`), 409)
  })
})
