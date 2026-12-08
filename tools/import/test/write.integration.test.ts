/**
 * Schreibt den Importplan aus erfundenen Daten in eine echte MySQL 8.4.
 * Achtung: Der Import ersetzt die Historie (Einsätze, Ausbildungen, Freigaben) der Datenbank. Deshalb läuft
 * der Test nur mit IMPORT_TEST_DATABASE_URL (in der CI gesetzt), nie mit der normalen DATABASE_URL.
 */
import { createDb, schema as s } from '@eudef/db'
import { and, eq, inArray, isNotNull, isNull, like } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { buildPlan } from '../src/resolve.ts'
import { readDemo } from '../src/sources/demo.ts'
import { readMemberList } from '../src/sources/member-list.ts'
import { readPersonnelFiles } from '../src/sources/personnel-files.ts'
import { readWeeklySheets } from '../src/sources/weekly-sheets.ts'
import { ORG_IMPORT_LOG, verifyPermissions, writeOrg } from '../src/org.ts'
import type { DemoOrgData } from '../src/sources/demo-data.ts'
import { AREA_ADMIN_ACTION, REMARK_PREFIX, ROLE_RENAME_ACTION, RULE_ADMIN_ACTION, UNLOCK_LOG_ACTION, writePlan } from '../src/write.ts'
import { ALIASES, buildMemberList, buildPersonnelFiles, buildWeeklySheets, DEMO_HTML, roundTrip } from './fixture.ts'

const url = process.env.IMPORT_TEST_DATABASE_URL

describe.skipIf(!url)('Import in MySQL', async () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 2 })
  const plan = buildPlan(readDemo(DEMO_HTML), readMemberList(await roundTrip(buildMemberList())), ALIASES)
  const callsigns = plan.members.map(m => m.callsign)

  afterAll(async () => {
    await db.delete(s.operation)
    await db.delete(s.trainingBooking)
    await db.delete(s.importAlias)
    await db.delete(s.auditLog).where(eq(s.auditLog.action, UNLOCK_LOG_ACTION))
    await db.delete(s.auditLog).where(eq(s.auditLog.action, RULE_ADMIN_ACTION))
    await db.delete(s.auditLog).where(eq(s.auditLog.action, AREA_ADMIN_ACTION))
    await db.delete(s.auditLog).where(eq(s.auditLog.action, ROLE_RENAME_ACTION))
    await db.delete(s.grantLog).where(eq(s.grantLog.text, ORG_IMPORT_LOG))
    await db.delete(s.grantLog).where(eq(s.grantLog.text, 'ImportTest: Änderung im Portal'))
    const ids = (await members()).map(m => m.id)
    if (ids.length) await db.delete(s.permissionGrant).where(inArray(s.permissionGrant.memberId, ids))
    await db.delete(s.member).where(inArray(s.member.callsign, callsigns))
    const posts = await db.select({ id: s.post.id }).from(s.post).where(like(s.post.name, '%ImportTest%'))
    if (posts.length) {
      await db.delete(s.permissionGrant).where(inArray(s.permissionGrant.postId, posts.map(p => p.id)))
      await db.delete(s.post).where(inArray(s.post.id, posts.map(p => p.id)))
    }
    await db.delete(s.orgUnit).where(eq(s.orgUnit.name, 'ImportTest-OE'))
    await db.delete(s.orgDepartment).where(like(s.orgDepartment.name, 'ImportTest%'))
    await db.delete(s.onboardingStep).where(like(s.onboardingStep.text, 'ImportTest%'))
    await pool.end()
  })

  const members = () => db.select().from(s.member).where(inArray(s.member.callsign, callsigns))
  const memberList = readMemberList(await roundTrip(buildMemberList()))
  const historyPlan = buildPlan(readDemo(DEMO_HTML), memberList, ALIASES, {
    personnelFiles: readPersonnelFiles(await roundTrip(buildPersonnelFiles())),
    weeklySheets: readWeeklySheets(await roundTrip(buildWeeklySheets())),
  })
  const imported = () => db.select().from(s.recordEntry).where(isNotNull(s.recordEntry.importRef))

  it('schreibt Stammdaten, Mitglieder und Historie', async () => {
    const result = await writePlan(db, plan)
    expect(result).toMatchObject({ Mitglieder: 3, Einsätze: 2, Teilnahmen: 4, Ausbildungen: 1, Slotfreigaben: 6, Regeln: 2 })

    const rows = await members()
    expect(rows.map(m => m.callsign).sort()).toEqual(['Alpha', 'Bravo', 'Charlie'])
    const bravo = rows.find(m => m.callsign === 'Bravo')!
    const [rank] = await db.select({ name: s.rank.name, track: s.rankTrack.code }).from(s.rank).innerJoin(s.rankTrack, eq(s.rank.trackId, s.rankTrack.id)).where(eq(s.rank.id, bravo.rankId!))
    expect(rank).toEqual({ name: 'Unteroffizier', track: 'T' })
    expect(bravo.lastPromotionOn).toBe('2024-06-01')

    const parts = await db.select().from(s.participation)
    expect(parts).toHaveLength(4)
    expect(parts.filter(p => p.memberId == null).map(p => p.displayName)).toEqual(['Ehemaliges Mitglied'])

    const unlocks = await db.select().from(s.unlock)
    expect(unlocks.filter(u => u.source === 'NE').map(u => u.level)).toEqual(['N'])

    const rules = await db.select({ ifLevels: s.unlockRule.ifLevels, thenLevel: s.unlockRule.thenLevel, target: s.role.slug })
      .from(s.unlockRule).innerJoin(s.unlockRuleTarget, eq(s.unlockRuleTarget.ruleId, s.unlockRule.id)).innerJoin(s.role, eq(s.role.id, s.unlockRuleTarget.roleId))
    expect(rules).toEqual([{ ifLevels: '2', thenLevel: '1', target: 'schutze' }, { ifLevels: 'X', thenLevel: '1', target: 'kompaniefuhrung' }])

    const notes = await db.select().from(s.note).where(like(s.note.text, `${REMARK_PREFIX}%`))
    expect(notes.map(n => n.text)).toEqual([`${REMARK_PREFIX}Erfundene Bemerkung`])

    const credits = await db.select().from(s.trainingCredit)
    expect(credits).toHaveLength(2)
  })

  it('ist wiederholbar: gleiche Mitglieds-IDs, keine doppelten Einträge', async () => {
    const before = await members()
    await writePlan(db, plan)
    const after = await members()
    expect(after.map(m => [m.callsign, m.id]).sort()).toEqual(before.map(m => [m.callsign, m.id]).sort())
    expect(await db.select().from(s.operation)).toHaveLength(2)
    expect(await db.select().from(s.note).where(like(s.note.text, `${REMARK_PREFIX}%`))).toHaveLength(1)
    expect(await db.select().from(s.auditLog).where(eq(s.auditLog.action, UNLOCK_LOG_ACTION))).toHaveLength(1)
  })

  it('bedingte Freigaben, die im Portal (06.2) gepflegt wurden, bleiben ohne --force-rules erhalten', async () => {
    const [actor] = await members()
    await db.delete(s.unlockRule)
    await db.insert(s.auditLog).values({ actorId: actor!.id, action: RULE_ADMIN_ACTION, entity: 'unlock_rule', data: { count: 0 } })
    const kept = await writePlan(db, plan)
    expect(Object.keys(kept).some(k => k.startsWith('Regeln (im Portal geändert'))).toBe(true)
    expect(await db.select().from(s.unlockRule)).toHaveLength(0)
    const forced = await writePlan(db, plan, { forceRules: true })
    expect(forced.Regeln).toBe(2)
    expect(await db.select().from(s.unlockRule)).toHaveLength(2)
    await db.delete(s.auditLog).where(eq(s.auditLog.action, RULE_ADMIN_ACTION))
  })

  it('im Portal (06.2) umbenannte Rolle behält ihren Namen, andere Rollen bekommen den Namen aus dem Import', async () => {
    await writePlan(db, plan)
    const [first, second] = plan.master.roles
    const bySlug = async (slug: string) => (await db.select().from(s.role).where(eq(s.role.slug, slug)))[0]!
    const a = await bySlug(first!.slug)
    const b = await bySlug(second!.slug)
    const [actor] = await members()
    await db.update(s.role).set({ name: 'Umbenannt im Portal' }).where(eq(s.role.id, a.id))
    await db.update(s.role).set({ name: 'Ohne Protokoll' }).where(eq(s.role.id, b.id))
    await db.insert(s.auditLog).values({ actorId: actor!.id, action: ROLE_RENAME_ACTION, entity: 'role', entityId: String(a.id), data: {} })
    await writePlan(db, plan)
    expect((await bySlug(first!.slug))).toMatchObject({ id: a.id, name: 'Umbenannt im Portal' })
    expect((await bySlug(second!.slug)).name).toBe(second!.name)
    await db.delete(s.auditLog).where(eq(s.auditLog.action, ROLE_RENAME_ACTION))
    await writePlan(db, plan)
    expect((await bySlug(first!.slug)).name).toBe(first!.name)
  })

  it('Rolle, die im Portal (06.2) für alle gesperrt ist, bekommt keine Einzelverbote; Freigaben bleiben Ausnahmen', async () => {
    const ban = plan.unlocks.find(u => u.level === 'N')!
    const [role] = await db.select().from(s.role).where(eq(s.role.slug, ban.roleSlug))
    await db.update(s.role).set({ lockedAll: true }).where(eq(s.role.id, role!.id))
    try {
      const res = await writePlan(db, plan)
      const expected = plan.unlocks.filter(u => u.roleSlug === ban.roleSlug && u.level !== 'N').length
      const rows = await db.select().from(s.unlock).where(eq(s.unlock.roleId, role!.id))
      expect(rows.map(r => r.level).filter(l => l === 'N')).toEqual([])
      expect(rows).toHaveLength(expected)
      expect(res['Einzelverbote übersprungen (Rolle für alle gesperrt)']).toBe(plan.unlocks.filter(u => u.roleSlug === ban.roleSlug && u.level === 'N').length)
    }
    finally {
      await db.update(s.role).set({ lockedAll: false }).where(eq(s.role.id, role!.id))
    }
  })

  it('Weitergaben kommen aus der Mitgliederliste; im Portal (06.2) gepflegte bleiben ohne --force-areas erhalten', async () => {
    const transfers = async () => (await db.select({ from: s.area.code, factor: s.areaTransfer.factor }).from(s.areaTransfer)
      .innerJoin(s.area, eq(s.area.id, s.areaTransfer.fromAreaId))).map(t => [t.from, t.factor]).sort()
    await writePlan(db, plan)
    expect(await transfers()).toEqual([['MSupp', 0.1], ['San', 1]])
    const [actor] = await members()
    const msupp = (await db.select().from(s.area).where(eq(s.area.code, 'MSupp')))[0]!
    await db.update(s.areaTransfer).set({ factor: 0.5 }).where(eq(s.areaTransfer.fromAreaId, msupp.id))
    await db.insert(s.auditLog).values({ actorId: actor!.id, action: AREA_ADMIN_ACTION, entity: 'area', data: {} })
    const kept = await writePlan(db, plan)
    expect(Object.keys(kept).some(k => k.startsWith('Weitergaben (im Portal geändert'))).toBe(true)
    expect(await transfers()).toEqual([['MSupp', 0.5], ['San', 1]])
    const forced = await writePlan(db, plan, { forceAreas: true })
    expect(forced.Weitergaben).toBe(2)
    expect(await transfers()).toEqual([['MSupp', 0.1], ['San', 1]])
    await db.delete(s.auditLog).where(eq(s.auditLog.action, AREA_ADMIN_ACTION))
  })

  it('schreibt Organisation und Rechte aus dem Demo-Datenbestand; wirksame Rechte stimmen mit der Demo überein', async () => {
    await db.insert(s.orgUnit).values({ kind: 'oe', name: 'ImportTest-OE' })
    const careerOf = Object.fromEntries((await db.select({ callsign: s.member.callsign, career: s.career.name }).from(s.member)
      .leftJoin(s.career, eq(s.career.id, s.member.careerId)).where(inArray(s.member.callsign, callsigns))).map(r => [r.callsign, r.career ?? '']))
    const org: DemoOrgData = {
      posts: [
        { name: 'ImportTest Führer', sort: 0, minRank: 'Unteroffizier', careers: ['Truppführung'] },
        { name: 'Leiter ImportTest-OE', sort: 1, minRank: null, careers: [] },
      ],
      departments: [
        { kind: 'command', code: 'KDT', staffCode: '', name: 'ImportTest Führung', echelon: 'I', posts: [{ post: 'ImportTest Führer', title: 'Fhr', target: 2 }], sections: [] },
        { kind: 'staff', code: 'B1', staffCode: 'S1', name: 'ImportTest Innendienst', echelon: null, posts: [], sections: [{ name: 'Bereich Test', posts: [{ post: 'Gibt es nicht', title: '', target: 1 }] }] },
      ],
      orgUnitLeads: [{ name: 'ImportTest-OE', leadPost: 'Leiter ImportTest-OE' }],
      grants: {
        careers: { [careerOf.Alpha!]: ['mission.create'] },
        posts: { 'Leiter ImportTest-OE': ['person.leave', 'person.notes'] },
        members: { Bravo: ['feedback.view'] },
      },
      superusers: ['Charlie'],
      memberPosts: { Alpha: ['Leiter ImportTest-OE'], Bravo: ['ImportTest Führer'], Charlie: [] },
      memberCareers: careerOf,
      onboardingSteps: ['ImportTest Modset installiert', 'ImportTest Techcheck'],
      leaves: [{ name: 'Alpha', fromOn: null, toOn: null, reason: 'ImportTest Urlaub' }],
    }
    const result = await writeOrg(db, org, { force: true })
    expect(result.counts).toMatchObject({ 'Urlaub (neu)': 1, 'Dienstposten': 2, 'Dienstposten-Zuordnungen': 2, 'Superuser': 1, 'Aufnahme-Punkte': 2 })
    expect(result.warnings).toContain('Organigramm: Dienstposten „Gibt es nicht“ unbekannt.')

    const [unit] = await db.select({ lead: s.post.name }).from(s.orgUnit).innerJoin(s.post, eq(s.post.id, s.orgUnit.leadPostId)).where(eq(s.orgUnit.name, 'ImportTest-OE'))
    expect(unit!.lead).toBe('Leiter ImportTest-OE')
    const [slot] = await db.select({ title: s.orgPostSlot.title, target: s.orgPostSlot.target }).from(s.orgPostSlot)
      .innerJoin(s.post, eq(s.post.id, s.orgPostSlot.postId)).where(eq(s.post.name, 'ImportTest Führer'))
    expect(slot).toEqual({ title: 'Fhr', target: 2 })
    expect((await db.select().from(s.member).where(eq(s.member.isSuperuser, true))).map(m => m.callsign)).toEqual(['Charlie'])

    const check = await verifyPermissions(db, org)
    expect(check.compared).toBe(3)
    expect(check.diffs).toEqual([])

    // Wiederholbar (kein doppelter Urlaub); Änderungen im Portal schützen vor dem Überschreiben
    expect((await writeOrg(db, org, { force: true })).counts['Urlaub (neu)']).toBe(0)
    const [charlie] = await members().then(r => r.filter(m => m.callsign === 'Charlie'))
    await db.insert(s.grantLog).values({ actorId: charlie!.id, text: 'ImportTest: Änderung im Portal' })
    await expect(writeOrg(db, org)).rejects.toThrow('--force-org')
    await db.update(s.member).set({ isSuperuser: false }).where(eq(s.member.id, charlie!.id))
  })

  it('schreibt Dienstakten und Wochenblätter: Uhrzeit, Missionsbauer, AAR-Besetzung, Rückmeldungen', async () => {
    const result = await writePlan(db, historyPlan)
    expect(result).toMatchObject({ 'Akteneinträge': 9, 'Wochenblätter (AAR)': 2 })
    const recs = await imported()
    expect(recs).toHaveLength(9)
    const byCallsign = new Map((await members()).map(m => [m.callsign, m]))
    expect(new Set(recs.map(r => r.memberId))).toEqual(new Set([byCallsign.get('Alpha')!.id]))
    expect(recs.find(r => r.importRef === 'Personalakten 2.0!01!A2')).toMatchObject({ kind: 'EINTRITT', byId: byCallsign.get('Bravo')!.id, byName: 'Bravo' })
    expect(byCallsign.get('Alpha')).toMatchObject({ joinedOn: '2023-01-01', lastPromotionOn: '2024-06-15' })

    const ops = await db.select().from(s.operation).orderBy(s.operation.eventNo)
    expect(ops.map(o => [o.title, o.startsAt?.toISOString() ?? null, o.builderId, o.builderName])).toEqual([
      ['Operation Alt', '2024-12-28T18:00:00.000Z', null, 'Standardmission'],
      ['Operation Neu', '2025-01-10T18:00:00.000Z', byCallsign.get('Bravo')!.id, ''],
    ])
    const aars = await db.select().from(s.aar)
    expect(aars.map(a => [a.status, a.notes])).toEqual([['final', null], ['final', ['Erfundene Beförderung: Bravo -> Uffz.']]])
    const slots = await db.select().from(s.aarSlot).where(eq(s.aarSlot.aarId, aars[1]!.id)).orderBy(s.aarSlot.sort)
    expect(slots.map(x => [x.groupName, x.roleName, x.memberId, x.displayName, x.noShow, x.buddyTeam])).toEqual([
      ['Zeus und Zivis', 'Hauptzeus', byCallsign.get('Alpha')!.id, '', false, null],
      ['Zeus und Zivis', 'Reporter', null, '>20 Spieler', false, null],
      ['Alpha', 'Sanitäter', byCallsign.get('Bravo')!.id, '', false, 1],
      ['Alpha', 'Schütze', byCallsign.get('Charlie')!.id, '', true, 1],
      ['Alpha', 'Schütze', null, 'Ehemaliges Mitglied', true, 2],
      ['Alpha', 'Schütze', null, '', false, 2],
      ['Alpha', 'Fallschirmjäger', null, 'Bravo', false, null],
    ])
    expect(slots[2]!.areaId).not.toBeNull()
    // Kennzeichen U → unentschuldigt (E → entschuldigt): bei Mitgliedern nur als Fehlen in der Akte, bei Ehemaligen am Slot
    expect(slots.map(x => x.absence)).toEqual([null, null, null, null, 'excused', null, null])
    const abs = await db.select().from(s.absence).where(eq(s.absence.aarId, aars[1]!.id))
    expect(abs.map(a => [a.memberId, a.status, a.kind, a.roleLabel])).toEqual([[byCallsign.get('Charlie')!.id, 'unexcused', 'slot', 'Schütze']])
    expect(result).toMatchObject({ 'Fehlen (E/U)': 1 })
    const signups = await db.select().from(s.operationSignup).where(eq(s.operationSignup.operationId, ops[1]!.id))
    expect(signups.map(x => [x.memberId, x.status, x.comment]).sort()).toEqual([
      [byCallsign.get('Alpha')!.id, 'yes', ''],
      [byCallsign.get('Bravo')!.id, 'no', 'Abgemeldet: Erfundener Grund'],
      [byCallsign.get('Charlie')!.id, 'leave', ''],
    ].sort())
  })

  it('lässt Akteneinträge und Mitgliedsdaten aus dem Portal stehen', async () => {
    const byCallsign = new Map((await members()).map(m => [m.callsign, m]))
    const alpha = byCallsign.get('Alpha')!
    // Im Portal: Beförderung mit neuem Stichtag, Korrektur eines importierten Eintrags
    await db.update(s.member).set({ lastPromotionOn: '2025-02-01', joinedOn: '2019-12-31' }).where(eq(s.member.id, alpha.id))
    await db.insert(s.recordEntry).values({ memberId: alpha.id, date: '2025-02-01', kind: 'BEFÖRDERUNG', text: 'ImportTest: Beförderung im Portal', byId: alpha.id, byName: 'Alpha' })
    const [entry] = await db.select().from(s.recordEntry).where(eq(s.recordEntry.importRef, 'Personalakten 2.0!01!A3'))
    await db.update(s.recordEntry).set({ text: 'ImportTest: korrigiert' }).where(eq(s.recordEntry.id, entry!.id))
    await db.insert(s.recordFix).values({ memberId: alpha.id, recordEntryId: entry!.id, text: 'ImportTest: Korrektur', byId: alpha.id })

    const result = await writePlan(db, historyPlan)
    expect(Object.keys(result).some(k => k.startsWith('Mitglieder mit Portal-Änderungen'))).toBe(true)
    expect(result['Akteneinträge mit Korrektur im Portal (behalten)']).toBe(1)
    const [after] = await db.select().from(s.member).where(eq(s.member.id, alpha.id))
    expect(after).toMatchObject({ lastPromotionOn: '2025-02-01', joinedOn: '2019-12-31' })
    expect(await imported()).toHaveLength(9)
    const [kept] = await db.select().from(s.recordEntry).where(eq(s.recordEntry.importRef, 'Personalakten 2.0!01!A3'))
    expect(kept).toMatchObject({ id: entry!.id, text: 'ImportTest: korrigiert' })
    expect(await db.select().from(s.recordEntry).where(and(isNull(s.recordEntry.importRef), eq(s.recordEntry.memberId, alpha.id)))).toHaveLength(1)

    await writePlan(db, historyPlan, { forceMembers: true })
    const [forced] = await db.select().from(s.member).where(eq(s.member.id, alpha.id))
    expect(forced).toMatchObject({ lastPromotionOn: '2024-06-15', joinedOn: '2023-01-01' })
    await db.delete(s.recordFix).where(eq(s.recordFix.memberId, alpha.id))
    await db.delete(s.recordEntry).where(and(isNull(s.recordEntry.importRef), eq(s.recordEntry.memberId, alpha.id)))
  })

  it('bricht ab, sobald ein AAR im Portal bearbeitet wurde', async () => {
    const [alpha] = await members()
    const [aar] = await db.select().from(s.aar)
    await db.update(s.aar).set({ authorId: alpha!.id }).where(eq(s.aar.id, aar!.id))
    await expect(writePlan(db, historyPlan)).rejects.toThrow('AARs')
    await db.update(s.aar).set({ authorId: null }).where(eq(s.aar.id, aar!.id))
  })
})
