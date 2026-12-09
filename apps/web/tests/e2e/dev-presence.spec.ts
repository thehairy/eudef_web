import { expect, test } from '@playwright/test'
import { and, eq, schema } from '@eudef/db'
import { hasDb, login, openNav, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Entwicklerportal › 11 Im Portal. Der „Portalgast“ (Mitglied) ist im Portal unterwegs, der „Portalwächter“ (Superuser)
 * sieht Seite und Reiter, die Spur, bei Personalakten nur „anderes Mitglied“, und kann Tabs mit altem Stand zum Neuladen
 * auffordern (die nächste Herzschlag-Antwort sagt `reload`). Mitglieder kommen nicht an die Daten.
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

test.describe('Entwicklerportal › 05 Im Portal', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Seite, Reiter, Spur, Personalakte ohne Namen, alter Stand und Neuladen', async ({ browser }, info) => {
    const watcher = await reset('portalwatch', info)
    const guest = await reset('portalgast', info)
    await withDb(async (db) => {
      await db.delete(schema.presenceClient).where(eq(schema.presenceClient.memberId, guest.memberId!))
      await db.delete(schema.presenceTrail).where(eq(schema.presenceTrail.memberId, guest.memberId!))
    })

    /* Der Gast öffnet sein Profil und wechselt den Reiter */
    const g = await browser.newPage()
    await login(g, 'portalgast', info)
    await g.goto('/portal/profil')
    const tabs = g.getByRole('tablist').first().getByRole('tab')
    await expect(tabs.nth(1)).toBeVisible()
    const second = (await tabs.nth(1).innerText()).replace(/\s+/g, ' ').replace(/\s*\(\d+\)\s*$/, '').replace(/\s+\d+$/, '').trim()
    await tabs.nth(1).click()
    await expect.poll(() => withDb(async (db) => {
      const [c] = await db.select({ path: schema.presenceClient.path, tab: schema.presenceClient.tab }).from(schema.presenceClient)
        .where(eq(schema.presenceClient.memberId, guest.memberId!))
      return c ? `${c.path}|${c.tab}` : ''
    }), { timeout: 15_000 }).toBe(`/portal/profil|${second}`)

    /* Der Wächter sieht Ort und Reiter */
    const w = await browser.newPage()
    await login(w, 'portalwatch', info)
    await w.goto('/entwickler/im-portal')
    const row = w.getByTestId('presence-row').filter({ hasText: guest.callsign })
    await expect(row.getByTestId('presence-place')).toContainText('Mein Profil')
    await expect(row.getByTestId('presence-tab')).toHaveText(second)

    /* Personalakte eines anderen: nur „anderes Mitglied“, in der Datenbank ohne Kennung */
    await g.goto(`/portal/mitglieder/${watcher.memberId}`)
    await expect.poll(() => withDb(async (db) => {
      const [c] = await db.select({ path: schema.presenceClient.path }).from(schema.presenceClient).where(eq(schema.presenceClient.memberId, guest.memberId!))
      return c?.path ?? ''
    }), { timeout: 15_000 }).toBe('/portal/mitglieder/:id')
    await w.reload()
    await expect(row.getByTestId('presence-place')).toContainText('Personalakte (anderes Mitglied)')
    await expect(row.getByTestId('presence-place')).not.toContainText(watcher.callsign)

    /* Schublade mit Spur: Profil und Personalakte */
    await row.click()
    const drawer = w.getByTestId('presence-drawer')
    await expect(drawer.getByTestId('presence-trail')).toContainText('Mein Profil')
    await expect(drawer.getByTestId('presence-trail')).toContainText('Personalakte (anderes Mitglied)')
    await w.keyboard.press('Escape')

    /* Ein zweiter Tab des Gasts läuft noch mit altem Stand */
    const clientId = `e2e-alt-${info.project.name}`
    await withDb(db => db.insert(schema.presenceClient).values({
      memberId: guest.memberId!, clientId, startedAt: new Date(), lastSeenAt: new Date(), lastActiveAt: new Date(),
      path: '/portal', tab: null, placeSince: new Date(), build: 'alter-stand-e2e',
    }))
    await w.reload()
    await expect(row.getByTestId('presence-old-chip')).toBeVisible()
    const old = w.getByTestId('presence-old')
    await expect(old).toContainText(guest.callsign)
    const beat = () => g.request.post('/api/presence', { data: { active: true, client: clientId, path: '/portal', build: 'alter-stand-e2e' } }).then(r => r.json() as Promise<{ reload: boolean }>)
    expect((await beat()).reload).toBe(false)
    await old.getByTestId('presence-nudge').click()
    await expect(old).toContainText('Aufgefordert')
    expect((await beat()).reload).toBe(true)
    const [nudged] = await withDb(db => db.select({ at: schema.presenceClient.nudgedAt }).from(schema.presenceClient)
      .where(and(eq(schema.presenceClient.memberId, guest.memberId!), eq(schema.presenceClient.clientId, clientId))))
    expect(nudged?.at).toBeTruthy()

    /* Übersicht: Kachel „Im Portal“ */
    await w.goto('/entwickler')
    await expect(w.getByTestId('dev-tile').filter({ hasText: 'Im Portal' })).toContainText('online')

    /* Navigation in Gruppen: Betrieb (02–05), Entwicklung (06–09), Daten (10–11) */
    await openNav(w)
    const nav = w.getByRole('navigation', { name: 'Entwicklerportal-Navigation' })
    await expect(nav.getByTestId('nav-heading')).toHaveText(['Betrieb', 'Entwicklung', 'Daten'])
    await expect(nav.getByRole('link', { name: '05 Im Portal' })).toBeVisible()
    await expect(nav.getByRole('link', { name: '11 Als Mitglied ansehen' })).toBeVisible()

    /* Mitglieder kommen nicht an die Daten */
    expect((await g.request.get('/api/dev/presence')).status()).toBe(403)
    await g.close()
    await w.close()
  })
})
