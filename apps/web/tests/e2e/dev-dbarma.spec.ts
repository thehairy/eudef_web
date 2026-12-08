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
 * Verbindungen, Umbenennen, Entfernen und die alte einzelne Arma-Einstellung. Weil die Test-„Arma“ auf die
 * Portal-Datenbank zeigt, gelten dort die Portal-Regeln (keine Struktur). CREATE/DROP und Tabellen ohne Transaktionen
 * prüft ein eigener Test gegen eine zweite Datenbank (E2E_EXTERN_DATABASE, in der CI angelegt). Die Einrichtung ändert
 * eine gemeinsame Einstellung, deshalb laufen diese Tests nur im Desktop-Projekt.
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

/** Zweite Datenbank auf demselben Server, auf die der Test-Benutzer alle Rechte hat (CI: eudef_extern) */
const EXTERN_DB = process.env.E2E_EXTERN_DATABASE ?? ''

async function addConnection(page: Page, label: string, password = creds.password, database = creds.database) {
  await page.getByTestId('db-conn-new').click()
  await page.getByTestId('db-conn-label').fill(label)
  await page.getByTestId('db-conn-host').fill(creds.host)
  await page.getByTestId('db-conn-port').fill(creds.port)
  await page.getByTestId('db-conn-database').fill(database)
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
    // Die Test-„Arma“ zeigt auf die Portal-Datenbank: Struktur bleibt dort gesperrt
    await setSql(page, 'CREATE TABLE e2e_nie (id INT)')
    await expect(page.getByTestId('sql-run')).toContainText('Prüfen')
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-write-refused')).toHaveAttribute('data-verdict', 'blocked')
    await expect(page.getByTestId('sql-write-reason')).toContainText('zeigt auf die Portal-Datenbank')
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

  test('Weitere Datenbank: CREATE, Daten, Tabelle ohne Transaktionen, DROP', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'ändert die gemeinsame Verbindungs-Einstellung')
    test.skip(!EXTERN_DB, 'braucht eine zweite Datenbank (E2E_EXTERN_DATABASE)')
    const ext = new URL(DB_URL)
    ext.pathname = `/${EXTERN_DB}`
    const { pool: extPool } = openDb(ext.toString())
    const tables = async () => ((await extPool.query('SELECT TABLE_NAME AS t, ENGINE AS e FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE \'e2e\\_%\' ORDER BY 1')) as unknown as [{ t: string, e: string }[]])[0]
    try {
      await extPool.query('DROP TABLE IF EXISTS e2e_spieler, e2e_kiste')
      await reset('dbarma', info)
      await allowWriters()
      await withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))
      await login(page, 'dbarma', info)
      await page.goto('/entwickler/datenbank?tab=verbindungen')
      await addConnection(page, 'Extern', creds.password, EXTERN_DB)
      await expect(page.getByTestId('db-conn-item').and(page.locator('[data-key="extern"]')).getByTestId('db-conn-state')).toHaveText('Eingerichtet')

      await page.goto('/entwickler/datenbank?c=extern&tab=sql')
      const create = 'CREATE TABLE e2e_spieler (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(40) NOT NULL)'
      // Ohne Schreibmodus: verweist auf den Schreibmodus (nicht auf Migrationen)
      await setSql(page, create)
      await expect(page.getByTestId('sql-hint')).toContainText('nur im Schreibmodus')
      await page.getByTestId('sql-run').click()
      await expect(page.getByTestId('sql-reason')).toContainText('Schreibmodus')

      await page.getByTestId('db-write-start').click()
      await page.getByTestId('db-write-reason').fill('E2E: Struktur auf einer weiteren Datenbank')
      await page.getByTestId('db-write-go').click()
      await expect(page.getByTestId('sql-hint')).toContainText('ohne Probelauf')
      const card = page.getByTestId('sql-write')
      const confirmRun = async (state: 'check' | 'dryrun') => {
        await page.getByTestId('sql-run').click()
        await expect(card).toHaveAttribute('data-state', state)
        await expect(page.getByTestId('sql-write-commit')).toBeDisabled()
        await page.getByTestId('sql-write-confirm').fill(EXTERN_DB)
        await page.getByTestId('sql-write-commit').click()
        await expect(card).toHaveAttribute('data-state', 'done')
      }

      // CREATE: nur geprüft, dann mit Datenbanknamen ausgeführt
      await setSql(page, create)
      await expect(page.getByTestId('sql-run')).toContainText('Prüfen')
      await page.getByTestId('sql-run').click()
      await expect(card).toHaveAttribute('data-state', 'check')
      await expect(card).toHaveAttribute('data-kind', 'ddl')
      await expect(page.getByTestId('sql-write-note')).toContainText('kein Probelauf')
      expect(await tables()).toEqual([])
      await page.getByTestId('sql-write-confirm').fill(EXTERN_DB)
      await page.getByTestId('sql-write-commit').click()
      await expect(card).toHaveAttribute('data-state', 'done')
      expect((await tables()).map(t => t.t)).toEqual(['e2e_spieler'])
      // Das Schema kennt die neue Tabelle sofort
      const infoRes = await (await page.request.get('/api/dev/db/info?c=extern')).json() as { tables: { name: string }[] }
      expect(infoRes.tables.map(t => t.name)).toContain('e2e_spieler')

      // Einfaches INSERT: Vorher/Nachher und Rückgängig wie im Portal
      await setSql(page, 'INSERT INTO e2e_spieler (name) VALUES (\'Syn-Muster\'), (\'Syn-Probe\')')
      await page.getByTestId('sql-run').click()
      await expect(card).toHaveAttribute('data-kind', 'insert')
      await page.getByTestId('sql-write-commit').click()
      await expect(card).toHaveAttribute('data-state', 'done')
      await expect(page.getByTestId('sql-write-undo')).toBeVisible()

      // Freie Anweisung mit Join: Probelauf mit Zeilenzahl, ohne Rückgängig
      await setSql(page, 'UPDATE e2e_spieler a JOIN e2e_spieler b ON b.id = a.id SET a.name = CONCAT(a.name, \' X\') WHERE a.id > 0')
      await page.getByTestId('sql-run').click()
      await expect(card).toHaveAttribute('data-state', 'dryrun')
      await expect(card).toHaveAttribute('data-kind', 'raw')
      await expect(page.getByTestId('sql-write-count')).toContainText('2 Zeilen')
      await page.getByTestId('sql-write-commit').click()
      await expect(card).toHaveAttribute('data-state', 'done')
      expect(((await extPool.query('SELECT name FROM e2e_spieler ORDER BY id')) as unknown as [{ name: string }[]])[0].map(r => r.name)).toEqual(['Syn-Muster X', 'Syn-Probe X'])

      // Tabelle ohne Transaktionen (MyISAM): kein Probelauf, auch nicht für ein einfaches INSERT
      await setSql(page, 'CREATE TABLE e2e_kiste (id INT PRIMARY KEY, n INT) ENGINE=MyISAM')
      await confirmRun('check')
      await setSql(page, 'INSERT INTO e2e_kiste (id, n) VALUES (1, 5)')
      await page.getByTestId('sql-run').click()
      await expect(card).toHaveAttribute('data-state', 'check')
      await expect(page.getByTestId('sql-write-note')).toContainText('MyISAM')
      expect(((await extPool.query('SELECT COUNT(*) AS n FROM e2e_kiste')) as unknown as [{ n: number }[]])[0][0]!.n).toBe(0)
      await page.getByTestId('sql-write-confirm').fill(EXTERN_DB)
      await page.getByTestId('sql-write-commit').click()
      await expect(card).toHaveAttribute('data-state', 'done')

      // Immer gesperrt: ganze Datenbanken, und die Portal-Datenbank über diese Verbindung
      await setSql(page, `DROP DATABASE ${EXTERN_DB}`)
      await page.getByTestId('sql-run').click()
      await expect(page.getByTestId('sql-write-reason')).toContainText('Hoster')
      await setSql(page, `DROP TABLE \`${creds.database}\`.db_saved_query`)
      await page.getByTestId('sql-run').click()
      await expect(page.getByTestId('sql-write-reason')).toContainText('Verbindung „Portal“')

      // Aufräumen per DROP; in „Änderungen“ als Struktur ohne Rückgängig
      await setSql(page, 'DROP TABLE e2e_spieler, e2e_kiste')
      await confirmRun('check')
      expect(await tables()).toEqual([])
      await page.getByTestId('db-tab-aenderungen').click()
      const drop = page.getByTestId('db-write-entry').filter({ hasText: 'DROP TABLE e2e_spieler, e2e_kiste' }).first()
      await expect(drop).toHaveAttribute('data-kind', 'ddl')
      await expect(drop.getByTestId('db-write-no-undo')).toBeVisible()
      await page.getByTestId('db-write-stop').click()
    }
    finally {
      await extPool.query('DROP TABLE IF EXISTS e2e_spieler, e2e_kiste').catch(() => {})
      await extPool.end()
      await withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'dev.dbConnections')))
    }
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
