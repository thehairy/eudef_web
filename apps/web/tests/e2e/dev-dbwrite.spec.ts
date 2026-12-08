import { expect, type Page, test } from '@playwright/test'
import { eq, inArray, schema as s } from '@eudef/db'
import { callsignOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Entwicklerportal › 06 Datenbank, Stufe 2 (Schreiben). Geändert werden nur eigene Zeilen in db_saved_query
 * („E2E-Schreiben …“), damit kein anderer Test etwas merkt. Die Freigabeliste setzt der Test direkt in der Datenbank
 * (Schreibwart beider Läufe); der Lesewart ist Superuser, steht aber nicht drauf.
 */

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

async function allowWriters() {
  await withDb(async (db) => {
    // dbarma (dev-dbarma.spec.ts) gehört dazu, damit parallele Läufe sich die Liste nicht gegenseitig wegnehmen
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

async function startMode(page: Page) {
  await page.getByTestId('db-write-start').click()
  await page.getByTestId('db-write-reason').fill('E2E: eigene Testzeilen ändern')
  await page.getByTestId('db-write-go').click()
  await expect(page.getByTestId('db-write-bar')).toContainText('SCHREIBMODUS')
}

const savedNames = async (page: Page) => ((await (await page.request.get('/api/dev/db/saved')).json()) as { name: string }[]).map(q => q.name)

test.describe('Entwicklerportal › Datenbank schreiben', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  test('SQL-Konsole: Probelauf, ändern, rückgängig, Bestätigung, INSERT', async ({ page }, info) => {
    await reset('dbwriter', info)
    await allowWriters()
    await login(page, 'dbwriter', info)
    const stamp = `${info.project.name}-${Date.now()}`
    const name = `E2E-Schreiben ${stamp}`
    await withDb(db => db.delete(s.dbSavedQuery).where(eq(s.dbSavedQuery.name, name)))
    expect((await page.request.post('/api/dev/db/saved', { data: { name, sql: 'SELECT 1', shared: false } })).status()).toBe(200)

    await page.goto('/entwickler/datenbank?tab=sql')
    // Ohne Schreibmodus: abgelehnt wie in Stufe 1
    await setSql(page, `UPDATE db_saved_query SET name = '${name} B' WHERE name = '${name}'`)
    await expect(page.getByTestId('sql-head')).toContainText('READ ONLY')
    await expect(page.getByTestId('sql-hint')).toContainText('Schreibmodus …')
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-reason')).toContainText('Schreibmodus')

    // Im Schreibmodus sagt die Konsole das auch: Schild, Kopfzeile, Hinweiszeile, Rahmen
    await startMode(page)
    await expect(page.getByTestId('sql-write-mode')).toBeVisible()
    await expect(page.getByTestId('sql-card')).toHaveAttribute('data-write', 'on')
    await expect(page.getByTestId('sql-head')).toContainText('ändert als Portal-Benutzer')
    await expect(page.getByTestId('sql-head')).not.toContainText('READ ONLY')
    await expect(page.getByTestId('sql-hint')).toContainText('erst als Probelauf')
    await expect(page.getByTestId('sql-run')).toContainText('Probelauf')
    await page.getByTestId('sql-run').click()
    const card = page.getByTestId('sql-write')
    await expect(card).toHaveAttribute('data-state', 'dryrun')
    await expect(page.getByTestId('sql-write-meta')).toContainText('UPDATE db_saved_query · 1 Zeile')
    await expect(card.getByTestId('db-write-row')).toContainText(`${name} B`)
    expect(await savedNames(page)).toContain(name)

    await page.getByTestId('sql-write-commit').click()
    await expect(card).toHaveAttribute('data-state', 'done')
    expect(await savedNames(page)).toContain(`${name} B`)

    await page.getByTestId('sql-write-undo').click()
    await expect(page.getByText(/Änderung #\d+ zurückgenommen/).first()).toBeVisible()
    expect(await savedNames(page)).toContain(name)

    // Ohne WHERE: Tabellenname eintippen (hier nur prüfen, nicht ausführen)
    await setSql(page, 'DELETE FROM db_saved_query')
    await page.getByTestId('sql-run').click()
    await expect(card).toHaveAttribute('data-state', 'dryrun')
    await expect(page.getByTestId('sql-write-commit')).toBeDisabled()
    await page.getByTestId('sql-write-confirm').fill('falsch')
    await expect(page.getByTestId('sql-write-commit')).toBeDisabled()
    await page.getByTestId('sql-write-confirm').fill('db_saved_query')
    await expect(page.getByTestId('sql-write-commit')).toBeEnabled()

    // Struktur bleibt gesperrt, auch im Schreibmodus
    await setSql(page, 'DROP TABLE db_saved_query')
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-refused')).toHaveAttribute('data-verdict', 'blocked')

    // INSERT, dann in „Änderungen“ zurücknehmen
    await setSql(page, `INSERT INTO db_saved_query (name, statement) VALUES ('${name} neu', 'SELECT 2')`)
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-write-meta')).toContainText('INSERT db_saved_query · 1 Zeile')
    await page.getByTestId('sql-write-commit').click()
    await expect(card).toHaveAttribute('data-state', 'done')
    await page.getByTestId('db-tab-aenderungen').click()
    const entry = page.getByTestId('db-write-entry').filter({ hasText: `${name} neu` }).first()
    await expect(entry).toHaveAttribute('data-kind', 'insert')
    await entry.getByTestId('db-write-undo').click()
    await expect(entry.getByTestId('db-write-undone')).toBeVisible()
    expect(await savedNames(page)).not.toContain(`${name} neu`)

    // Schreibmodus beenden: Rückgängig geht dann nicht mehr
    await page.getByTestId('db-write-stop').click()
    await expect(page.getByTestId('db-write-start')).toBeVisible()
    await withDb(db => db.delete(s.dbSavedQuery).where(eq(s.dbSavedQuery.name, name)))
  })

  test('Datagrid: Feld ändern; Rückgängig nur, solange niemand weiter geändert hat', async ({ page }, info) => {
    await reset('dbwriter', info)
    await allowWriters()
    await login(page, 'dbwriter', info)
    const name = `E2E-Schreiben Grid ${info.project.name}-${Date.now()}`
    await page.request.post('/api/dev/db/saved', { data: { name, sql: 'SELECT 1', shared: false } })

    await page.goto(`/entwickler/datenbank?tab=daten&t=db_saved_query&q=${encodeURIComponent(name)}`)
    await startMode(page)
    await expect(page.getByTestId('db-row')).toHaveCount(1)
    await page.getByTestId('db-row-open').first().click()
    const drawer = page.getByTestId('db-drawer')
    const field = drawer.locator('[data-testid="db-edit-field"][data-col="statement"]')
    await expect(field).toHaveValue('SELECT 1')
    await field.fill('SELECT 42')
    await drawer.getByTestId('db-edit-save').click()
    await expect(page.getByText(/Gespeichert \(Änderung #\d+\)/).first()).toBeVisible()
    await expect(page.locator('[data-testid="db-row"] [data-col="statement"]').first()).toHaveText('SELECT 42')

    // Danach ändert „jemand anderes“ die Zeile: Rückgängig lehnt ab
    await withDb(db => db.update(s.dbSavedQuery).set({ statement: 'SELECT 43' }).where(eq(s.dbSavedQuery.name, name)))
    await page.goto('/entwickler/datenbank?tab=aenderungen')
    const entry = page.getByTestId('db-write-entry').filter({ hasText: 'SELECT 42' }).first()
    await expect(entry).toHaveAttribute('data-kind', 'edit')
    await entry.getByTestId('db-write-undo').click()
    await expect(page.getByText('seither geändert', { exact: false }).first()).toBeVisible()
    await expect(entry.getByTestId('db-write-undone')).toHaveCount(0)
    await page.getByTestId('db-write-stop').click()
    await withDb(db => db.delete(s.dbSavedQuery).where(eq(s.dbSavedQuery.name, name)))
  })

  test('Ohne Freigabe kein Schreibmodus, auch nicht für Superuser', async ({ page }, info) => {
    await reset('dbreader', info)
    await allowWriters()
    await login(page, 'dbreader', info)
    await page.goto('/entwickler/datenbank?tab=aenderungen')
    await expect(page.getByTestId('db-writers')).toContainText(callsignOf('dbwriter', 1))
    await expect(page.getByTestId('db-write-start')).toHaveCount(0)
    await expect(page.getByTestId('db-writer-add')).toHaveCount(0)
    const access = await (await page.request.get('/api/dev/db/write')).json() as { writer: boolean, canManage: boolean }
    expect(access).toMatchObject({ writer: false, canManage: false })
    expect((await page.request.post('/api/dev/db/write/mode', { data: { reason: 'Ich will auch' } })).status()).toBe(403)
    expect((await page.request.post('/api/dev/db/write/run', { data: { sql: 'DELETE FROM db_saved_query WHERE id = 0', dryRun: true } })).status()).toBe(403)
    expect((await page.request.put('/api/dev/db/write/writers', { data: { ids: [] } })).status()).toBe(403)
  })
})
