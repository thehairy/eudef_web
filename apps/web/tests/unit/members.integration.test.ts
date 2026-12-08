/**
 * Mitglieder, Dossier, Rechte und Organisation (Phase 4) gegen eine echte MySQL. Ohne DATABASE_URL übersprungen.
 * Nur erfundene Daten mit Lauf-Präfix. Stammdaten mit festen Namen (Anwärter, Mannschaft, Schütze) werden
 * angelegt, falls sie fehlen, und bleiben stehen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, like, or, schema as s } from '@eudef/db'
import { loadDossier } from '../../server/lib/dossier.ts'
import {
  type Actor, createCandidate, decideClaim, decideLeave, endLeave, linkDiscord, recordTechcheck, requestLeave, ServiceError, setOnboardingStep, setUnlock,
  setUnlocks, TAKEOVER_RANK_KEY, takeOver, unlinkDiscord, updateAssignment,
} from '../../server/lib/member-admin.ts'
import { applyOrgAction, orgAdminData } from '../../server/lib/org-admin.ts'
import { orgChart, orgUnitTiles } from '../../server/lib/org-chart.ts'
import { loadPerson, memberList } from '../../server/lib/people.ts'
import { rightsData, setGrant, setPermissionText, setSuperuser } from '../../server/lib/rights.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Mitglieder & Organisation gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `m${Date.now().toString(36)}`
  const base = BigInt(Date.now()) * 10000n + 5000n
  const did = (n: number) => String(base + BigInt(n))
  const ids: Record<string, number> = {}
  const created: { members: number[], posts: number[], units: number[], steps: number[], departments: number[] } = { members: [], posts: [], units: [], steps: [], departments: [] }
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  let actor: Actor
  let takeoverBefore: unknown

  /** Datensatz holen oder anlegen; parallel laufende Tests dürfen denselben Namen anlegen */
  async function ensure(find: () => Promise<{ id: number }[]>, create: () => Promise<unknown>): Promise<number> {
    const hit = (await find())[0]
    if (hit) return hit.id
    try {
      await create()
    }
    catch { /* gleichzeitig angelegt */ }
    return (await find())[0]!.id
  }

  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
    return e as ServiceError
  }

  beforeAll(async () => {
    const career = (name: string) => ensure(() => db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, name)), () => db.insert(s.career).values({ name, sort: 50 }))
    ids.candidateCareer = await career('Anwärter')
    ids.mainCareer = await career('Mannschaft')
    ids.leadCareer = await career(`${tag} Zugführung`)
    const group = await ensure(() => db.select({ id: s.rankGroup.id }).from(s.rankGroup).where(eq(s.rankGroup.key, 'itest')), () => db.insert(s.rankGroup).values({ key: 'itest', name: 'Test-Gruppe', color: '#888888' }))
    const track = await ensure(() => db.select({ id: s.rankTrack.id }).from(s.rankTrack).where(eq(s.rankTrack.careerId, ids.mainCareer!)), () => db.insert(s.rankTrack).values({ code: `T${tag.slice(-3)}`, name: 'Test-Mannschaft', careerId: ids.mainCareer! }))
    ids.schuetze = await ensure(() => db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, track), eq(s.rank.name, 'Schütze'))), () => db.insert(s.rank).values({ trackId: track, groupId: group, name: 'Schütze', sort: 0 }))
    ids.jaeger = await ensure(() => db.select({ id: s.rank.id }).from(s.rank).where(and(eq(s.rank.trackId, track), eq(s.rank.name, 'Jäger'))), () => db.insert(s.rank).values({ trackId: track, groupId: group, name: 'Jäger', sort: 1 }))
    /* Eingestellten Übernahme-Rang der lokalen DB merken und für die Tests auf den Standard (Jäger) setzen */
    const [tk] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, TAKEOVER_RANK_KEY))
    takeoverBefore = tk?.value
    await db.delete(s.setting).where(eq(s.setting.key, TAKEOVER_RANK_KEY))
    ids.highRank = await insertId(db.insert(s.rank).values({ trackId: track, groupId: group, name: `${tag} Oberst`, sort: 90 }))

    ids.unassigned = await ensure(() => db.select({ id: s.orgUnit.id }).from(s.orgUnit).where(eq(s.orgUnit.kind, 'unassigned')), () => db.insert(s.orgUnit).values({ kind: 'unassigned', name: 'Ohne Zuordnung', sort: 99 }))
    ids.unit = await insertId(db.insert(s.orgUnit).values({ kind: 'oe', name: `${tag} 7. Organisationseinheit`, color: '#3366AA' }))
    created.units.push(ids.unit)

    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, careerId: ids.mainCareer, rankId: ids.schuetze }))
    ids.plain = await insertId(db.insert(s.member).values({ callsign: `${tag}-Plain`, careerId: ids.mainCareer, rankId: ids.schuetze, orgUnitId: ids.unit, lastActiveOn: '2026-11-30' }))
    created.members.push(ids.admin, ids.plain)
    actor = { id: ids.admin, callsign: `${tag}-Admin` }

    ids.post = await insertId(db.insert(s.post).values({ name: `${tag} Zugführer`, minRankId: ids.highRank }))
    created.posts.push(ids.post)
    await db.insert(s.postCareer).values({ postId: ids.post, careerId: ids.leadCareer })

    const area = await ensure(() => db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'ITEST')), () => db.insert(s.area).values({ code: 'ITEST', name: 'Test-Bereich', color: '#888888' }))
    ids.role = await ensure(() => db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'itest-sani')), () => db.insert(s.role).values({ name: 'Test-Sanitäter', slug: 'itest-sani', areaId: area }))
  })

  afterAll(async () => {
    await db.delete(s.setting).where(eq(s.setting.key, TAKEOVER_RANK_KEY))
    if (takeoverBefore !== undefined) await db.insert(s.setting).values({ key: TAKEOVER_RANK_KEY, value: takeoverBefore })
    const people = await db.select({ id: s.member.id }).from(s.member).where(like(s.member.callsign, `${tag}%`))
    const memberIds = [...new Set([...created.members, ...people.map(p => p.id)])]
    await db.delete(s.auditLog).where(or(inArray(s.auditLog.actorId, memberIds), and(eq(s.auditLog.entity, 'member'), inArray(s.auditLog.entityId, memberIds.map(String)))))
    await db.delete(s.grantLog).where(inArray(s.grantLog.actorId, memberIds))
    await db.delete(s.discordClaim).where(like(s.discordClaim.requestedCallsign, `${tag}%`))
    await db.delete(s.permissionGrant).where(or(inArray(s.permissionGrant.memberId, memberIds), inArray(s.permissionGrant.careerId, [ids.leadCareer!])))
    const posts = await db.select({ id: s.post.id }).from(s.post).where(like(s.post.name, `%${tag}%`))
    const postIds = [...new Set([...created.posts, ...posts.map(p => p.id)])]
    if (postIds.length) await db.delete(s.permissionGrant).where(inArray(s.permissionGrant.postId, postIds))
    await db.delete(s.member).where(inArray(s.member.id, memberIds))
    if (postIds.length) await db.delete(s.post).where(inArray(s.post.id, postIds))
    await db.delete(s.orgUnit).where(like(s.orgUnit.name, `%${tag}%`))
    if (created.steps.length) await db.delete(s.onboardingStep).where(inArray(s.onboardingStep.id, created.steps))
    await db.delete(s.orgDepartment).where(like(s.orgDepartment.name, `%${tag}%`))
    await db.delete(s.rank).where(eq(s.rank.id, ids.highRank!))
    await db.delete(s.career).where(eq(s.career.id, ids.leadCareer!))
    await pool.end()
  })

  it('nimmt Anwärter mit Rang Schütze auf, ohne OE in „Ohne Zuordnung“, Eintritt in der Akte (MG-04)', async () => {
    ids.candidate = await createCandidate(db, actor, { callsign: `${tag}-Neu`, discord: did(1), recruitedBy: 'Muster', joinedOn: '2026-12-01' })
    const p = await loadPerson(db, ids.candidate, { today: '2026-12-04' })
    expect(p).toMatchObject({ career: 'Anwärter', rankId: ids.schuetze, orgUnitId: ids.unassigned, joinedOn: '2026-12-01', status: 'Anwärter' })
    const records = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, ids.candidate))
    expect(records.map(r => [r.kind, r.date, r.byName])).toEqual([['EINTRITT', '2026-12-01', `${tag}-Admin`]])
    expect(records[0]!.text).toContain('geworben von Muster')
    const [link] = await db.select().from(s.externalIdentity).where(eq(s.externalIdentity.memberId, ids.candidate))
    expect(link).toMatchObject({ externalId: did(1), confirmedAt: null })

    await expectError(createCandidate(db, actor, { callsign: `${tag}-NEU` }), 409, 'schon vergeben')
    // Discord-Name statt ID: kein Login-Link, nur gemerkt
    const other = await createCandidate(db, actor, { callsign: `${tag}-Neu2`, discord: 'neu2#0001' })
    const [ob] = await db.select().from(s.onboarding).where(eq(s.onboarding.memberId, other))
    expect(ob!.discordName).toBe('neu2#0001')
  })

  it('übernimmt erst nach der vollständigen Checkliste in die Mannschaft (MG-08, MG-09)', async () => {
    const step = await insertId(db.insert(s.onboardingStep).values({ text: `${tag} Techcheck` }))
    created.steps.push(step)
    await expectError(takeOver(db, actor, ids.candidate!), 409, 'Checkliste')
    const steps = await db.select({ id: s.onboardingStep.id }).from(s.onboardingStep)
    for (const st of steps) await setOnboardingStep(db, actor, ids.candidate!, st.id, true)
    await setOnboardingStep(db, actor, ids.candidate!, step, true) // doppelt abhaken schadet nicht
    await takeOver(db, actor, ids.candidate!)
    const p = await loadPerson(db, ids.candidate!)
    expect(p).toMatchObject({ career: 'Mannschaft', rankId: ids.jaeger })
    const [rec] = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.candidate!), eq(s.recordEntry.kind, 'LAUFBAHN')))
    expect(rec!.text).toContain('In die Mannschaft übernommen')
    expect(rec!.text).toContain('Rang Jäger')
    await expectError(takeOver(db, actor, ids.candidate!), 409, 'Nur Anwärter')
    await expectError(setOnboardingStep(db, actor, ids.candidate!, step, false), 409)
  })

  it('Techcheck: interne Notiz im Aufbau der Discord-Notiz, Aufnahme-Punkt und „Geworben von“ nur auf Wunsch', async () => {
    const step = await insertId(db.insert(s.onboardingStep).values({ text: `${tag} Techcheck` }))
    created.steps.push(step)
    const id = await createCandidate(db, actor, { callsign: `${tag}-Tech`, joinedOn: '2026-12-01' })
    const input = {
      day: '2026-12-05', birthYear: 2004, foundVia: 'Muster', experience: 'Wenig' as const, armaHours: null,
      mods: { ace: false, kat: false, acre: true }, checks: { teamspeak: true, microphone: false }, dlcs: ['Testland'], previousUnits: '', remark: 'Headset tauschen',
      result: 'passed' as const,
    }
    // Ohne „Anwärter aufnehmen“ keine Änderung an der Aufnahme
    await expectError(recordTechcheck(db, actor, id, input, { completeStep: true, takeRecruiter: false, canOnboard: false }), 403)
    await expectError(recordTechcheck(db, actor, id, { ...input, birthYear: 1800 }, { completeStep: false, takeRecruiter: false, canOnboard: true }), 400, 'Geburtsjahr')

    const r = await recordTechcheck(db, actor, id, input, { completeStep: true, takeRecruiter: true, canOnboard: true })
    expect(r).toMatchObject({ stepDone: true, recruiterSet: true })
    expect(r.text).toBe([
      `Techcheck: ${tag}-Tech`, '05.12.2026', 'GB: 2004 (ca. 22 J.)', 'gefunden über: Muster', 'Arma 3 Erfahrung: Wenig',
      'ACE: nein', 'KAT: nein', 'ACRE: ja', 'Technik: TeamSpeak ok, Mikrofon Problem', 'DLCs: Testland', 'Ergebnis: bestanden', 'Bemerkung: Headset tauschen',
    ].join('\n'))
    const notes = await db.select().from(s.note).where(eq(s.note.memberId, id))
    expect(notes.map(n => [n.text, n.byId])).toEqual([[r.text, ids.admin]])
    const done = await db.select({ text: s.onboardingStep.text, doneOn: s.onboardingProgress.doneOn }).from(s.onboardingProgress)
      .innerJoin(s.onboardingStep, eq(s.onboardingStep.id, s.onboardingProgress.stepId)).where(eq(s.onboardingProgress.memberId, id))
    expect(done).toHaveLength(1)
    expect(done[0]).toMatchObject({ doneOn: '2026-12-05' })
    expect(done[0]!.text).toMatch(/techcheck/i)
    const [ob] = await db.select().from(s.onboarding).where(eq(s.onboarding.memberId, id))
    expect(ob!.recruitedBy).toBe('Muster')

    // Zweiter Techcheck (z. B. Wiederholung): „Geworben von“ bleibt, ohne „bestanden“ kein Haken
    const again = await recordTechcheck(db, actor, id, { ...input, foundVia: 'Anders', result: 'retry' }, { completeStep: true, takeRecruiter: true, canOnboard: true })
    expect(again).toMatchObject({ stepDone: false, recruiterSet: false })
    expect(again.text).toContain('Ergebnis: wiederholen')

    const dossier = await loadDossier(db, { memberId: ids.admin!, permissions: ['person.notes', 'member.onboard'] }, id)
    expect(dossier?.notes).toHaveLength(2)
    expect(dossier?.techcheck).toMatchObject({ candidate: true, canOnboard: true, recruiterEmpty: false })
  })

  it('Rang nach der Übernahme ist einstellbar, Standard Jäger (AD-22)', async () => {
    expect((await orgAdminData(db)).takeoverRank).toMatchObject({ id: ids.jaeger, name: 'Jäger', configured: false })
    await applyOrgAction(db, actor, { type: 'takeover.rank', rankId: ids.highRank! })
    expect((await orgAdminData(db)).takeoverRank).toMatchObject({ id: ids.highRank, configured: true })
    await expectError(applyOrgAction(db, actor, { type: 'takeover.rank', rankId: 999_999_999 }), 404)
    await applyOrgAction(db, actor, { type: 'takeover.rank', rankId: null })
    expect((await orgAdminData(db)).takeoverRank).toMatchObject({ id: ids.jaeger, configured: false })
  })

  it('Urlaub: Antrag braucht Beginn; Bestätigung setzt Status und schreibt die Akte (MG-05, MG-06)', async () => {
    await expectError(requestLeave(db, ids.plain!, { fromOn: null, toOn: null, reason: '' }), 400, 'Beginn')
    await expectError(requestLeave(db, ids.plain!, { fromOn: '2026-12-10', toOn: '2026-12-01', reason: '' }), 400, 'Ende')
    const leave = await requestLeave(db, ids.plain!, { fromOn: '2026-12-01', toOn: null, reason: 'Prüfungsphase' })
    expect((await loadPerson(db, ids.plain!, { today: '2026-12-04' }))!.status).toBe('Aktiv')
    await decideLeave(db, actor, leave, true)
    expect((await loadPerson(db, ids.plain!, { today: '2026-12-04' }))!.status).toBe('Urlaub')
    const recs = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.plain!), eq(s.recordEntry.kind, 'SONSTIGES')))
    expect(recs.at(-1)!.text).toBe('Urlaub ab 01.12.2026 (bis auf Weiteres) bestätigt (Prüfungsphase).')
    await expectError(decideLeave(db, actor, leave, false), 409)
    await db.delete(s.leave).where(eq(s.leave.id, leave))
  })

  it('Urlaub: laufenden vorzeitig beenden, künftigen zurücknehmen; nur selbst oder mit person.leave', async () => {
    const now = new Date('2026-12-10T12:00:00Z')
    const self: Actor = { id: ids.plain!, callsign: 'Selbst' }
    const running = await requestLeave(db, ids.plain!, { fromOn: '2026-12-01', toOn: '2026-12-20', reason: '' })
    await expectError(endLeave(db, self, running, '2026-12-10', { manage: false }, now), 409, 'zurückziehen')
    await decideLeave(db, actor, running, true)
    await expectError(endLeave(db, { id: 999_999_999, callsign: 'Fremd' }, running, '2026-12-10', { manage: false }, now), 404)
    await expectError(endLeave(db, self, running, '2026-12-09', { manage: false }, now), 409, 'Vergangenheit')
    expect(await endLeave(db, self, running, '2026-12-10', { manage: false }, now)).toBe('shorten')
    const [row] = await db.select().from(s.leave).where(eq(s.leave.id, running))
    expect(row!.toOn).toBe('2026-12-09')
    expect((await loadPerson(db, ids.plain!, { today: '2026-12-10' }))!.status).not.toBe('Urlaub')

    const future = await requestLeave(db, ids.plain!, { fromOn: '2026-12-24', toOn: null, reason: '' })
    await decideLeave(db, actor, future, true)
    expect(await endLeave(db, actor, future, '2026-12-10', { manage: true }, now)).toBe('cancel')
    expect(await db.select().from(s.leave).where(eq(s.leave.id, future))).toEqual([])
    const recs = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.plain!), eq(s.recordEntry.kind, 'SONSTIGES')))
    expect(recs.map(r => r.text)).toEqual(expect.arrayContaining([
      'Urlaub 01.12.2026 – 20.12.2026 vorzeitig beendet, wieder da ab 10.12.2026.',
      'Urlaub ab 24.12.2026 (bis auf Weiteres) zurückgenommen.',
    ]))
    await db.delete(s.leave).where(eq(s.leave.id, running))
  })

  it('Laufbahn, Posten und OE in einem Schritt; fehlende Voraussetzung nur mit Bestätigung (DO-16, DO-23)', async () => {
    const input = { careerId: ids.mainCareer!, postIds: [ids.post!], orgUnitId: ids.unit!, date: '2026-12-02', note: 'Test' }
    const e = await expectError(updateAssignment(db, actor, ids.candidate!, input), 409)
    expect(e.confirm).toEqual([`${tag} Zugführer: Mindestrang ${tag} Oberst fehlt`, `${tag} Zugführer: Laufbahn ${tag} Zugführung fehlt`])
    expect((await loadPerson(db, ids.candidate!))!.postIds).toEqual([])

    await updateAssignment(db, actor, ids.candidate!, { ...input, careerId: ids.leadCareer!, confirm: true })
    const p = await loadPerson(db, ids.candidate!)
    expect(p).toMatchObject({ career: `${tag} Zugführung`, postIds: [ids.post], orgUnitId: ids.unit })
    const recs = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.candidate!), eq(s.recordEntry.date, '2026-12-02')))
    expect(recs.map(r => r.kind).sort()).toEqual(['DIENSTPOSTEN', 'LAUFBAHN', 'SONSTIGES'])
    expect(recs.find(r => r.kind === 'SONSTIGES')!.text).toBe(`Versetzung: Ohne Zuordnung → ${tag} 7. OE.`)
    expect(recs.every(r => r.comment === 'Test')).toBe(true)
    // Ohne Änderung kein Eintrag
    expect(await updateAssignment(db, actor, ids.candidate!, { ...input, careerId: ids.leadCareer! })).toEqual({ changed: false })
  })

  it('Slotfreigaben je Rolle setzen und entfernen (DO-17)', async () => {
    await setUnlock(db, actor, ids.plain!, ids.role!, '1')
    await setUnlock(db, actor, ids.plain!, ids.role!, 'X')
    expect(await db.select({ level: s.unlock.level }).from(s.unlock).where(eq(s.unlock.memberId, ids.plain!))).toEqual([{ level: 'X' }])
    await setUnlock(db, actor, ids.plain!, ids.role!, null)
    expect(await db.select().from(s.unlock).where(eq(s.unlock.memberId, ids.plain!))).toEqual([])
  })

  it('Mehrere Slotfreigaben auf einmal: nur Änderungen zählen, ein Akteneintrag (DO-17)', async () => {
    expect(await setUnlocks(db, actor, ids.plain!, [{ roleId: ids.role!, level: '2' }], 'Lehrgang')).toBe(1)
    expect(await setUnlocks(db, actor, ids.plain!, [{ roleId: ids.role!, level: '2' }])).toBe(0)
    const recs = await db.select({ text: s.recordEntry.text }).from(s.recordEntry)
      .where(and(eq(s.recordEntry.memberId, ids.plain!), eq(s.recordEntry.kind, 'QUALIFIKATION')))
    expect(recs).toHaveLength(1)
    expect(recs[0]!.text).toMatch(/^Slotfreigaben: .+ → .+ – Lehrgang$/)
    await expectError(setUnlocks(db, actor, ids.plain!, [{ roleId: 999999999, level: 'X' }]), 404)
    await setUnlocks(db, actor, ids.plain!, [{ roleId: ids.role!, level: null }])
    expect(await db.select().from(s.unlock).where(eq(s.unlock.memberId, ids.plain!))).toEqual([])
  })

  it('Discord verbinden, trennen und Anfragen entscheiden; alles in der Akte (DO-22, MG-07)', async () => {
    await expectError(linkDiscord(db, actor, ids.plain!, '123'), 400, '17 bis 20')
    await expectError(linkDiscord(db, actor, ids.plain!, did(1)), 409, `${tag}-Neu`)
    await linkDiscord(db, actor, ids.plain!, did(2))
    await unlinkDiscord(db, actor, ids.plain!)
    await expectError(unlinkDiscord(db, actor, ids.plain!), 409)

    const claim = await insertId(db.insert(s.discordClaim).values({ discordId: did(3), discordName: 'plain_discord', requestedCallsign: `${tag}-plain` }))
    expect(await decideClaim(db, actor, claim, { accept: true })).toEqual({ memberId: ids.plain, callsign: `${tag}-Plain` })
    const [link] = await db.select().from(s.externalIdentity).where(eq(s.externalIdentity.memberId, ids.plain!))
    expect(link!.externalId).toBe(did(3))
    expect(link!.confirmedAt).not.toBeNull()
    await expectError(decideClaim(db, actor, claim, { accept: false }), 409)
    const rejected = await insertId(db.insert(s.discordClaim).values({ discordId: did(4), discordName: 'x', requestedCallsign: `${tag}-unbekannt` }))
    await expectError(decideClaim(db, actor, rejected, { accept: true }), 400, 'Bitte die Akte auswählen')
    await decideClaim(db, actor, rejected, { accept: false })
    const recs = await db.select({ text: s.recordEntry.text }).from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.plain!), eq(s.recordEntry.kind, 'DISCORD')))
    expect(recs).toHaveLength(3)
  })

  it('Dossier zeigt Akte, Notizen und Verwaltung nur mit Recht (DO-07, DO-09, DO-10, GR-02)', async () => {
    const plain = await loadDossier(db, { memberId: ids.admin!, permissions: [] }, ids.plain!)
    expect(plain!.records).toBeNull()
    expect(plain!.notes).toBeNull()
    expect(plain!.admin).toBeNull()
    expect(plain!.discord).toBeNull()
    expect(plain!.overview.leaves).toEqual([])
    expect(plain!.access.tabs).toEqual(['ov', 'ops', 'fb', 'qual', 'ausb'])

    // Die eigene Akte sieht man immer, aber nur lesend (DO-14)
    const own = await loadDossier(db, { memberId: ids.plain!, permissions: [] }, ids.plain!)
    expect(own!.access.tabs).toContain('akte')
    expect(own!.records).not.toBeNull()
    expect(own!.records!.canFix).toBe(false)
    expect(own!.access.can).toMatchObject({ records: false, sanction: false })

    const full = await loadDossier(db, { memberId: ids.admin!, permissions: ['person.sanctions', 'person.notes', 'person.career', 'person.discord', 'person.leave'] }, ids.plain!)
    expect(full!.records!.list.length).toBeGreaterThan(0)
    expect(full!.notes).toEqual([])
    expect(full!.admin!.postGroups.flatMap(g => g.posts).find(p => p.id === ids.post)).toMatchObject({ minRank: { name: `${tag} Oberst` }, careers: [`${tag} Zugführung`] })
    expect(full!.discord).toMatchObject({ linked: true, confirmed: true })
    expect(full!.header.orgUnit).toMatchObject({ short: `${tag} 7. OE` })

    const self = await loadDossier(db, { memberId: ids.plain!, permissions: [] }, ids.plain!)
    expect(self!.access.self).toBe(true)
    expect(self!.discord).not.toBeNull()
    expect(self!.notes).toBeNull()
  })

  it('Rechte: Vergabe mit Protokoll, wirksame Rechte mit Herkunft, Superuser-Regeln (AD-01, AD-02)', async () => {
    await setGrant(db, actor, { permission: 'person.notes', target: { post: ids.post! }, on: true })
    await setGrant(db, actor, { permission: 'person.notes', target: { post: ids.post! }, on: true }) // idempotent
    await setGrant(db, actor, { permission: 'person.leave', target: { member: ids.candidate! }, on: true })
    let data = await rightsData(db)
    const cand = data.members.find(m => m.id === ids.candidate)!
    expect(cand.effective['person.notes']).toEqual([`Dienstposten ${tag} Zugführer`])
    expect(cand.effective['person.leave']).toEqual(['direkt'])
    expect(data.log.filter(l => l.actor === `${tag}-Admin`).map(l => l.text)).toEqual([
      `${cand.callsign}: „Urlaubsanträge bestätigen“ vergeben`,
      `Dienstposten ${tag} Zugführer: „Interne Notizen lesen & schreiben“ vergeben`,
    ])
    await setGrant(db, actor, { permission: 'person.leave', target: { member: ids.candidate! }, on: false })
    await expectError(setGrant(db, actor, { permission: 'gibt.es.nicht', target: { member: ids.candidate! }, on: true }), 400)

    await setSuperuser(db, actor, ids.admin!, true)
    await expectError(setSuperuser(db, actor, ids.admin!, false), 409, 'nicht selbst')
    await setSuperuser(db, actor, ids.plain!, true)
    await setSuperuser(db, actor, ids.plain!, false)
    data = await rightsData(db)
    expect(data.superusers.map(x => x.id)).toContain(ids.admin)
    expect(data.superusers.map(x => x.id)).not.toContain(ids.plain)
    await db.update(s.member).set({ isSuperuser: false }).where(eq(s.member.id, ids.admin!))
  })

  it('Rechte: Bezeichnung und Beschreibung kommen aus der DB und sind im Adminpanel änderbar', async () => {
    const key = 'changelog.edit'
    const [orig] = await db.select({ name: s.permission.name, description: s.permission.description }).from(s.permission).where(eq(s.permission.key, key))
    try {
      // Direkt in der DB geändert: die Rechte-Seite zeigt es (ohne Import)
      await db.update(s.permission).set({ description: `${tag} direkt in der DB` }).where(eq(s.permission.key, key))
      let perm = (await rightsData(db)).permissions.find(p => p.key === key)!
      expect(perm.description).toBe(`${tag} direkt in der DB`)

      await setPermissionText(db, actor, { permission: key, name: `  ${tag} Changelog  `, description: `${tag} neue Beschreibung` })
      const data = await rightsData(db)
      perm = data.permissions.find(p => p.key === key)!
      expect(perm).toMatchObject({ name: `${tag} Changelog`, description: `${tag} neue Beschreibung` })
      expect(data.log.find(l => l.actor === `${tag}-Admin`)!.text).toBe(`Funktion ${tag} Changelog: Bezeichnung „${orig!.name}“ → „${tag} Changelog“, Beschreibung geändert`)

      // Ohne Änderung kein Protokolleintrag; leere Beschreibung wird NULL
      const before = (await rightsData(db)).log.length
      await setPermissionText(db, actor, { permission: key, name: `${tag} Changelog`, description: `${tag} neue Beschreibung` })
      expect((await rightsData(db)).log.length).toBe(before)
      await setPermissionText(db, actor, { permission: key, name: `${tag} Changelog`, description: ' ' })
      expect((await db.select({ d: s.permission.description }).from(s.permission).where(eq(s.permission.key, key)))[0]!.d).toBeNull()

      await expectError(setPermissionText(db, actor, { permission: key, name: '   ', description: '' }), 400, 'leer')
      await expectError(setPermissionText(db, actor, { permission: 'gibt.es.nicht', name: 'x', description: '' }), 400)
      await expectError(setPermissionText(db, actor, { permission: key, name: 'x'.repeat(129), description: '' }), 400)
    }
    finally {
      await db.update(s.permission).set({ name: orig!.name, description: orig!.description }).where(eq(s.permission.key, key))
    }
  })

  it('Organisation: neue OE bringt Leiter-Posten samt Rechten, Umbenennen benennt mit, Löschen nur leer (AD-18, AD-19, MG-17)', async () => {
    const { id } = await applyOrgAction(db, actor, { type: 'unit.create', name: `${tag} 9. Organisationseinheit`, color: '#AA3366' })
    const [unit] = await db.select().from(s.orgUnit).where(eq(s.orgUnit.id, id!))
    const [post] = await db.select().from(s.post).where(eq(s.post.id, unit!.leadPostId!))
    expect(post!.name).toBe(`Leiter ${tag} 9. OE`)
    const grants = await db.select({ key: s.permission.key }).from(s.permissionGrant).innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId)).where(eq(s.permissionGrant.postId, post!.id))
    expect(grants.map(g => g.key).sort()).toEqual(['member.onboard', 'person.leave', 'person.notes'])

    await applyOrgAction(db, actor, { type: 'unit.update', id: id!, name: `${tag} 8. Organisationseinheit`, color: null })
    expect((await db.select({ name: s.post.name }).from(s.post).where(eq(s.post.id, post!.id)))[0]!.name).toBe(`Leiter ${tag} 8. OE`)

    // Leitung wählen vergibt den Leiter-Posten (mit Akteneintrag)
    await applyOrgAction(db, actor, { type: 'unit.lead', id: id!, memberIds: [ids.plain!] })
    expect((await loadPerson(db, ids.plain!))!.posts).toContain(`Leiter ${tag} 8. OE`)
    const tiles = await orgUnitTiles(db)
    expect(tiles.find(t => t.id === id)).toMatchObject({ lead: [{ id: ids.plain }], strength: 0, share: 0 })
    expect(tiles.find(t => t.id === ids.unit)).toMatchObject({ strength: 2 })

    await db.update(s.member).set({ orgUnitId: id! }).where(eq(s.member.id, ids.plain!))
    await expectError(applyOrgAction(db, actor, { type: 'unit.delete', id: id! }), 409, 'leere')
    await db.update(s.member).set({ orgUnitId: ids.unit! }).where(eq(s.member.id, ids.plain!))
    await expectError(applyOrgAction(db, actor, { type: 'unit.delete', id: ids.unassigned! }), 409, 'bleibt immer')
    await expectError(applyOrgAction(db, actor, { type: 'post.delete', id: post!.id }), 409, 'OE')
    await applyOrgAction(db, actor, { type: 'unit.delete', id: id! })
    expect(await db.select().from(s.post).where(eq(s.post.id, post!.id))).toEqual([])
    expect((await loadPerson(db, ids.plain!))!.posts).not.toContain(`Leiter ${tag} 8. OE`)
  })

  it('Organisation: Abteilungen, Einheiten, Dienstposten mit Soll; Organigramm füllt sich aus den Posten (AD-17, AD-20, AD-22, MG-12, MG-14, MG-18)', async () => {
    const { id: dep } = await applyOrgAction(db, actor, { type: 'department.create', name: `${tag} Testabteilung`, code: 'B9', staffCode: 'S9' })
    const { id: sec } = await applyOrgAction(db, actor, { type: 'section.create', departmentId: dep!, name: 'Bereich Test' })
    const { id: post } = await applyOrgAction(db, actor, { type: 'post.create', name: `${tag} Tester` })
    await expectError(applyOrgAction(db, actor, { type: 'post.create', name: `${tag} Tester` }), 409)
    await applyOrgAction(db, actor, { type: 'post.update', id: post!, name: `${tag} Tester`, departmentId: null, sectionId: sec!, title: 'Testposten', target: 2, minRankId: null, careerIds: [] })

    let chart = await orgChart(db)
    // „Ohne Zuordnung“ erscheint nicht im Organigramm (MG-18), wohl aber als Kachel ohne Leitung
    expect(chart.flatMap(d => d.units).some(u => u.kind === 'unassigned')).toBe(false)
    expect((await orgUnitTiles(db)).find(u => u.kind === 'unassigned')).toMatchObject({ leadPost: null, lead: [] })
    let slot = chart.find(d => d.id === dep)!.sections[0]!.slots[0]!
    expect(slot).toMatchObject({ title: 'Testposten', target: 2, holders: [], vacant: true })

    await applyOrgAction(db, actor, { type: 'post.holders', id: post!, memberIds: [ids.plain!] })
    chart = await orgChart(db)
    slot = chart.find(d => d.id === dep)!.sections[0]!.slots[0]!
    expect(slot).toMatchObject({ vacant: false, holders: [{ id: ids.plain, callsign: `${tag}-Plain` }] })
    await expectError(applyOrgAction(db, actor, { type: 'post.delete', id: post! }), 409, 'ohne Inhaber')

    // Posten mit Voraussetzung: Vergabe nur mit Bestätigung
    await expectError(applyOrgAction(db, actor, { type: 'post.holders', id: ids.post!, memberIds: [ids.candidate!, ids.plain!] }), 409)
    await applyOrgAction(db, actor, { type: 'post.holders', id: ids.post!, memberIds: [ids.candidate!, ids.plain!], confirm: true })
    const rec = await db.select({ text: s.recordEntry.text }).from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.plain!), eq(s.recordEntry.kind, 'DIENSTPOSTEN')))
    expect(rec.at(-1)!.text).toContain('trotz fehlender Voraussetzung')

    // Entfernte Einheit lässt ihre Dienstposten ohne Einheit zurück
    await applyOrgAction(db, actor, { type: 'section.delete', id: sec! })
    const admin = await orgAdminData(db)
    expect(admin.posts.find(p => p.id === post)).toMatchObject({ departmentId: null, sectionId: null })
    await applyOrgAction(db, actor, { type: 'post.holders', id: post!, memberIds: [] })
    await applyOrgAction(db, actor, { type: 'post.delete', id: post! })
    await applyOrgAction(db, actor, { type: 'department.delete', id: dep! })

    const { id: step } = await applyOrgAction(db, actor, { type: 'step.create', text: `${tag} Funkcheck` })
    created.steps.push(step!)
    await applyOrgAction(db, actor, { type: 'step.update', id: step!, text: `${tag} Funk- und Techcheck` })
    expect((await orgAdminData(db)).steps.find(x => x.id === step)!.text).toBe(`${tag} Funk- und Techcheck`)
  })

  it('Mitgliederliste ist nach Rang sortiert und kennt „Ohne Zuordnung“ (MG-01, ZR-05)', async () => {
    const rows = (await memberList(db)).filter(r => r.callsign.startsWith(tag))
    expect(rows[0]!.rank?.name).not.toBe(`${tag} Oberst`)
    const neu2 = rows.find(r => r.callsign === `${tag}-Neu2`)!
    expect(neu2.orgUnit?.name).toBe('Ohne Zuordnung')
    expect(neu2.status).toBe('Anwärter')
  })
})
