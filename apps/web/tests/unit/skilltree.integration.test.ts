/**
 * Skilltree (LMS) Stufe 1 gegen eine echte MySQL und eine Skilltree-Attrappe (fetch): Einstellungen mit verschlüsseltem
 * Secret, Anfrage → Bestätigung → Fortschritt im Profil, Schutz vor fremden Konten, Token-Aufruf wie in der
 * SkillTree-Doku (client_credentials + proxy_user). Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, like, schema as s } from '@eudef/db'
import { berlinDate } from '@eudef/domain'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { runSkilltreeMilestones, setMilestoneLms } from '../../server/lib/skilltree-milestones.ts'
import { setMemberMilestone } from '../../server/lib/training.ts'
import {
  fetchProjectProgress,
  confirmSkilltreeLink, type Fetcher, forgetSkilltreeCache, loadStoredSkilltree, memberSkilltree, mySkilltree, probeSkilltreeLink,
  removeOwnSkilltreeLink, requestSkilltreeLink, saveSkilltreeSettings, SKILLTREE_SETTING_KEY, skilltreeAdminData, skilltreeDisplay,
  skilltreeCatalog, skilltreeDisplayToken, testSkilltree,
} from '../../server/lib/skilltree.ts'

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
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
    await db.delete(s.area).where(like(s.area.name, `${tag} %`))
    await pool.end()
  })

  it('ohne Einrichtung: nichts anzeigen, keine Anfrage möglich', async () => {
    await saveSkilltreeSettings(db, { id: ids.admin!, isSuperuser: true }, { enabled: false, url: '', projects: [] }, KEY)
    expect((await memberSkilltree(db, env, ids.muster!, { showUsername: true, isSelf: true })).enabled).toBe(false)
    await expect(requestSkilltreeLink(db, env, ids.muster!, 'muster.lms')).rejects.toBeInstanceOf(ServiceError)
  })

  it('Einstellungen nur Superuser; Secret verschlüsselt, bleibt bei leerem Feld', async () => {
    await expect(saveSkilltreeSettings(db, { id: ids.trainer!, isSuperuser: false }, { enabled: true, url: '', projects: [] }, KEY)).rejects.toBeInstanceOf(ServiceError)
    await saveSkilltreeSettings(db, { id: ids.admin!, isSuperuser: true }, {
      enabled: true, url: 'https://lms.example.invalid/', projects: [{ projectId: 'grund', name: 'Grundausbildung', areaId: null, secret: 'geheim-1' }],
    }, KEY)
    const stored = await loadStoredSkilltree(db)
    expect(stored.url).toBe('https://lms.example.invalid')
    expect(stored.projects[0]!.secretBox).toMatch(/^v1:/)
    expect(JSON.stringify(stored)).not.toContain('geheim-1')
    // erneut speichern ohne Secret: bleibt
    await saveSkilltreeSettings(db, { id: ids.admin!, isSuperuser: true }, {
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

    await confirmSkilltreeLink(db, { id: ids.trainer!, isSuperuser: false }, ids.muster!)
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

  it('lösen: danach wieder unverknüpft', async () => {
    await removeOwnSkilltreeLink(db, ids.muster!)
    expect((await mySkilltree(db, env, ids.muster!)).link).toBeNull()
    // jetzt darf jemand anderes das Konto anfragen
    await requestSkilltreeLink(db, env, ids.probe!, 'muster.lms')
    expect((await skilltreeAdminData(db, env)).requests.some(r => r.memberId === ids.probe)).toBe(true)
  })
})
