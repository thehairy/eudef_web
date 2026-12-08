import { expect, type Page, test } from '@playwright/test'
import { eq, inArray, schema as s } from '@eudef/db'
import { callsignOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Entwicklerportal › 06 Datenbank, Stufe 3: Verbindungen und Arma 3. In der Testumgebung gibt es keine zweite
 * Datenbank; die „Arma“-Verbindung zeigt deshalb mit denselben Zugangsdaten auf die Test-Datenbank. Geprüft wird der
 * Weg: Zugangsdaten im Portal speichern (vorher anmelden), eigener Pool je Verbindung, ?c=arma überall, Protokoll mit
 * Verbindung, Schreiben und Rückgängig über die zweite Verbindung. Die Einrichtung ändert eine gemeinsame Einstellung,
 * deshalb läuft der Haupttest nur im Desktop-Projekt.
 */

const DB_URL = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL ?? 'mysql://x:x@127.0.0.1:3306/x')
const creds = (() => {
  const u = new URL(DB_URL)
  return { host: u.hostname, port: u.port || '3306', database: decodeURIComponent(u.pathname.slice(1)), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password) }
})()

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(DB_URL)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

/** Gleiche Liste wie dev-dbwrite.spec.ts, damit parallele Läufe sich nichts wegnehmen */
async function allowWriters() {
  await withDb(async (db) => {
    const names = (['dbwriter', 'dbarma'] as const).flatMap(k => [1, 2].map(v => callsignOf(k, v as 1 | 2)))
    const ids = (await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.callsign, names))).map(m => m.id)
    const value = { ids }
    await db.insert(s.setting).values({ key: 'dev.dbWriters', value }).onDuplicateKeyUpdate({ set: { value } })
  })
}

async function setSql(page: Page, text: string) {
  await page.getByTestId('sql-input-cm').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(text)
  await page.keyboard.press('Escape')
}

test.describe('Entwicklerportal › Datenbank › Verbindungen und Arma 3', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  test('Arma einrichten, lesen, schreiben und zurücknehmen', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'ändert die gemeinsame Verbindungs-Einstellung')
    await reset('dbarma', info)
    await allowWriters()
    await withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))
    await login(page, 'dbarma', info)
    const name = `E2E-Arma ${info.project.name}-${Date.now()}`

    // Noch nicht eingerichtet: Hinweis und Sprung zu „Verbindungen“
    await page.goto('/entwickler/datenbank?c=arma')
    await expect(page.getByTestId('db-conn-arma')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('db-error')).toContainText('noch nicht eingerichtet')
    await page.getByTestId('db-conn-setup').click()
    const arma = page.getByTestId('db-conn-arma')
    await expect(page.getByTestId('db-connections')).toBeVisible()
    await expect(page.getByTestId('db-conn-arma-state')).toContainText('Noch nicht eingerichtet')

    // Falsches Passwort: der Server meldet sich an, lehnt ab und speichert nichts
    await page.getByTestId('db-conn-arma-host').fill(creds.host)
    await page.getByTestId('db-conn-arma-port').fill(creds.port)
    await page.getByTestId('db-conn-arma-database').fill(creds.database)
    await page.getByTestId('db-conn-arma-user').fill(creds.user)
    await page.getByTestId('db-conn-arma-password').fill(`${creds.password}-falsch`)
    await page.getByTestId('db-conn-arma-save').click()
    await expect(page.getByText('Verbindung klappt nicht', { exact: false }).first()).toBeVisible()
    await expect(page.getByTestId('db-conn-arma-state')).toContainText('Noch nicht eingerichtet')

    await page.getByTestId('db-conn-arma-password').fill(creds.password)
    await page.getByTestId('db-conn-arma-save').click()
    await expect(page.getByText('Verbindung klappt und ist gespeichert', { exact: false }).first()).toBeVisible()
    await expect(page.getByTestId('db-conn-arma-state')).toContainText('Eingerichtet')
    const view = await (await page.request.get('/api/dev/db/connections')).text()
    expect(view).not.toContain('passBox')
    const stored = await withDb(async db => (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))[0]?.value as { arma?: { passBox?: string } })
    expect(stored.arma?.passBox).toBeTruthy()
    await expect(arma).toHaveAttribute('aria-selected', 'true')

    // Lesen über die Arma-Verbindung: eigene gespeicherte Abfrage, Datagrid, Protokoll mit Verbindung
    expect((await page.request.post('/api/dev/db/saved?c=arma', { data: { name, sql: 'SELECT 1', shared: false } })).status()).toBe(200)
    const armaSaved = await (await page.request.get('/api/dev/db/saved?c=arma')).json() as { name: string }[]
    const portalSaved = await (await page.request.get('/api/dev/db/saved')).json() as { name: string }[]
    expect(armaSaved.map(q => q.name)).toContain(name)
    expect(portalSaved.map(q => q.name)).not.toContain(name)
    await page.goto(`/entwickler/datenbank?c=arma&tab=daten&t=db_saved_query&q=${encodeURIComponent(name)}`)
    await expect(page.getByTestId('db-row')).toHaveCount(1)
    await expect(page.getByTestId('db-connection')).toContainText(creds.database)

    // Schreiben: Probelauf, echt, in „Änderungen“ mit Verbindung, zurücknehmen
    await page.getByTestId('db-tab-sql').click()
    await expect(page).toHaveURL(/c=arma/)
    await page.getByTestId('db-write-start').click()
    await page.getByTestId('db-write-reason').fill('E2E: Arma-Verbindung prüfen')
    await page.getByTestId('db-write-go').click()
    await setSql(page, `UPDATE db_saved_query SET statement = 'SELECT 7' WHERE name = '${name}'`)
    await page.getByTestId('sql-run').click()
    const card = page.getByTestId('sql-write')
    await expect(card).toHaveAttribute('data-state', 'dryrun')
    await page.getByTestId('sql-write-commit').click()
    await expect(card).toHaveAttribute('data-state', 'done')

    await page.getByTestId('db-tab-aenderungen').click()
    const entry = page.getByTestId('db-write-entry').filter({ hasText: name }).first()
    await expect(entry.getByTestId('db-write-conn')).toHaveText('Arma 3')
    await entry.getByTestId('db-write-undo').click()
    await expect(entry.getByTestId('db-write-undone')).toBeVisible()
    const [row] = await withDb(db => db.select({ statement: s.dbSavedQuery.statement }).from(s.dbSavedQuery).where(eq(s.dbSavedQuery.name, name)))
    expect(row?.statement).toBe('SELECT 1')

    await page.getByTestId('db-tab-protokoll').click()
    await expect(page.getByTestId('db-log-entry').filter({ hasText: name }).first().getByTestId('db-log-conn')).toHaveText('Arma 3')

    // Zurück zum Portal: Reiter bleibt, Verbindung wechselt
    await page.getByTestId('db-conn-portal').click()
    await expect(page.getByTestId('db-conn-portal')).toHaveAttribute('aria-selected', 'true')
    await expect(page).not.toHaveURL(/c=arma/)
    await page.getByTestId('db-write-stop').click()
    await withDb(db => db.delete(s.dbSavedQuery).where(eq(s.dbSavedQuery.name, name)))
  })

  test('Ohne Schreib-Freigabe nur ansehen', async ({ page }, info) => {
    await reset('dbreader', info)
    await allowWriters()
    await login(page, 'dbreader', info)
    await page.goto('/entwickler/datenbank?tab=verbindungen')
    await expect(page.getByTestId('db-connections-readonly')).toBeVisible()
    await expect(page.getByTestId('db-conn-arma-host')).toBeDisabled()
    await expect(page.getByTestId('db-conn-arma-save')).toBeDisabled()
    const res = await page.request.put('/api/dev/db/connections', { data: { target: 'arma', remove: true } })
    expect(res.status()).toBe(403)
  })
})
