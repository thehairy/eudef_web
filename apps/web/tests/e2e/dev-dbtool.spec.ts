import { expect, type Page, test } from '@playwright/test'
import { hasDb, login, reset, who } from './support/login.ts'

/**
 * Entwicklerportal › 06 Datenbank, Werkzeug Stufe 1 (nur lesen): Datagrid mit Suche, Filter, Zeile, Bezügen und
 * geschützten Spalten; SQL-Konsole mit erlaubter, abgelehnter und gesperrter Anweisung; gespeicherte Abfrage;
 * Protokoll. Ein Mitglied ohne Superuser bekommt überall 403.
 */
/** SQL in den CodeMirror-Editor setzen: alles markieren, löschen, einfügen (fill() trifft auf dem Handy nicht alles) */
async function setSql(page: Page, text: string) {
  await page.getByTestId('sql-input-cm').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Delete')
  await page.keyboard.insertText(text)
  await page.keyboard.press('Escape')
}

test.describe('Entwicklerportal › Datenbank-Werkzeug', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  test('Datagrid: Tabelle wählen, suchen, filtern, Zeile öffnen, Schema', async ({ page }, info) => {
    await reset('sqlkeeper', info)
    await login(page, 'sqlkeeper', info)
    const me = who('sqlkeeper', info).callsign
    await page.goto('/entwickler/datenbank?tab=daten')
    await expect(page.getByText('Links eine Tabelle wählen.')).toBeVisible()

    await page.getByTestId('db-table-search').fill('member')
    await page.locator('[data-testid="db-table-item"][data-table="member"]').click()
    await expect(page).toHaveURL(/tab=daten.*t=member/)
    await expect(page.getByTestId('db-grid-table')).toHaveText('member')
    await expect(page.getByTestId('db-grid-total')).toContainText('Zeile')

    // Suche über die Textspalten
    await page.getByTestId('db-grid-search').fill(me)
    await expect(page).toHaveURL(/q=E2E-Abfragewart/)
    await expect(page.getByTestId('db-row')).toHaveCount(1)
    await expect(page.getByTestId('db-grid-range')).toContainText('von 1')

    // Zeile öffnen: alle Felder, Link zur Personalakte, Verweise auf die Zeile
    await page.getByTestId('db-row-open').first().click()
    const drawer = page.getByTestId('db-drawer')
    await expect(drawer).toBeVisible()
    await expect(drawer.getByTestId('db-drawer-field').filter({ hasText: 'callsign' })).toContainText(me)
    await expect(drawer.getByRole('link', { name: /Personalakte öffnen/ })).toBeVisible()
    await expect(drawer.getByTestId('db-drawer-ref').first()).toBeVisible()
    await drawer.getByRole('button', { name: 'Zeile schließen' }).click()
    await expect(drawer).toHaveCount(0)

    // Filter statt Suche
    await page.getByTestId('db-grid-search').fill('')
    await expect(page).not.toHaveURL(/q=/)
    await page.getByTestId('db-filter-open').click()
    await page.getByTestId('db-filter-column').selectOption('callsign')
    await page.getByTestId('db-filter-op').selectOption('eq')
    await page.getByTestId('db-filter-value').fill(me)
    await page.getByTestId('db-filter-add').click()
    await expect(page.getByTestId('db-filter-chip')).toContainText('callsign')
    await expect(page).toHaveURL(/f=callsign/)
    await expect(page.getByTestId('db-row')).toHaveCount(1)

    // Sprung ins Schema und zurück
    await page.getByTestId('db-to-schema').click()
    await expect(page).toHaveURL(/tab=schema.*t=member/)
    await expect(page.getByTestId('db-schema-head')).toContainText('member')
    expect(await page.getByTestId('db-schema-col').count()).toBeGreaterThan(5)
    await expect(page.getByTestId('db-rel-in').first()).toBeVisible()
    await page.getByTestId('db-schema-create').click()
    await expect(page.getByTestId('db-schema-create-sql')).toContainText('CREATE TABLE')
    await page.getByTestId('db-schema-browse').click()
    await expect(page).toHaveURL(/tab=daten.*t=member/)
    await expect(page.getByTestId('db-grid-table')).toHaveText('member')
  })

  test('Geschützte Spalten kommen nie im Browser an', async ({ page }, info) => {
    await reset('sqlkeeper', info)
    await login(page, 'sqlkeeper', info)
    await page.goto('/entwickler/datenbank?tab=daten&t=session')
    await expect(page.getByTestId('db-grid-table')).toHaveText('session')
    await expect(page.locator('[data-testid="db-col-head"][data-col="id_hash"]')).toContainText('geschützt')
    await expect(page.locator('[data-testid="db-row"] [data-col="id_hash"]').first()).toHaveText('geschützt')
    const res = await page.request.get('/api/dev/db/tables/session/rows')
    expect(res.status()).toBe(200)
    const body = await res.json() as { columns: { name: string }[], rows: unknown[][] }
    const i = body.columns.findIndex(c => c.name === 'id_hash')
    expect(i).toBeGreaterThanOrEqual(0)
    expect(body.rows.every(r => r[i] === null)).toBe(true)
  })

  test('SQL-Konsole: lesen, abgelehnt, gesperrt, gespeicherte Abfrage, Protokoll', async ({ page }, info) => {
    await reset('sqlkeeper', info)
    await login(page, 'sqlkeeper', info)
    const me = who('sqlkeeper', info).callsign
    // Das Protokoll bleibt über Läufe hinweg: eigene Marke je Lauf
    const stamp = `t${Date.now()}`
    await page.goto('/entwickler/datenbank?tab=sql')
    const editor = page.getByTestId('sql-input-cm')
    await expect(editor).toBeVisible()

    // Erlaubt: SELECT läuft, LIMIT wird ergänzt
    await setSql(page, `SELECT id, callsign FROM member WHERE callsign = '${me}'`)
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-result-meta')).toContainText('1 Zeile')
    await expect(page.getByTestId('sql-row')).toContainText(me)

    // Erklären
    await page.getByTestId('sql-explain').click()
    await expect(page.getByTestId('sql-result')).toContainText('PLAN')

    // Schreiben ist in Stufe 1 abgelehnt
    await setSql(page, `UPDATE member SET callsign = '${stamp}' WHERE callsign = '${me}'`)
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-refused')).toHaveAttribute('data-verdict', 'refused')
    await expect(page.getByTestId('sql-reason')).toContainText('Schreibmodus')

    // DDL ist gesperrt
    await setSql(page, `DROP TABLE member_${stamp}`)
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-refused')).toHaveAttribute('data-verdict', 'blocked')

    // Geschützte Spalte
    await setSql(page, 'SELECT id_hash FROM session')
    await page.getByTestId('sql-run').click()
    await expect(page.getByTestId('sql-refused')).toHaveAttribute('data-verdict', 'refused')
    await expect(page.getByTestId('sql-reason')).toContainText('id_hash')

    // Gespeicherte Abfrage: anlegen, laden, löschen
    await setSql(page, `SELECT callsign FROM member WHERE callsign = '${me}'`)
    await page.getByTestId('sql-save-open').click()
    await page.getByTestId('sql-save-name').fill(`Eigene Akte ${me}`)
    await page.getByTestId('sql-save').click()
    const saved = page.getByTestId('sql-saved').filter({ hasText: `Eigene Akte ${me}` })
    await expect(saved).toBeVisible()
    await setSql(page, 'SELECT 1')
    await saved.getByTestId('sql-saved-load').click()
    await expect(editor).toContainText(`WHERE callsign = '${me}'`)
    await saved.getByTestId('sql-saved-delete').click()
    await expect(saved).toHaveCount(0)

    // Protokoll: alles da, auch Abgelehntes und Gesperrtes, filterbar
    await page.getByTestId('db-tab-protokoll').click()
    const entries = page.getByTestId('db-log-entry')
    await expect(entries.first()).toBeVisible()
    await page.getByTestId('db-log-member').selectOption({ label: me })
    await page.getByTestId('db-log-search').fill(`callsign = '${stamp}'`)
    await expect(entries).toHaveCount(1)
    await expect(entries.first()).toHaveAttribute('data-kind', 'refused')
    await expect(page.getByTestId('db-log-note')).toContainText('Schreibmodus')
    await page.getByTestId('db-log-search').fill(`DROP TABLE member_${stamp}`)
    await expect(entries).toHaveCount(1)
    await expect(entries.first()).toHaveAttribute('data-kind', 'blocked')
    await page.getByTestId('db-log-kind').selectOption('read')
    await page.getByTestId('db-log-search').fill('')
    await expect(entries.first()).toBeVisible()
    // Auf die gefilterte Liste warten statt den alten Stand einmal zu lesen
    await expect(entries.and(page.locator(':not([data-kind="read"])'))).toHaveCount(0)
    await expect(entries.first()).toHaveAttribute('data-kind', 'read')

    // Übersicht zeigt das Neueste
    await page.getByTestId('db-tab-uebersicht').click()
    await expect(page.getByTestId('db-log-entry').first()).toBeVisible()
  })

  test('Datensatz: alles zu einem Mitglied und zu einer Mission', async ({ page }, info) => {
    await reset('sqlkeeper', info)
    await login(page, 'sqlkeeper', info)
    const me = who('sqlkeeper', info).callsign

    // Mitglied: suchen, wählen; die eigene Sitzung hängt dran, ihr Schlüssel bleibt geschützt
    await page.goto('/entwickler/datenbank?tab=datensatz')
    await expect(page.getByTestId('db-bundle-preset-member')).toBeVisible()
    await page.getByTestId('db-bundle-search').fill(me)
    await page.getByTestId('db-bundle-hit').filter({ hasText: me }).click()
    await expect(page).toHaveURL(/tab=datensatz.*root=member.*id=\d+/)
    await expect(page.getByTestId('db-bundle-title')).toHaveText(me)
    const session = page.locator('[data-testid="db-bundle-group"][data-table="session"]')
    await expect(session).toContainText('über session.member_id')
    if (await session.getByTestId('db-bundle-row').count() === 0) await session.getByTestId('db-bundle-group-head').click()
    await expect(session.getByTestId('db-bundle-row').first()).toContainText('geschützt')
    await session.getByTestId('db-bundle-browse').click()
    await expect(page).toHaveURL(/tab=daten.*t=session.*f=member_id/)
    await expect(page.getByTestId('db-row').first()).toBeVisible()

    // Aus dem Datagrid: Zeile öffnen › „Alles dazu“
    await page.goto('/entwickler/datenbank?tab=daten&t=member')
    await page.getByTestId('db-grid-search').fill(me)
    await expect(page.getByTestId('db-row')).toHaveCount(1)
    await page.getByTestId('db-row-open').first().click()
    await page.getByTestId('db-drawer-bundle').click()
    await expect(page).toHaveURL(/tab=datensatz.*root=member/)
    await expect(page.getByTestId('db-bundle-title')).toHaveText(me)

    // Mission: Slot-Gruppen gehören dazu, ihre Slots kommen eine Ebene tiefer mit
    await page.getByTestId('db-bundle-preset-mission').click()
    await page.getByTestId('db-bundle-search').fill('Teststurm')
    await page.getByTestId('db-bundle-hit').first().click()
    await expect(page.getByTestId('db-bundle-title')).toHaveText('E2E-Operation Teststurm')
    await expect(page.locator('[data-testid="db-bundle-group"][data-table="slot_group"]')).toContainText('gehört dazu')
    await expect(page.locator('[data-testid="db-bundle-group"][data-table="slot"]')).toContainText('slot_group.mission_id → slot.group_id')

    // Nicht vorhanden: klare Meldung; alles steht im Protokoll
    expect((await page.request.get('/api/dev/db/bundle', { params: { table: 'mission', id: '999999999' } })).status()).toBe(404)
    await page.getByTestId('db-tab-protokoll').click()
    await page.getByTestId('db-log-member').selectOption({ label: me })
    await page.getByTestId('db-log-kind').selectOption('bundle')
    await expect(page.getByTestId('db-log-entry').first()).toContainText('Datensatz mission')
  })

  test('Mitglieder ohne Superuser kommen nicht hinein', async ({ page }, info) => {
    await reset('sqlwatcher', info)
    await login(page, 'sqlwatcher', info)
    for (const url of ['/api/dev/db/info', '/api/dev/db/tables/member', '/api/dev/db/tables/member/rows', '/api/dev/db/log', '/api/dev/db/saved', '/api/dev/db/bundle?table=member&id=1', '/api/dev/db/write', '/api/dev/db/write/log'])
      expect((await page.request.get(url)).status(), url).toBe(403)
    expect((await page.request.post('/api/dev/db/query', { data: { sql: 'SELECT 1', mode: 'run' } })).status()).toBe(403)
  })
})
