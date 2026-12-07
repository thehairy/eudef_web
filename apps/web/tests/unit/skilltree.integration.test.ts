/**
 * Skilltree (LMS) Stufe 1 gegen eine echte MySQL und eine Skilltree-Attrappe (fetch): Einstellungen mit verschlüsseltem
 * Secret, Anfrage → Bestätigung → Fortschritt im Profil, Schutz vor fremden Konten, Token-Aufruf wie in der
 * SkillTree-Doku (client_credentials + proxy_user). Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, like, schema as s } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import {
  confirmSkilltreeLink, type Fetcher, forgetSkilltreeCache, loadStoredSkilltree, memberSkilltree, mySkilltree, probeSkilltreeLink,
  removeOwnSkilltreeLink, requestSkilltreeLink, saveSkilltreeSettings, SKILLTREE_SETTING_KEY, skilltreeAdminData, testSkilltree,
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
      return Response.json({ projectName: 'Grund', skillsLevel: known ? 3 : 0, totalLevels: 5, points: known ? 1240 : 0, totalPoints: 2000, subjects: [{ subject: 'Funk', points: known ? 45 : 0, totalPoints: 100 }] })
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
    await db.delete(s.member).where(like(s.member.callsign, `${tag}-%`))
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
      enabled: true, url: 'https://lms.example.invalid/', projects: [{ projectId: 'grund', name: 'Grundausbildung', clientId: '', areaId: null, secret: 'geheim-1' }],
    }, KEY)
    const stored = await loadStoredSkilltree(db)
    expect(stored.url).toBe('https://lms.example.invalid')
    expect(stored.projects[0]!.secretBox).toMatch(/^v1:/)
    expect(JSON.stringify(stored)).not.toContain('geheim-1')
    // erneut speichern ohne Secret: bleibt
    await saveSkilltreeSettings(db, { id: ids.admin!, isSuperuser: true }, {
      enabled: true, url: 'https://lms.example.invalid', projects: [{ projectId: 'grund', name: 'Grundausbildung', clientId: '', areaId: null }],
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
    expect(res.projects[0]).toMatchObject({ projectId: 'grund', level: 3, totalLevels: 5, points: 1240, totalPoints: 2000, subjects: [{ name: 'Funk', points: 45, totalPoints: 100 }] })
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

  it('lösen: danach wieder unverknüpft', async () => {
    await removeOwnSkilltreeLink(db, ids.muster!)
    expect((await mySkilltree(db, env, ids.muster!)).link).toBeNull()
    // jetzt darf jemand anderes das Konto anfragen
    await requestSkilltreeLink(db, env, ids.probe!, 'muster.lms')
    expect((await skilltreeAdminData(db, env)).requests.some(r => r.memberId === ids.probe)).toBe(true)
  })
})
