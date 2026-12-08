import { expect, type Page, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { allowDbWriters } from './support/db-writers.ts'
import { encryptSecret } from '../../server/lib/secret-box.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Entwicklerportal › 06 Datenbank, Stufe 3: weitere Verbindungen (z. B. Arma 3). In der Testumgebung gibt es keine
 * zweite Datenbank; die Verbindungen zeigen deshalb mit denselben Zugangsdaten auf die Test-Datenbank. Geprüft wird der
 * Weg: Zugangsdaten im Portal speichern (vorher anmelden), Schlüssel aus dem Namen, eigener Pool je Verbindung,
 * ?c=<schlüssel> überall, Protokoll mit Verbindung, Schreiben und Rückgängig über die zweite Verbindung, mehrere
 * Verbindungen, Umbenennen, Entfernen und die alte einzelne Arma-Einstellung. Die Einrichtung ändert eine gemeinsame
 * Einstellung, deshalb laufen diese Tests nur im Desktop-Projekt.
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

const E2E_SECRET_KEY = 'e2e-schluessel-nur-fuer-browser-tests-0123456789'
const storedConfig = () => withDb(async db => (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))[0]?.value as { arma?: unknown, connections?: { key: string, label: string, passBox?: string }[] } | undefined)

async function addConnection(page: Page, label: string, password = creds.password) {
  await page.getByTestId('db-conn-new').click()
  await page.getByTestId('db-conn-label').fill(label)
  await page.getByTestId('db-conn-host').fill(creds.host)
  await page.getByTestId('db-conn-port').fill(creds.port)
  await page.getByTestId('db-conn-database').fill(creds.database)
  await page.getByTestId('db-conn-user').fill(creds.user)
  await page.getByTestId('db-conn-password').fill(password)
  await page.getByTestId('db-conn-save').click()
}

/** Gemeinsame Schreib-Liste aller Specs (support/db-writers.ts) */
const allowWriters = allowDbWriters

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
    await page.goto('/entwickler/datenbank?c=arma-3')
    await expect(page.getByTestId('db-error')).toContainText('nicht eingerichtet')
    await page.getByTestId('db-conn-setup').click()
    await expect(page.getByTestId('db-connections')).toBeVisible()
    await expect(page.getByTestId('db-conn-item')).toHaveCount(0)

    // Falsches Passwort: der Server meldet sich an, lehnt ab und speichert nichts
    await addConnection(page, 'Arma 3', `${creds.password}-falsch`)
    await expect(page.getByText('Verbindung klappt nicht', { exact: false }).first()).toBeVisible()
    await expect(page.getByTestId('db-conn-item')).toHaveCount(0)

    await page.getByTestId('db-conn-password').fill(creds.password)
    await page.getByTestId('db-conn-save').click()
    await expect(page.getByText('Verbindung klappt und ist gespeichert', { exact: false }).first()).toBeVisible()
    const item = page.getByTestId('db-conn-item').and(page.locator('[data-key="arma-3"]'))
    await expect(item.getByTestId('db-conn-state')).toHaveText('Eingerichtet')
    const view = await (await page.request.get('/api/dev/db/connections')).text()
    expect(view).not.toContain('passBox')
    const stored = await storedConfig()
    expect(stored?.connections?.[0]).toMatchObject({ key: 'arma-3', label: 'Arma 3' })
    expect(stored?.connections?.[0]?.passBox).toBeTruthy()
    // Der Umschalter kennt die neue Verbindung; die Adresse zeigt schon auf sie
    await expect(page.getByTestId('db-pick-arma-3')).toHaveText('Arma 3')
    await expect(page.getByTestId('db-pick-arma-3')).toHaveAttribute('aria-selected', 'true')

    // Lesen über die Arma-Verbindung: eigene gespeicherte Abfrage, Datagrid, Protokoll mit Verbindung
    expect((await page.request.post('/api/dev/db/saved?c=arma-3', { data: { name, sql: 'SELECT 1', shared: false } })).status()).toBe(200)
    const armaSaved = await (await page.request.get('/api/dev/db/saved?c=arma-3')).json() as { name: string }[]
    const portalSaved = await (await page.request.get('/api/dev/db/saved')).json() as { name: string }[]
    expect(armaSaved.map(q => q.name)).toContain(name)
    expect(portalSaved.map(q => q.name)).not.toContain(name)
    // Die Zeilen müssen bei der Arma-Verbindung abgefragt werden (die Test-„Arma“ ist dieselbe DB, deshalb am Aufruf prüfen)
    const rowsCall = page.waitForRequest(r => r.url().includes('/api/dev/db/tables/db_saved_query/rows'))
    await page.goto(`/entwickler/datenbank?c=arma-3&tab=daten&t=db_saved_query&q=${encodeURIComponent(name)}`)
    expect(new URL((await rowsCall).url()).searchParams.get('c')).toBe('arma-3')
    await expect(page.getByTestId('db-row')).toHaveCount(1)
    await expect(page.getByTestId('db-connection')).toContainText(creds.database)

    // Schreiben: Probelauf, echt, in „Änderungen“ mit Verbindung, zurücknehmen
    await page.getByTestId('db-tab-sql').click()
    await expect(page).toHaveURL(/c=arma-3/)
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
    await page.getByTestId('db-pick-portal').click()
    await expect(page.getByTestId('db-pick-portal')).toHaveAttribute('aria-selected', 'true')
    await expect(page).not.toHaveURL(/c=arma/)
    await page.getByTestId('db-write-stop').click()
    await withDb(db => db.delete(s.dbSavedQuery).where(eq(s.dbSavedQuery.name, name)))
  })

  test('Mehrere Verbindungen: anlegen, umbenennen (Schlüssel bleibt), entfernen', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'ändert die gemeinsame Verbindungs-Einstellung')
    await reset('dbarma', info)
    await allowWriters()
    await withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))
    await login(page, 'dbarma', info)
    await page.goto('/entwickler/datenbank?tab=verbindungen')

    await addConnection(page, 'Arma 3')
    await expect(page.getByTestId('db-conn-item')).toHaveCount(1)
    await addConnection(page, 'Mods & Skripte')
    await expect(page.getByTestId('db-conn-item')).toHaveCount(2)
    // Gleicher Name geht nicht
    await addConnection(page, 'arma 3')
    await expect(page.getByText('gibt es schon', { exact: false }).first()).toBeVisible()
    await page.getByTestId('db-conn-cancel').click()
    await expect(page.getByTestId('db-pick-arma-3')).toBeVisible()
    await expect(page.getByTestId('db-pick-mods-skripte')).toBeVisible()

    // Umbenennen: Passwort leer lassen (gleicher Benutzer), Schlüssel bleibt
    const mods = page.getByTestId('db-conn-item').and(page.locator('[data-key="mods-skripte"]'))
    await mods.getByTestId('db-conn-edit').click()
    await page.getByTestId('db-conn-label').fill('Server-Skripte')
    await page.getByTestId('db-conn-save').click()
    await expect(page.getByText('Verbindung klappt und ist gespeichert', { exact: false }).first()).toBeVisible()
    await expect(page.getByTestId('db-pick-mods-skripte')).toHaveText('Server-Skripte')

    // Wechseln: Daten über die zweite Verbindung
    await mods.getByTestId('db-conn-open').click()
    await expect(page).toHaveURL(/c=mods-skripte/)
    await expect(page.getByTestId('db-pick-mods-skripte')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('db-connection')).toContainText(creds.database)

    // Entfernen mit Rückfrage; danach meldet ?c= die fehlende Verbindung
    await page.getByTestId('db-tab-verbindungen').click()
    await mods.getByTestId('db-conn-remove').click()
    await mods.getByTestId('db-conn-remove-confirm').click()
    await expect(page.getByTestId('db-conn-item')).toHaveCount(1)
    await expect(page.getByTestId('db-pick-mods-skripte')).toHaveCount(0)
    expect((await storedConfig())?.connections?.map(c => c.key)).toEqual(['arma-3'])
    await page.goto('/entwickler/datenbank?c=mods-skripte')
    await expect(page.getByTestId('db-error')).toContainText('nicht eingerichtet')
  })

  test('Alte einzelne Arma-Einstellung gilt als Verbindung „arma“ und wandert beim Speichern in die Liste', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'ändert die gemeinsame Verbindungs-Einstellung')
    await reset('dbarma', info)
    await allowWriters()
    const legacy = { arma: { host: creds.host, port: Number(creds.port), database: creds.database, user: creds.user, passBox: encryptSecret(E2E_SECRET_KEY, creds.password) } }
    await withDb(db => db.insert(s.setting).values({ key: 'dev.dbConnections', value: legacy }).onDuplicateKeyUpdate({ set: { value: legacy } }))
    await login(page, 'dbarma', info)

    await page.goto('/entwickler/datenbank?c=arma&tab=daten&t=db_saved_query')
    await expect(page.getByTestId('db-pick-arma')).toHaveText('Arma 3')
    await expect(page.getByTestId('db-pick-arma')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('db-error')).toHaveCount(0)

    await page.getByTestId('db-tab-verbindungen').click()
    const arma = page.getByTestId('db-conn-item').and(page.locator('[data-key="arma"]'))
    await arma.getByTestId('db-conn-edit').click()
    await page.getByTestId('db-conn-save').click()
    await expect(page.getByText('Verbindung klappt und ist gespeichert', { exact: false }).first()).toBeVisible()
    const stored = await storedConfig()
    expect(stored?.arma).toBeUndefined()
    expect(stored?.connections?.map(c => [c.key, c.label])).toEqual([['arma', 'Arma 3']])
    await withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))
  })

  test('Ohne Schreib-Freigabe nur ansehen', async ({ page }, info) => {
    await reset('dbreader', info)
    await allowWriters()
    await login(page, 'dbreader', info)
    await page.goto('/entwickler/datenbank?tab=verbindungen')
    await expect(page.getByTestId('db-connections-readonly')).toBeVisible()
    await expect(page.getByTestId('db-conn-new')).toHaveCount(0)
    await expect(page.getByTestId('db-conn-edit')).toHaveCount(0)
    const res = await page.request.put('/api/dev/db/connections', { data: { target: 'external', key: 'arma', remove: true } })
    expect(res.status()).toBe(403)
  })
})
