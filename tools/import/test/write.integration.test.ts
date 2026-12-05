/**
 * Schreibt den Importplan aus erfundenen Daten in eine echte MySQL 8.4.
 * Achtung: Der Import ersetzt die Historie (Einsätze, Ausbildungen, Freigaben) der Datenbank. Deshalb läuft
 * der Test nur mit IMPORT_TEST_DATABASE_URL (in der CI gesetzt), nie mit der normalen DATABASE_URL.
 */
import { createDb, schema as s } from '@eudef/db'
import { eq, inArray, like } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { buildPlan } from '../src/resolve.ts'
import { readDemo } from '../src/sources/demo.ts'
import { readMemberList } from '../src/sources/member-list.ts'
import { ORG_IMPORT_LOG, verifyPermissions, writeOrg } from '../src/org.ts'
import type { DemoOrgData } from '../src/sources/demo-data.ts'
import { REMARK_PREFIX, RULE_ADMIN_ACTION, UNLOCK_LOG_ACTION, writePlan } from '../src/write.ts'
import { ALIASES, buildMemberList, DEMO_HTML, roundTrip } from './fixture.ts'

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
})
