/**
 * Skilltree (LMS) Stufe 1 gegen eine echte MySQL und eine Skilltree-Attrappe (fetch): Einstellungen mit verschlüsseltem
 * Secret, Anfrage → Bestätigung → Fortschritt im Profil, Schutz vor fremden Konten, Token-Aufruf wie in der
 * SkillTree-Doku (client_credentials + proxy_user). Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { and, createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { berlinDate } from '@eudef/domain'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { applySkilltreeRevocations, checkMemberSkilltree, loadRevokeState, previewSkilltreeRevocations, runSkilltreeMilestones, runSkilltreeRevocations, setMilestoneLms } from '../../server/lib/skilltree-milestones.ts'
import { deleteSkilltreeReport, listSkilltreeReports, runSkilltreeReports, saveSkilltreeReport } from '../../server/lib/skilltree-reports.ts'
import { missionSkillData, missionSkillsOf, setMissionSkillPass, writeMissionSkills } from '../../server/lib/skilltree-missions.ts'
import { addRole, roleData, saveRules } from '../../server/lib/role-admin.ts'
import { memberTraining, setMemberMilestone } from '../../server/lib/training.ts'
import {
  fetchProjectProgress,
  confirmSkilltreeLink, type Fetcher, forgetSkilltreeCache, loadStoredSkilltree, memberSkilltree, mySkilltree, probeSkilltreeLink,
  removeOwnSkilltreeLink, requestSkilltreeLink, saveSkilltreeSettings, SKILLTREE_SETTING_KEY, skilltreeAdminData, skilltreeDisplay,
  skilltreeCatalog, skilltreeDisplayToken, testSkilltree,
} from '../../server/lib/skilltree.ts'

// Discord-Ankündigungen abfangen (keine Abhängigkeit von den Discord-Einstellungen der Test-DB)
const announced = vi.hoisted(() => [] as { key: string, memberId: number, vars: Record<string, string> }[])
vi.mock('../../server/lib/personnel-messages.ts', async (orig) => {
  const mod = await orig<typeof import('../../server/lib/personnel-messages.ts')>()
  return {
    ...mod,
    announcePersonnel: vi.fn(async (_db: unknown, key: string, memberId: number, vars: Record<string, string>) => {
      announced.push({ key, memberId, vars })
      return true
    }),
  }
})

const url = process.env.DATABASE_URL
const KEY = 'test-schluessel-nur-fuer-unit-tests-0123456789'
const env = { defaultUrl: 'https://lms.example.invalid', secretKey: KEY }

/** Attrappe: kennt einen Benutzer pro Projekt, prüft Basic-Auth und proxy_user */
function fakeSkilltree() {
  const calls: { url: string, auth: string, body: string }[] = []
  const fetcher: Fetcher = async (u, init) => {
    const auth = String((init?.headers as Record<string, string> | undefined)?.authorization ?? '')
    calls.push({ url: u, auth, body: String(init?.body ?? '') })
    const path = new URL(u).pathname
    if (path === '/public/status') return Response.json({ status: 'OK' })
    if (path === '/oauth/token') {
      if (auth !== `Basic ${Buffer.from('grund:geheim-1').toString('base64')}`) return new Response('nope', { status: 401 })
      const user = new URLSearchParams(String(init?.body)).get('proxy_user')
      return Response.json({ access_token: `tok-${user}`, expires_in: 3600 })
    }
    const m = path.match(/^\/api\/projects\/([^/]+)\/summary$/)
    if (m) {
      const user = auth.replace('Bearer tok-', '')
      const known = user === 'muster.lms'
      return Response.json({ projectName: 'Grund', skillsLevel: known ? 3 : 0, totalLevels: 5, points: known ? 1240 : 0, totalPoints: 2000, subjects: [{ subject: 'Funk', subjectId: 'funk', points: known ? 45 : 0, totalPoints: 100 }] })
    }
    if (path === '/api/projects/grund/rank') return Response.json({ numUsers: 25, position: 8, optedOut: false })
    if (path === '/api/projects/grund/badges/summary') {
      return Response.json([
        { badge: 'Funker', badgeId: 'funker', badgeAchieved: false, numSkillsAchieved: 1, numTotalSkills: 3 },
        { badge: 'Grundlagen', badgeId: 'grundlagen', badgeAchieved: true, dateAchieved: '2026-11-02T18:00:00.000+00:00', numSkillsAchieved: 2, numTotalSkills: 2 },
      ])
    }
    if (path === '/api/projects/grund/subjects/funk/summary') {
      return Response.json({ skillsAchieved: 2, totalSkills: 4, skills: [
        { skillId: 'funkdisziplin', skill: 'Funkdisziplin', points: 20, totalPoints: 20, achievedOn: '2026-10-01T10:00:00.000+00:00' },
        { type: 'SkillsGroup', skill: 'Geräte', children: [
          { skillId: 'prc152', skill: 'PRC-152', points: 25, totalPoints: 25, achievedOn: 1793520000000 },
          { skillId: 'relais', skill: 'Relais', points: 0, totalPoints: 30, selfReporting: { type: 'Approval', requestedOn: 1796000000000 } },
        ] },
        { skill: 'Abgelehnt', points: 0, totalPoints: 25, selfReporting: { type: 'Approval', requestedOn: 1796000000000, rejectedOn: 1796100000000 } },
        // LMS liefert requestedOn auch nach der Genehmigung; ohne achievedOn darf das nicht als offen zählen
        { skill: 'Voll ohne Datum', points: 25, totalPoints: 25, selfReporting: { type: 'Approval', requestedOn: 1796000000000 } },
        { skill: 'Genehmigt', points: 10, totalPoints: 20, selfReporting: { type: 'Approval', requestedOn: 1796000000000, approved: true } },
      ] })
    }
    const one = path.match(/^\/api\/projects\/grund\/skills\/([^/]+)\/summary$/)
    if (one) return Response.json({ skillId: one[1], achievedOn: one[1] === 'prc152' ? 1793520000000 : null })
    // Phase 4: Skill melden
    const rep = init?.method === 'POST' ? path.match(/^\/api\/projects\/grund\/skills\/([^/]+)$/) : null
    if (rep) {
      if (rep[1] === 'kaputt') return new Response('kaputt', { status: 500 })
      if (rep[1] === 'schon') return Response.json({ skillApplied: false, pointsEarned: 0, explanation: 'This skill reached its maximum points', completed: [] })
      if (rep[1] === 'genehmigung') return Response.json({ skillApplied: false, pointsEarned: 0, explanation: 'Skill was submitted for approval', completed: [] })
      return Response.json({ skillApplied: true, pointsEarned: 10, explanation: 'Skill event was applied', completed: [] })
    }
    return new Response('?', { status: 404 })
  }
  return { fetcher, calls }
}

describe.skipIf(!url)('Skilltree gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `t${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  let saved: unknown = null

  beforeAll(async () => {
    const [row] = await db.select().from(s.setting).where(eq(s.setting.key, SKILLTREE_SETTING_KEY))
    saved = row?.value ?? null
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-admin`, isSuperuser: true }))
    ids.trainer = await insertId(db.insert(s.member).values({ callsign: `${tag}-trainer` }))
    ids.muster = await insertId(db.insert(s.member).values({ callsign: `${tag}-muster` }))
    ids.probe = await insertId(db.insert(s.member).values({ callsign: `${tag}-probe` }))
    forgetSkilltreeCache()
  })

  afterAll(async () => {
    if (saved) await db.update(s.setting).set({ value: saved }).where(eq(s.setting.key, SKILLTREE_SETTING_KEY))
    else await db.delete(s.setting).where(eq(s.setting.key, SKILLTREE_SETTING_KEY))
    await db.delete(s.notification).where(like(s.notification.body, '%muster.lms%'))
    for (const id of Object.values(ids)) await db.delete(s.auditLog).where(eq(s.auditLog.actorId, id))
    await db.delete(s.operation).where(like(s.operation.title, `${tag} %`))
    await db.delete(s.mission).where(like(s.mission.title, `${tag} %`))
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
    // Skilltree-Meldungen zuerst: ihre Bedingungen halten die Meilensteine der Test-Bereiche fest
    const testAreas = await db.select({ id: s.area.id }).from(s.area).where(like(s.area.name, `${tag} %`))
    if (testAreas.length) await db.delete(s.skilltreeReport).where(inArray(s.skilltreeReport.areaId, testAreas.map(a => a.id)))
    await db.delete(s.area).where(like(s.area.name, `${tag} %`))
    await pool.end()
  })

  it('ohne Einrichtung: nichts anzeigen, keine Anfrage möglich', async () => {
    await saveSkilltreeSettings(db, { id: ids.admin!, permissions: ['skilltree.manage'] }, { enabled: false, url: '', projects: [] }, KEY)
    expect((await memberSkilltree(db, env, ids.muster!, { showUsername: true, isSelf: true })).enabled).toBe(false)
    await expect(requestSkilltreeLink(db, env, ids.muster!, 'muster.lms')).rejects.toBeInstanceOf(ServiceError)
  })

  it('Einstellungen nur Superuser; Secret verschlüsselt, bleibt bei leerem Feld', async () => {
    await expect(saveSkilltreeSettings(db, { id: ids.trainer!, permissions: ['training.milestones'] }, { enabled: true, url: '', projects: [] }, KEY)).rejects.toBeInstanceOf(ServiceError)
    await saveSkilltreeSettings(db, { id: ids.admin!, permissions: ['skilltree.manage'] }, {
      enabled: true, url: 'https://lms.example.invalid/', projects: [{ projectId: 'grund', name: 'Grundausbildung', areaId: null, secret: 'geheim-1' }],
    }, KEY)
    const stored = await loadStoredSkilltree(db)
    expect(stored.url).toBe('https://lms.example.invalid')
    expect(stored.projects[0]!.secretBox).toMatch(/^v1:/)
    expect(JSON.stringify(stored)).not.toContain('geheim-1')
    // erneut speichern ohne Secret: bleibt
    await saveSkilltreeSettings(db, { id: ids.admin!, permissions: ['skilltree.manage'] }, {
      enabled: true, url: 'https://lms.example.invalid', projects: [{ projectId: 'grund', name: 'Grundausbildung', areaId: null }],
    }, KEY)
    const admin = await skilltreeAdminData(db, env)
    expect(admin.settings.projects[0]!.secretState).toBe('stored')
    expect(admin.settings.ready).toBe(true)
  })

  it('Anfrage → unbestätigt keine Daten → Bestätigung → Fortschritt', async () => {
    const { fetcher, calls } = fakeSkilltree()
    await requestSkilltreeLink(db, env, ids.muster!, '  Muster.LMS ')
    expect((await mySkilltree(db, env, ids.muster!)).link).toMatchObject({ username: 'muster.lms', confirmedAt: null })
    const pending = await memberSkilltree(db, env, ids.muster!, { showUsername: false, isSelf: false }, fetcher)
    expect(pending).toMatchObject({ enabled: true, state: 'pending', username: null, projects: [] })
    expect(calls).toHaveLength(0)

    // jemand anderes kann dasselbe Konto nicht anfragen
    await expect(requestSkilltreeLink(db, env, ids.probe!, 'muster.lms')).rejects.toBeInstanceOf(ServiceError)
    // nicht bei sich selbst bestätigen (außer Superuser)
    await expect(confirmSkilltreeLink(db, { id: ids.muster!, isSuperuser: false }, ids.muster!)).rejects.toBeInstanceOf(ServiceError)

    const probe = await probeSkilltreeLink(db, env, ids.muster!, fetcher)
    expect(probe.projects[0]).toMatchObject({ name: 'Grundausbildung', level: 3, points: 1240 })

    await confirmSkilltreeLink(db, { id: ids.trainer!, permissions: ['training.milestones'] }, ids.muster!)
    const res = await memberSkilltree(db, env, ids.muster!, { showUsername: true, isSelf: true }, fetcher)
    expect(res).toMatchObject({ state: 'linked', username: 'muster.lms', error: null })
    if (!res.enabled) throw new Error('unerwartet')
    expect(res.projects[0]).toMatchObject({ projectId: 'grund', level: 3, totalLevels: 5, points: 1240, totalPoints: 2000, subjects: [{ name: 'Funk', points: 45, totalPoints: 100, skillsAchieved: 2, totalSkills: 4 }] })
    const pr = res.projects[0]!
    expect(pr.rank).toEqual({ position: 8, of: 25 })
    // erreichte Abzeichen zuerst
    expect(pr.badges?.map(b => [b.name, b.achieved])).toEqual([['Grundlagen', true], ['Funker', false]])
    expect(pr.badges?.[0]?.achievedOn).toBe('2026-11-02T18:00:00.000Z')
    // Skills aus Gruppen eingerechnet, neueste zuerst; Datum als Text oder Millisekunden
    expect(pr.recent?.map(r => r.name)).toEqual(['PRC-152', 'Funkdisziplin'])
    expect(pr.recent?.[0]).toMatchObject({ subject: 'Funk', achievedOn: new Date(1793520000000).toISOString() })
    // abgelehnte Meldungen warten nicht mehr
    expect(pr.pending).toEqual([{ name: 'Relais', subject: 'Funk', requestedOn: new Date(1796000000000).toISOString() }])
    const tokenCall = calls.find(c => c.url.endsWith('/oauth/token'))!
    expect(new URLSearchParams(tokenCall.body).get('grant_type')).toBe('client_credentials')
    expect(new URLSearchParams(tokenCall.body).get('proxy_user')).toBe('muster.lms')
    expect(calls.some(c => c.url === 'https://lms.example.invalid/api/projects/grund/summary' && c.auth === 'Bearer tok-muster.lms')).toBe(true)

    // Systemnachricht an das Mitglied
    const [n] = await db.select().from(s.notification).where(like(s.notification.body, '%muster.lms%'))
    expect(n?.title).toBe('Skilltree verknüpft')

    // zweiter Aufruf kommt aus dem Speicher
    const before = calls.length
    await memberSkilltree(db, env, ids.muster!, { showUsername: false, isSelf: false }, fetcher)
    expect(calls.length).toBe(before)
  })

  it('Details fallen einzeln aus: Rest bleibt stehen', async () => {
    const { fetcher } = fakeSkilltree()
    const flaky: Fetcher = async (u, init) => (new URL(u).pathname.endsWith('/badges/summary') ? new Response('kaputt', { status: 500 }) : fetcher(u, init))
    const cfg = { enabled: true, url: 'https://lms.example.invalid', projects: [] }
    const p = await fetchProjectProgress(cfg, { projectId: 'grund', name: 'Grund', secret: 'geheim-1', areaId: null }, 'muster.lms', flaky, { detail: true })
    expect(p).toMatchObject({ error: null, level: 3, badges: null, rank: { position: 8, of: 25 } })
    expect(p.recent).toHaveLength(2)
    // ohne detail keine Zusatzabfragen
    const light = await fetchProjectProgress(cfg, { projectId: 'grund', name: 'Grund', secret: 'geheim-1', areaId: null }, 'muster.lms', flaky)
    expect(light).toMatchObject({ rank: null, badges: null, recent: null, pending: null })
  })

  it('Skilltree nicht erreichbar → Hinweis statt Absturz', async () => {
    forgetSkilltreeCache()
    const down: Fetcher = async () => {
      throw new Error('connect ECONNREFUSED')
    }
    const res = await memberSkilltree(db, env, ids.muster!, { showUsername: false, isSelf: false }, down)
    expect(res).toMatchObject({ state: 'linked', error: 'Der Skilltree ist gerade nicht erreichbar.' })
  })

  it('Verbindung testen nutzt die eigene Verknüpfung oder den angegebenen Namen', async () => {
    const { fetcher } = fakeSkilltree()
    const r = await testSkilltree(db, env, ids.admin!, 'muster.lms', fetcher)
    expect(r.status).toBe('erreichbar')
    expect(r.projects[0]).toMatchObject({ projectId: 'grund', ok: true })
  })

  it('Lernansicht: Token nur für das eigene, bestätigte Konto und eingerichtete Projekte', async () => {
    const { fetcher } = fakeSkilltree()
    forgetSkilltreeCache()
    expect(await skilltreeDisplay(db, env, ids.muster!)).toMatchObject({ enabled: true, state: 'linked', projects: [{ projectId: 'grund', name: 'Grundausbildung' }] })
    expect(await skilltreeDisplay(db, env, ids.probe!)).toMatchObject({ state: 'none', projects: [] })
    expect(await skilltreeDisplayToken(db, env, ids.muster!, 'grund', fetcher)).toEqual({ access_token: 'tok-muster.lms' })
    await expect(skilltreeDisplayToken(db, env, ids.probe!, 'grund', fetcher)).rejects.toMatchObject({ status: 403 })
    await expect(skilltreeDisplayToken(db, env, ids.muster!, 'fremd', fetcher)).rejects.toMatchObject({ status: 404 })
  })

  it('Meilensteine aus dem Skilltree: Liste, Zuordnung, einmaliges Abhaken mit LMS-Datum, keine Handarbeit mehr', async () => {
    const { fetcher } = fakeSkilltree()
    forgetSkilltreeCache()
    const admin = { id: ids.admin!, callsign: `${tag}-admin`, isSuperuser: true }
    // Liste zum Zuordnen (mit dem eigenen oder irgendeinem bestätigten Konto)
    const cat = await skilltreeCatalog(db, env, ids.admin!, fetcher)
    expect(cat.projects[0]!.badges.map(b => b.id).sort()).toEqual(['funker', 'grundlagen'])
    expect(cat.projects[0]!.skills).toContainEqual({ id: 'prc152', name: 'PRC-152', subject: 'Funk' })

    const areaId = await insertId(db.insert(s.area).values({ code: `${tag}`.slice(0, 16), name: `${tag} Bereich`, color: '#888888' }))
    const ms = async (name: string) => insertId(db.insert(s.milestone).values({ areaId, name }))
    const badge = await ms('Grundlagen fertig')
    const skill = await ms('Funkgerät')
    const open = await ms('Relaisbetrieb')
    await expect(setMilestoneLms(db, env, admin, badge, { projectId: 'fremd', kind: 'badge', ref: 'grundlagen', name: 'Grundlagen' })).rejects.toBeInstanceOf(ServiceError)
    await setMilestoneLms(db, env, admin, badge, { projectId: 'grund', kind: 'badge', ref: 'grundlagen', name: 'Grundlagen' })
    await setMilestoneLms(db, env, admin, skill, { projectId: 'grund', kind: 'skill', ref: 'prc152', name: 'PRC-152' })
    await setMilestoneLms(db, env, admin, open, { projectId: 'grund', kind: 'skill', ref: 'relais', name: 'Relais' })

    const now = new Date('2026-12-07T12:00:00Z')
    const first = await runSkilltreeMilestones(db, env, fetcher, now)
    // andere verknüpfte Konten in der Test-DB zählen mit: nur die eigenen Zeilen genau prüfen
    expect(first.errors).toBe(0)
    expect(first.awarded).toBeGreaterThanOrEqual(2)
    const rows = await db.select().from(s.memberMilestone).where(eq(s.memberMilestone.memberId, ids.muster!))
    expect(rows.map(r => [r.milestoneId, r.achievedOn, r.byId]).sort()).toEqual([
      [badge, '2026-11-02', null],
      [skill, berlinDate(new Date(1793520000000)), null],
    ].sort())
    const [rec] = await db.select().from(s.recordEntry).where(and(eq(s.recordEntry.memberId, ids.muster!), eq(s.recordEntry.kind, 'QUALIFIKATION')))
    expect(rec).toMatchObject({ byName: 'Skilltree', byId: null })
    // zweiter Lauf: nichts Neues, nur das offene Relais wird noch gefragt
    expect(await runSkilltreeMilestones(db, env, fetcher, now)).toMatchObject({ awarded: 0 })
    // eine Seite führt: von Hand nicht änderbar, nach dem Lösen wieder
    await expect(setMemberMilestone(db, admin, ids.muster!, open, { achieved: true }, now)).rejects.toMatchObject({ status: 409 })
    await setMilestoneLms(db, env, admin, open, null)
    expect((await setMemberMilestone(db, admin, ids.muster!, open, { achieved: true }, now)).changed).toBe(true)
  })

  it('Skilltree-Meldungen: Altbestand mitmelden, neu Erfüllte einmal mit Begründung, Genehmigung, Fehler mit Wartezeit', async () => {
    const { fetcher, calls } = fakeSkilltree()
    forgetSkilltreeCache()
    const admin = { id: ids.admin!, callsign: `${tag}-admin`, isSuperuser: true }
    const areaId = await insertId(db.insert(s.area).values({ code: `${tag}r`.slice(0, 16), name: `${tag} Meldungen`, color: '#888888' }))
    const m1 = await insertId(db.insert(s.milestone).values({ areaId, name: 'Grundkurs' }))
    const m2 = await insertId(db.insert(s.milestone).values({ areaId, name: 'Aufbaukurs' }))
    const now = new Date('2026-12-07T12:00:00Z')
    // Altbestand: muster (verknüpft) hat den Grundkurs schon, bevor es die Meldung gibt; trainer ist nicht verknüpft
    await setMemberMilestone(db, admin, ids.muster!, m1, { achieved: true }, now)
    await setMemberMilestone(db, admin, ids.trainer!, m1, { achieved: true }, now)
    const base = { areaId, lmsProjectId: 'grund' }
    await expect(saveSkilltreeReport(db, env, admin, null, { ...base, lmsProjectId: 'fremd', lmsSkillId: 'stunden', conditions: [{ kind: 'milestone', milestoneId: m1 }] })).rejects.toBeInstanceOf(ServiceError)
    await expect(saveSkilltreeReport(db, env, admin, null, { ...base, lmsSkillId: 'stunden', conditions: [] })).rejects.toBeInstanceOf(ServiceError)
    const a = await saveSkilltreeReport(db, env, admin, null, { ...base, lmsSkillId: 'stunden', lmsName: 'Grundkurs fertig', conditions: [{ kind: 'milestone', milestoneId: m1 }] })
    expect(a.due).toBe(1)
    // im LMS schon erreicht → keine Glocke, nicht erneut
    const d = await saveSkilltreeReport(db, env, admin, null, { ...base, lmsSkillId: 'schon', conditions: [{ kind: 'milestone', milestoneId: m1 }] })
    const b = await saveSkilltreeReport(db, env, admin, null, { ...base, lmsSkillId: 'genehmigung', conditions: [{ kind: 'milestone', milestoneId: m2 }] })
    expect(b.due).toBe(0)
    const c = await saveSkilltreeReport(db, env, admin, null, { ...base, lmsSkillId: 'kaputt', conditions: [{ kind: 'milestone', milestoneId: m2 }, { kind: 'roleEvents', roleId: 999999999, count: 1, or: true }] }).catch(e => e)
    expect(c).toBeInstanceOf(ServiceError) // unbekannte Rolle
    const c2 = await saveSkilltreeReport(db, env, admin, null, { ...base, lmsSkillId: 'kaputt', conditions: [{ kind: 'milestone', milestoneId: m2 }] })
    const posts = () => calls.filter(x => /\/api\/projects\/grund\/skills\/[^/]+$/.test(new URL(x.url).pathname))

    // Altbestand wird gemeldet (nur der Verknüpfte)
    expect(await runSkilltreeReports(db, env, fetcher, now)).toMatchObject({ sent: 1, approval: 0, already: 1, errors: 0 })
    expect(posts()).toHaveLength(2)

    // muster schafft den Aufbaukurs
    await setMemberMilestone(db, admin, ids.muster!, m2, { achieved: true }, now)
    const res = await runSkilltreeReports(db, env, fetcher, now)
    expect(res).toMatchObject({ sent: 0, approval: 1, errors: 1 })
    const sentA = posts().find(x => x.url.endsWith('/skills/stunden'))!
    expect(JSON.parse(sentA.body)).toEqual({ timestamp: now.getTime(), approvalRequestedMsg: `EUDEF-Portal: ${tag}-muster – Meilenstein „Grundkurs“` })
    const rows = await db.select().from(s.skilltreeReportSent).where(eq(s.skilltreeReportSent.memberId, ids.muster!))
    expect(Object.fromEntries(rows.map(r => [r.reportId, r.status]))).toEqual({ [a.id]: 'ok', [b.id]: 'approval', [c2.id]: 'error', [d.id]: 'ok' })
    expect(rows.find(r => r.reportId === d.id)!.detail).toBe('schon im Skilltree erreicht – nicht erneut gemeldet')
    const err = rows.find(r => r.reportId === c2.id)!
    expect(err.tries).toBe(1)
    expect(err.nextTryAt!.getTime()).toBe(now.getTime() + 15 * 60_000)
    const bell = await db.select({ id: s.notification.id, title: s.notification.title }).from(s.notification)
      .innerJoin(s.notificationReceipt, eq(s.notificationReceipt.notificationId, s.notification.id))
      .where(and(eq(s.notificationReceipt.memberId, ids.muster!), like(s.notification.title, 'Skilltree:%')))
    expect(bell.map(n => n.title).sort()).toEqual(['Skilltree: Skill eingetragen', 'Skilltree: zur Genehmigung eingereicht'])

    // nächster Lauf: nichts doppelt, Fehler erst nach der Wartezeit erneut (dann 30 min)
    const before = posts().length
    await runSkilltreeReports(db, env, fetcher, new Date(now.getTime() + 60_000))
    expect(posts()).toHaveLength(before)
    await runSkilltreeReports(db, env, fetcher, new Date(now.getTime() + 16 * 60_000))
    expect(posts()).toHaveLength(before + 1)
    const [again] = await db.select().from(s.skilltreeReportSent).where(and(eq(s.skilltreeReportSent.memberId, ids.muster!), eq(s.skilltreeReportSent.reportId, c2.id)))
    expect(again).toMatchObject({ status: 'error', tries: 2 })

    // Zähler für die Oberfläche; Ändern zählt nur noch nicht Gemeldete als fällig
    const list = (await listSkilltreeReports(db)).filter(r => r.areaId === areaId)
    expect(list.find(r => r.id === a.id)!.counts).toEqual({ ok: 1, approval: 0, error: 0 })
    expect((await saveSkilltreeReport(db, env, admin, b.id, { ...base, lmsSkillId: 'genehmigung', conditions: [{ kind: 'milestone', milestoneId: m1 }] })).due).toBe(0)
    for (const r of list) await deleteSkilltreeReport(db, admin, r.id)
    expect((await listSkilltreeReports(db)).filter(r => r.areaId === areaId)).toHaveLength(0)
    await db.delete(s.notification).where(inArray(s.notification.id, bell.map(n => n.id)))
  })

  it('Ausbildungsmission: Skills zuordnen, „bestanden“ abhaken, sofort mit Missionsdatum melden, Schutzregeln', async () => {
    const { fetcher, calls } = fakeSkilltree()
    forgetSkilltreeCache()
    const startsAt = new Date('2026-11-20T18:00:00Z')
    const missionId = await insertId(db.insert(s.mission).values({ type: 'training', status: 'ended', title: `${tag} Sanikurs`, startsAt, endsAt: new Date('2026-11-20T21:00:00Z') }))
    await expect(writeMissionSkills(db, missionId, [{ projectId: 'fremd', skillId: 'x', name: 'X' }])).rejects.toBeInstanceOf(ServiceError)
    await writeMissionSkills(db, missionId, [{ projectId: 'grund', skillId: 'stunden', name: 'Erste Hilfe' }, { projectId: 'grund', skillId: 'schon', name: 'Funk' }, { projectId: 'grund', skillId: 'stunden', name: 'doppelt' }])
    expect((await missionSkillsOf(db, missionId)).map(k => k.skillId)).toEqual(['stunden', 'schon'])
    const trainer = { id: ids.trainer!, callsign: `${tag}-trainer`, permissions: ['training.milestones'], isSuperuser: false }
    const before = await missionSkillData(db, env, trainer, missionId)
    expect(before).toMatchObject({ afterAar: false, canEdit: true, members: [] })
    const [k1, k2] = before.skills
    await expect(setMissionSkillPass(db, env, trainer, missionId, { skillId: k1!.id, memberIds: [ids.muster!], passed: true }, fetcher)).rejects.toMatchObject({ status: 409 })

    // AAR: Einsatz mit drei Teilnehmern (probe ist nicht verknüpft)
    const aId = await insertId(db.insert(s.area).values({ code: `${tag}m`.slice(0, 16), name: `${tag} Sanität`, color: '#888888' }))
    const opId = await insertId(db.insert(s.operation).values({ missionId, type: 'training', title: `${tag} Sanikurs`, date: '2026-11-20' }))
    await db.insert(s.participation).values([ids.muster!, ids.probe!, ids.trainer!].map(memberId => ({ operationId: opId, memberId, roleName: 'Teilnehmer', areaId: aId })))
    await expect(setMissionSkillPass(db, env, trainer, missionId, { skillId: k1!.id, memberIds: [ids.trainer!], passed: true }, fetcher)).rejects.toMatchObject({ status: 403 })
    await expect(setMissionSkillPass(db, env, trainer, missionId, { skillId: k1!.id, memberIds: [ids.admin!], passed: true }, fetcher)).rejects.toMatchObject({ status: 400 })
    await expect(setMissionSkillPass(db, env, { ...trainer, permissions: [] }, missionId, { skillId: k1!.id, memberIds: [ids.muster!], passed: true }, fetcher)).rejects.toMatchObject({ status: 403 })

    const r1 = await setMissionSkillPass(db, env, trainer, missionId, { skillId: k1!.id, memberIds: [ids.muster!, ids.probe!], passed: true }, fetcher)
    expect(r1).toMatchObject({ changed: 2, report: { sent: 1, approval: 0, errors: 0 } })
    const post = calls.filter(c => c.url.endsWith('/api/projects/grund/skills/stunden')).at(-1)!
    expect(JSON.parse(post.body)).toEqual({ timestamp: startsAt.getTime(), approvalRequestedMsg: `EUDEF-Portal: ${tag}-muster – Ausbildung „${tag} Sanikurs“ am 20.11.2026 bestanden (bestätigt von ${tag}-trainer)` })
    const view = await missionSkillData(db, env, trainer, missionId)
    expect(view.afterAar).toBe(true)
    const row = (id: number) => view.members.find(m => m.id === id)!
    expect(row(ids.muster!)).toMatchObject({ linked: true, passes: [{ skillId: k1!.id, status: 'ok', by: `${tag}-trainer` }] })
    expect(row(ids.probe!)).toMatchObject({ linked: false, passes: [{ skillId: k1!.id, status: 'pending' }] })
    const waitBell = await db.select({ id: s.notification.id }).from(s.notification)
      .innerJoin(s.notificationReceipt, eq(s.notificationReceipt.notificationId, s.notification.id))
      .where(and(eq(s.notificationReceipt.memberId, ids.probe!), eq(s.notification.title, 'Ausbildung bestanden')))
    expect(waitBell).toHaveLength(1)

    // Gemeldet → nicht mehr zurücknehmbar; nur Vorgemerktes lässt sich zurücknehmen
    await expect(setMissionSkillPass(db, env, trainer, missionId, { skillId: k1!.id, memberIds: [ids.muster!], passed: false }, fetcher)).rejects.toMatchObject({ status: 409 })
    expect((await setMissionSkillPass(db, env, trainer, missionId, { skillId: k1!.id, memberIds: [ids.probe!], passed: false }, fetcher)).changed).toBe(1)
    // Skill mit „bestanden“ lässt sich nicht von der Mission entfernen
    await expect(writeMissionSkills(db, missionId, [{ projectId: 'grund', skillId: 'schon', name: 'Funk' }])).rejects.toMatchObject({ status: 409 })

    // Im LMS schon erreicht: ok ohne Glocke; ein weiterer Lauf meldet nichts doppelt
    const r2 = await setMissionSkillPass(db, env, trainer, missionId, { skillId: k2!.id, memberIds: [ids.muster!], passed: true }, fetcher)
    expect(r2.report).toMatchObject({ sent: 0, already: 1 })
    const n = calls.length
    await runSkilltreeReports(db, env, fetcher, new Date())
    expect(calls.filter((c, i) => i >= n && /\/skills\/(stunden|schon)$/.test(c.url))).toHaveLength(0)
    const bells = await db.select({ id: s.notification.id, title: s.notification.title }).from(s.notification)
      .innerJoin(s.notificationReceipt, eq(s.notificationReceipt.notificationId, s.notification.id))
      .where(and(inArray(s.notificationReceipt.memberId, [ids.muster!, ids.probe!]), like(s.notification.body, `%${tag} Sanikurs%`)))
    expect(bells.map(b => b.title)).toEqual(['Skilltree: Skill eingetragen'])
    await db.delete(s.notification).where(inArray(s.notification.id, [...bells, ...waitBell].map(b => b.id)))
    await db.delete(s.operation).where(eq(s.operation.id, opId))
    await db.delete(s.mission).where(eq(s.mission.id, missionId))
  })

  it('Skilltree-Skill direkt als Bedingung (WUN-52): Projekt geprüft, Abgleich trägt ein, Freigabe einmalig', async () => {
    const { fetcher } = fakeSkilltree()
    const admin = { id: ids.admin!, callsign: `${tag}-admin`, isSuperuser: true }
    const areaId = await insertId(db.insert(s.area).values({ code: `S${tag}`.slice(0, 16), name: `${tag} Skillbereich`, color: '#888888' }))
    const funker = (await addRole(db, admin, `${tag} Funker`, areaId)).id
    const relais = (await addRole(db, admin, `${tag} Relaisfunker`, areaId)).id
    const before = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    const rule = (thenRoleId: number, ref: string, projectId = 'grund') => ({
      ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and' as const, thenRoleIds: [thenRoleId], thenLevel: 'X' as const,
      conditions: [{ kind: 'lms' as const, projectId, item: 'skill' as const, ref, name: ref.toUpperCase() }],
    })
    try {
      // nur eingerichtete Projekte, Skill Pflicht
      await expect(saveRules(db, admin, [...before, rule(funker, 'prc152', 'fremd')])).rejects.toMatchObject({ status: 400 })
      await expect(saveRules(db, admin, [...before, rule(funker, ' ')])).rejects.toMatchObject({ status: 400 })
      await saveRules(db, admin, [...before, rule(funker, 'prc152'), rule(relais, 'relais')])
      const saved = (await roleData(db)).rules.find(r => r.thenRoleIds.includes(funker))
      expect(saved?.conditions).toEqual([{ kind: 'lms', projectId: 'grund', item: 'skill', ref: 'prc152', name: 'PRC152' }])

      const now = new Date('2026-12-07T12:00:00Z')
      const res = await runSkilltreeMilestones(db, env, fetcher, now)
      expect(res.errors).toBe(0)
      const got = await db.select().from(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))
      expect(got.map(g => [g.lmsProjectId, g.lmsKind, g.lmsRef, g.achievedOn])).toEqual([['grund', 'skill', 'prc152', berlinDate(new Date(1793520000000))]])
      const unlock = await db.select().from(s.unlock).where(and(eq(s.unlock.memberId, ids.muster!), inArray(s.unlock.roleId, [funker, relais])))
      expect(unlock.map(u => [u.roleId, u.level, u.source])).toEqual([[funker, 'X', 'rule']])
      // Profil zeigt die Bedingung als erfüllt bzw. offen
      const tr = await memberTraining(db, ids.muster!, false)
      const goal = (roleId: number) => tr!.goals.find(g => g.roleId === roleId)!
      expect(goal(funker).status).toBe('granted')
      expect(goal(relais).parts).toEqual([expect.objectContaining({ text: 'Skilltree-Skill „RELAIS“', met: false, have: null, unit: null })])
      // zweiter Lauf: nichts doppelt
      await runSkilltreeMilestones(db, env, fetcher, now)
      expect(await db.select().from(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))).toHaveLength(1)

      // BUG-31 „Skills prüfen“: sofort im LMS nachsehen, Stand je Skill und je Regel mit Begründung
      const day = berlinDate(new Date(1793520000000))
      const chk = await checkMemberSkilltree(db, env, ids.muster!, fetcher, now)
      expect(chk.username).toBe('muster.lms')
      const item = (ref: string) => chk.items.find(i => i.ref === ref)!
      expect(item('prc152')).toMatchObject({ projectId: 'grund', kind: 'skill', uses: ['Freigabe-Regel', 'Meilenstein „Funkgerät“'], error: null, stored: day, fresh: false })
      expect(item('prc152').lms?.at).toBe(new Date(1793520000000).toISOString())
      expect(item('relais')).toMatchObject({ lms: { at: null }, stored: null, fresh: false })
      expect(chk.goals.map(g => [g.roleId, g.status])).toEqual(expect.arrayContaining([[funker, 'granted'], [relais, 'open']]))
      expect(chk).toMatchObject({ recorded: 0, granted: 0 })
      // Verlorenes nachtragen: eben eingetragen, Freigabe bleibt einmalig (schon vergeben)
      await db.delete(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))
      const again = await checkMemberSkilltree(db, env, ids.muster!, fetcher, now)
      expect(again).toMatchObject({ recorded: 1, granted: 0 })
      expect(again.items.find(i => i.ref === 'prc152')).toMatchObject({ fresh: true, stored: day })
      // nur bestätigt verknüpfte Konten
      await expect(checkMemberSkilltree(db, env, ids.probe!, fetcher, now)).rejects.toMatchObject({ status: 409 })

      // Rücknahmen (18.12.2026): Das LMS meldet prc152 nicht mehr als erreicht
      const summary = (body: unknown, status = 200): Fetcher => async (u, init) => new URL(u).pathname === '/api/projects/grund/skills/prc152/summary'
        ? Response.json(body, { status })
        : fetcher(u, init)
      const revokedLms = summary({ skillId: 'prc152', achievedOn: null, points: 0, totalPoints: 25 })
      const lmsRows = () => db.select().from(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))
      const pv = await previewSkilltreeRevocations(db, env, revokedLms)
      const mine = pv.revocations.filter(r => r.memberId === ids.muster)
      expect(mine).toEqual([expect.objectContaining({ callsign: `${tag}-muster`, projectId: 'grund', kind: 'skill', ref: 'prc152', rule: true })])
      expect(await lmsRows()).toHaveLength(1) // Vorschau ändert nichts
      // Ein Skill, den das LMS nicht mehr kennt (404), wird nie zurückgenommen, nur gemeldet
      const gone = await previewSkilltreeRevocations(db, env, summary({ errorCode: 'SkillNotFound' }, 404))
      expect(gone.revocations.filter(r => r.memberId === ids.muster)).toEqual([])
      expect(gone.unknown).toContainEqual(expect.objectContaining({ project: expect.any(String), kind: 'skill', ref: 'prc152' }))
      // Täglicher Lauf mit Schutz: zu viele auf einmal → angehalten, nichts ausgetragen, Ausbilder bekommen eine Glocke
      const held = await runSkilltreeRevocations(db, env, revokedLms, now, { min: 1, share: 0 })
      expect(held).toMatchObject({ revoked: 0 })
      expect(held.held).toBeGreaterThanOrEqual(1)
      expect((await loadRevokeState(db))?.held).toBe(held.held)
      expect(await lmsRows()).toHaveLength(1)
      // Bestätigt austragen: Auswahl wird erneut geprüft – meldet das LMS wieder „erreicht“, bleibt es
      const pick = { memberId: ids.muster!, projectId: 'grund', kind: 'skill' as const, ref: 'prc152' }
      expect(await applySkilltreeRevocations(db, env, ids.admin!, [pick], fetcher, now)).toMatchObject({ revoked: 0, skipped: 1 })
      expect(await applySkilltreeRevocations(db, env, ids.admin!, [pick], revokedLms, now)).toMatchObject({ revoked: 1, members: 1, skipped: 0 })
      expect(await lmsRows()).toHaveLength(0)
      // feste Freigabe bleibt, die Bedingung gilt wieder als offen; Glocke an die Person
      const kept = await db.select().from(s.unlock).where(and(eq(s.unlock.memberId, ids.muster!), eq(s.unlock.roleId, funker)))
      expect(kept.map(u => u.level)).toEqual(['X'])
      const tr2 = await memberTraining(db, ids.muster!, false)
      expect(tr2!.goals.find(g => g.roleId === funker)).toMatchObject({ status: 'granted', parts: [expect.objectContaining({ met: false })] })
      const bell = await db.select({ id: s.notification.id }).from(s.notification)
        .innerJoin(s.notificationReceipt, eq(s.notificationReceipt.notificationId, s.notification.id))
        .where(and(eq(s.notificationReceipt.memberId, ids.muster!), eq(s.notification.title, 'Skilltree: Ausbildung zurückgenommen')))
      expect(bell).toHaveLength(1)
      // Täglicher Lauf ohne Auffälligkeit: nimmt Einzelnes selbst zurück (hier nichts mehr übrig)
      await runSkilltreeMilestones(db, env, fetcher, now)
      expect(await lmsRows()).toHaveLength(1)
      const daily = await runSkilltreeRevocations(db, env, revokedLms, now, { min: 1000, share: 1 })
      expect(daily).toMatchObject({ held: 0 })
      expect(daily.revoked).toBeGreaterThanOrEqual(1)
      expect(await lmsRows()).toHaveLength(0)
      expect((await loadRevokeState(db))?.held).toBe(0)
      await db.delete(s.notification).where(eq(s.notification.title, 'Skilltree: Ausbildung zurückgenommen'))
      await db.delete(s.notification).where(eq(s.notification.title, 'Skilltree: Rücknahmen angehalten'))
      await db.delete(s.setting).where(eq(s.setting.key, 'skilltreeRevoke'))
    }
    finally {
      await saveRules(db, admin, before)
      await db.delete(s.unlock).where(inArray(s.unlock.roleId, [funker, relais]))
      await db.delete(s.role).where(inArray(s.role.id, [funker, relais]))
    }
  })

  it('Live-Regel mit Skilltree-Skill: Discord kündigt die Freigabe an, auch wenn der Skill wieder erreicht wird', async () => {
    const { fetcher } = fakeSkilltree()
    const admin = { id: ids.admin!, callsign: `${tag}-admin`, isSuperuser: true }
    const areaId = await insertId(db.insert(s.area).values({ code: `L${tag}`.slice(0, 16), name: `${tag} Livebereich`, color: '#888888' }))
    const lotse = (await addRole(db, admin, `${tag} Lotse`, areaId)).id
    const before = (await roleData(db)).rules.map(({ id: _id, ...r }) => r)
    const now = new Date('2026-12-07T12:00:00Z')
    const lmsRows = () => db.select().from(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))
    const rule = (mine: typeof announced) => mine.filter(c => c.key === 'personnel.unlockRule' && c.memberId === ids.muster && c.vars.rollen?.includes(`${tag} Lotse`))
    try {
      await db.delete(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))
      await saveRules(db, admin, [...before, {
        ifRoleId: null, ifLevels: [], rankIds: [], rankMode: 'and', thenRoleIds: [lotse], thenLevel: 'X', live: true,
        conditions: [{ kind: 'lms', projectId: 'grund', item: 'skill', ref: 'prc152', name: 'PRC152' }],
      }])
      announced.length = 0
      await runSkilltreeMilestones(db, env, fetcher, now)
      expect(await lmsRows()).toHaveLength(1)
      // live: keine feste Freigabe, aber die Stufe „Regel“ greift jetzt → eine Ankündigung
      expect(await db.select().from(s.unlock).where(and(eq(s.unlock.memberId, ids.muster!), eq(s.unlock.roleId, lotse)))).toEqual([])
      const first = rule(announced)
      expect(first).toHaveLength(1)
      expect(first[0]!.vars).toMatchObject({ von: 'Skilltree', freigaben: `• ${tag} Lotse: Freigeschaltet` })
      expect(first[0]!.vars.regeln).toContain('PRC152')
      // nichts Neues → keine zweite Ankündigung
      announced.length = 0
      await runSkilltreeMilestones(db, env, fetcher, now)
      expect(rule(announced)).toHaveLength(0)

      // LMS nimmt den Skill zurück → Merker weg; danach wieder erreicht → erneut angekündigt
      const revokedLms: Fetcher = async (u, init) => new URL(u).pathname === '/api/projects/grund/skills/prc152/summary'
        ? Response.json({ skillId: 'prc152', achievedOn: null, points: 0, totalPoints: 25 })
        : fetcher(u, init)
      const pick = { memberId: ids.muster!, projectId: 'grund', kind: 'skill' as const, ref: 'prc152' }
      expect(await applySkilltreeRevocations(db, env, ids.admin!, [pick], revokedLms, now)).toMatchObject({ revoked: 1 })
      expect(await lmsRows()).toHaveLength(0)
      announced.length = 0
      await runSkilltreeMilestones(db, env, fetcher, now)
      expect(await lmsRows()).toHaveLength(1)
      expect(rule(announced)).toHaveLength(1)
    }
    finally {
      await saveRules(db, admin, before)
      await db.delete(s.notification).where(eq(s.notification.title, 'Skilltree: Ausbildung zurückgenommen'))
      await db.delete(s.memberLmsAchievement).where(eq(s.memberLmsAchievement.memberId, ids.muster!))
      await db.delete(s.unlock).where(eq(s.unlock.roleId, lotse))
      await db.delete(s.role).where(eq(s.role.id, lotse))
    }
  })

  it('lösen: danach wieder unverknüpft', async () => {
    await removeOwnSkilltreeLink(db, ids.muster!)
    expect((await mySkilltree(db, env, ids.muster!)).link).toBeNull()
    // jetzt darf jemand anderes das Konto anfragen
    await requestSkilltreeLink(db, env, ids.probe!, 'muster.lms')
    expect((await skilltreeAdminData(db, env)).requests.some(r => r.memberId === ids.probe)).toBe(true)
  })
})
