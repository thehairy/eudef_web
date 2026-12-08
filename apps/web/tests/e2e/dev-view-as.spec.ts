import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { and, desc, eq, schema } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, openNav, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Entwicklerportal › 08 Als Mitglied ansehen. Der „Betrachter“ (Superuser) sieht das Portal als der „Angesehene“
 * (Mitglied mit „Missionen erstellen“): Band oben, Dashboard und Rechte des Mitglieds, alles Ändernde lehnt der Server
 * ab, eine ungelesene Benachrichtigung bleibt ungelesen, Beenden stellt den Superuser wieder her. Andere Superuser
 * (hier der „Chef“ aus dem Grundbestand, nur gelesen) lassen sich nicht ansehen; Mitglieder kommen nicht hinein.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(url())
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

async function memberId(callsign: string): Promise<number> {
  return withDb(async (db) => {
    const [m] = await db.select({ id: schema.member.id }).from(schema.member).where(eq(schema.member.callsign, callsign))
    return m!.id
  })
}

/** Ungelesene Benachrichtigung nur für den Angesehenen (ohne Bestätigungspflicht) */
async function unreadNotice(callsign: string, title: string): Promise<number> {
  const id = await memberId(callsign)
  return withDb(async (db) => {
    const [res] = await db.insert(schema.notification).values({ kind: 'system', title, body: 'Nur für den Test.', requiresAck: false })
    await db.insert(schema.notificationReceipt).values({ notificationId: res.insertId, memberId: id })
    return res.insertId
  })
}

async function readAtOf(notificationId: number, callsign: string): Promise<Date | null> {
  const id = await memberId(callsign)
  return withDb(async (db) => {
    const [r] = await db.select({ readAt: schema.notificationReceipt.readAt }).from(schema.notificationReceipt)
      .where(and(eq(schema.notificationReceipt.notificationId, notificationId), eq(schema.notificationReceipt.memberId, id)))
    return r?.readAt ?? null
  })
}

async function dropNotice(notificationId: number) {
  await withDb(async (db) => {
    await db.delete(schema.notificationReceipt).where(eq(schema.notificationReceipt.notificationId, notificationId))
    await db.delete(schema.notification).where(eq(schema.notification.id, notificationId))
  })
}

/** Als Betrachter angemeldet, Ansicht über die Seite 08 starten */
async function startView(page: Page, info: TestInfo) {
  const viewed = who('viewed', info).callsign
  await login(page, 'viewer', info)
  await page.goto('/entwickler/ansicht')
  await expect(page.getByRole('heading', { name: 'Als Mitglied ansehen' })).toBeVisible()
  await page.getByTestId('view-as-search').fill(viewed)
  const person = page.getByTestId('view-as-person').filter({ hasText: viewed })
  await expect(person).toHaveCount(1)
  await person.click()
  const preview = page.getByTestId('view-as-preview')
  await expect(preview).toContainText(viewed.toUpperCase())
  await expect(preview.getByTestId('view-as-rights')).toContainText('Missionen erstellen')
  await page.getByTestId('view-as-start').click()
  await page.waitForURL(u => u.pathname === '/portal')
}

test.describe('Entwicklerportal › Als Mitglied ansehen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Dieselben Personen in allen Tests: nacheinander, sonst meldet reset() die anderen ab
  test.describe.configure({ mode: 'serial' })

  test('Ansicht starten: Band, Portal des Mitglieds, nur lesen, nichts gelesen, Beenden', async ({ page }, info) => {
    await reset('viewer', info)
    await reset('viewed', info)
    const viewer = who('viewer', info).callsign
    const viewed = who('viewed', info).callsign
    const title = `E2E-Ansicht ${info.project.name} ${Date.now().toString(36)}`
    const notice = await unreadNotice(viewed, title)
    try {
      await startView(page, info)

      // Band oben, auch auf dem Handy: Rufname, NUR LESEN, Restzeit, Beenden
      const banner = page.getByTestId('view-as-banner')
      await expect(banner).toBeVisible()
      await expect(banner.getByTestId('view-as-callsign')).toHaveText(viewed)
      await expect(banner).toContainText('Nur lesen')
      await expect(banner.getByTestId('view-as-left')).toHaveText(/noch (29|30) min/)
      await expect(banner.getByTestId('view-as-end')).toBeVisible()

      // Das Portal des Mitglieds: Wer bin ich laut Server, kein Entwickler-Knopf, Karte in der Seitenleiste
      const me = await (await page.request.get('/api/auth/me')).json()
      expect(me.member.callsign).toBe(viewed)
      expect(me.member.isSuperuser).toBe(false)
      expect(me.member.permissions).toContain('mission.create')
      expect(me.viewAs).toMatchObject({ callsign: viewed, viewer })
      await expect(page.getByTestId('dev-button')).toHaveCount(0)
      await openNav(page)
      const card = page.getByTestId('logged-in-as')
      await expect(card).toContainText('ANSICHT ALS')
      await expect(card).toContainText(viewed)
      await expect(card).toContainText(`Du bist ${viewer}`)

      // Die ungelesene Benachrichtigung ist zu sehen, bleibt aber ungelesen
      await page.goto('/portal/benachrichtigungen')
      await expect(page.getByTestId('notification-entry').filter({ hasText: title })).toBeVisible()
      const read = await page.request.post('/api/notifications/read', { data: { ids: [notice] } })
      expect(read.status()).toBe(403)
      const body = await read.json()
      expect(body.data.message).toContain('Nur lesen')
      expect(body.data.message).toContain(viewed)
      expect(await readAtOf(notice, viewed)).toBeNull()

      // Alles Ändernde wird abgelehnt: Online-Status, Abmelden, Push-Abo, neue Ansicht, Login
      expect((await page.request.post('/api/presence', { data: { active: true } })).status()).toBe(403)
      expect((await page.request.post('/api/auth/logout')).status()).toBe(403)
      expect((await page.request.post('/api/push/subscribe', { data: { endpoint: 'https://push.example.invalid/x', keys: { p256dh: 'x', auth: 'y' } } })).status()).toBe(403)
      expect((await page.request.post('/api/dev/view-as/start', { data: { memberId: await memberId(viewer) } })).status()).toBe(403)
      expect((await page.request.get('/auth/discord', { maxRedirects: 0 })).status()).toBe(403)
      // Superuser-Rechte sind in der Ansicht weg; das Entwicklerportal führt nur zu 08
      expect((await page.request.get('/api/dev/overview')).status()).toBe(403)
      await page.goto('/entwickler')
      await page.waitForURL(u => u.pathname === '/entwickler/ansicht')
      await expect(page.getByTestId('view-as-active')).toContainText(viewed)

      // Beenden: zurück zu 08, wieder Superuser, Band weg, Protokoll
      await page.getByTestId('view-as-banner').getByTestId('view-as-end').click()
      await page.waitForURL(u => u.pathname === '/entwickler/ansicht')
      await expect(page.getByTestId('view-as-banner')).toHaveCount(0)
      await expect(page.getByTestId('view-as-search')).toBeVisible()
      const back = await (await page.request.get('/api/auth/me')).json()
      expect(back.member.callsign).toBe(viewer)
      expect(back.member.isSuperuser).toBe(true)
      expect(back.viewAs).toBeNull()
      await expect(page.getByTestId('view-as-log').first()).toContainText(viewed)
      await expect(page.getByTestId('view-as-log').first()).toContainText(viewer)
      await expect(page.getByTestId('view-as-log').first()).toContainText('beendet')
      expect(await readAtOf(notice, viewed)).toBeNull()

      // Protokoll in der Datenbank: Start und Ende im Audit-Log
      const [viewerId, viewedId] = [await memberId(viewer), await memberId(viewed)]
      const actions = await withDb(async db => (await db.select({ action: schema.auditLog.action }).from(schema.auditLog)
        .where(and(eq(schema.auditLog.actorId, viewerId), eq(schema.auditLog.entityId, String(viewedId))))
        .orderBy(desc(schema.auditLog.id)).limit(2)).map(r => r.action))
      expect(actions).toEqual(['dev.viewAs.end', 'dev.viewAs.start'])

      // Übersicht: Kachel mit den Ansichten der letzten sieben Tage
      await page.goto('/entwickler')
      await expect(page.getByTestId('dev-tile').filter({ hasText: 'Als Mitglied ansehen' })).toContainText(/Ansichte?n? in 7 Tagen/)
    }
    finally {
      await dropNotice(notice)
    }
  })

  test('Abgelaufene Ansicht endet von selbst', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'nur im Desktop-Lauf')
    await reset('viewer', info)
    await reset('viewed', info)
    await startView(page, info)
    await expect(page.getByTestId('view-as-banner')).toBeVisible()
    // Ablauf in die Vergangenheit legen: Der Server beendet die Ansicht beim nächsten Aufruf selbst
    const viewer = await memberId(who('viewer', info).callsign)
    await withDb(async (db) => {
      const [v] = await db.select({ id: schema.devViewAs.id }).from(schema.devViewAs).where(eq(schema.devViewAs.viewerId, viewer)).orderBy(desc(schema.devViewAs.id)).limit(1)
      await db.update(schema.devViewAs).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.devViewAs.id, v!.id))
    })
    const me = await (await page.request.get('/api/auth/me')).json()
    expect(me.member.callsign).toBe(who('viewer', info).callsign)
    expect(me.viewAs).toBeNull()
    await page.goto('/entwickler/ansicht')
    await expect(page.getByTestId('view-as-banner')).toHaveCount(0)
    await expect(page.getByTestId('view-as-log').first()).toContainText('abgelaufen')
  })

  test('Andere Superuser lassen sich nicht ansehen', async ({ page }, info) => {
    await reset('viewer', info)
    const other = who('chief', info).callsign
    await login(page, 'viewer', info)
    await page.goto('/entwickler/ansicht')
    await page.getByTestId('view-as-search').fill(other)
    await expect(page.getByText('Niemand gefunden.')).toBeVisible()
    const res = await page.request.post('/api/dev/view-as/start', { data: { memberId: await memberId(other) } })
    expect(res.status()).toBe(403)
    expect((await res.json()).data.message).toContain('Andere Superuser')
    // Sich selbst auch nicht
    const self = await page.request.post('/api/dev/view-as/start', { data: { memberId: await memberId(who('viewer', info).callsign) } })
    expect(self.status()).toBe(403)
    const me = await (await page.request.get('/api/auth/me')).json()
    expect(me.viewAs).toBeNull()
  })

  test('Mitglieder ohne Superuser kommen nicht hinein', async ({ page }, info) => {
    await reset('viewed', info)
    await reset('viewer', info)
    await login(page, 'viewed', info)
    const start = await page.request.post('/api/dev/view-as/start', { data: { memberId: await memberId(who('viewer', info).callsign) } })
    expect(start.status()).toBe(403)
    expect((await page.request.get('/api/dev/view-as')).status()).toBe(403)
    expect((await page.request.get('/api/dev/view-as/members?q=E2E')).status()).toBe(403)
    expect((await page.request.post('/api/dev/view-as/end')).status()).toBe(403)
    await page.goto('/entwickler/ansicht')
    await page.waitForURL(u => u.pathname === '/portal')
  })
})
