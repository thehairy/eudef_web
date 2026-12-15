import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { cleanAdminLeftovers, E2E_DLC, type FlowMission, seedFlowMission } from './support/flow-seed.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Missionen im Browser, Teil 2 (Phase 5 abschließen): Missionsliste, Einsatzseite, Zusagen mit DLC, Zufallsslot,
 * Zeus-Modus, Manöver-Abmeldung, Genehmigung, Briefing-Editor und die Verwaltungsseiten 06.1 bis 06.3.
 * Eigene Personen („Verwalter“, „Kadett“, „Planer“, „Flieger“; Namen dürfen in keiner anderen Datei vorkommen) und Missionen, damit parallele Dateien sich nicht stören.
 */

async function seed(info: TestInfo, name: string, opts: Parameters<typeof seedFlowMission>[3] = {}): Promise<FlowMission> {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await seedFlowMission(db, variantOf(info.project.name), name, opts)
  }
  finally {
    await pool.end()
  }
}

async function people(info: TestInfo) {
  await reset('admin', info)
  await reset('rookie', info)
}

const desktop = (info: TestInfo) => info.project.name !== 'mobile'

/** Bedingte Freigaben: alle Bereiche aufklappen. Den Knopf gibt es nur, wenn schon Regeln da sind (legen auch andere Testdateien an) */
async function expandAllRules(page: Page) {
  await expect(page.getByRole('button', { name: '+ Regel' })).toBeVisible()
  const toggleAll = page.getByTestId('unlock-rules-toggle-all')
  if (await toggleAll.isVisible()) await toggleAll.click()
}

async function openMission(page: Page, m: FlowMission) {
  await page.goto(`/portal/missionen/${m.id}`)
  await expect(page.getByTestId('mission-heading')).toHaveText(m.title)
}

test.describe('Missionen (Ablauf)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Liste und Einsatzseite: Kachel, Reiter, Kopf, Seiten, Kommentare, Buddyteams, Zähler, gesperrter Slot, Slotting-Hilfe, Überfahren (MI-04, MI-07, MI-08, MI-23, MI-26, MI-27, MI-28, MI-17, SR-19)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Ansicht', { type: 'training' })
    const admin = who('admin', info).callsign
    await login(page, 'rookie', info)
    await page.goto('/portal/missionen')
    const card = page.getByTestId(`mission-card-${m.id}`)
    await expect(card).toContainText(m.title)
    await expect(card).toContainText(`Hauptzeus ${admin}`)
    await expect(card).toContainText(/1 \/ \d+ Slots belegt/)
    await expect(card.locator('svg, img').first()).toBeVisible()

    await card.click()
    await expect(page.getByTestId('mission-heading')).toHaveText(m.title)
    for (const t of ['Slots & Anmeldung', 'Briefing / OPORD', 'After Action Report']) await expect(page.getByRole('tab', { name: t })).toBeVisible()
    const head = page.getByTestId('mission-head')
    await expect(head).toContainText('E2E-Insel')
    await expect(head).toContainText(admin)
    await expect(head).toContainText(E2E_DLC)
    await expect(head).toContainText('Ausbilder')
    await expect(head).toContainText('E2E-Inhalt Funk')

    const alpha = page.getByTestId('group-alpha')
    await expect(alpha).toContainText('BLUFOR')
    await expect(alpha).toContainText('E2E-Gruppenkommentar')
    await expect(alpha).toContainText('E2E-Truppkommentar')
    await expect(page.getByTestId('group-bravo')).toContainText('OPFOR')
    await expect(page.getByText('BUDDYTEAMS')).toBeVisible()
    await expect(page.getByText('UP-STAND:')).toBeVisible()
    await expect(page.getByText(/1\s*geslottet/)).toBeVisible()
    await expect(page.getByText(/gesperrt$/).first()).toBeVisible()
    await expect(page.getByTestId('slot-bravo:0')).toContainText('wenn Alpha voll')
    // Anleitung ist nicht dauerhaft da, sondern per Knopf an der Slotliste abrufbar
    await expect(page.getByTestId('slot-help')).toBeHidden()
    await page.getByTestId('slot-help-open').click()
    await expect(page.getByTestId('slot-help')).toContainText('SO FUNKTIONIERT DAS SLOTTING')
    await expect(page.getByTestId('slot-help')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('slot-help')).toBeHidden()
    // Details und Kommentar beim Überfahren (MI-17); Touch-Geräte ohne Hover zeigen nur das Kommentar-Symbol
    if (desktop(info)) {
      const tile = page.getByTestId('slot-alpha:0')
      await tile.hover()
      // Details-Leiste wird beim Überfahren eingeblendet (Deckkraft 0 → 1)
      await expect(tile.getByText('E2E-Slotkommentar').first().locator('..')).toHaveCSS('opacity', '1')
      await expect(tile).toHaveAttribute('title', /\S/)
    }
    // ohne Recht kein „Event-Details bearbeiten“ (MI-09)
    await page.getByTestId('mission-actions').click()
    await expect(page.getByRole('menuitem', { name: /Gastansicht/ })).toBeVisible()
    await expect(page.getByRole('menuitem', { name: /Event-Details bearbeiten/ })).toHaveCount(0)
    await page.keyboard.press('Escape')
  })

  test('Zusagen mit DLC-Rückfrage, zufälliger Slot, „Ja“ ohne Slot und „Jetzt verteilen“ (SR-22, SR-24, MI-24)', async ({ page, browser }, info) => {
    await people(info)
    const m = await seed(info, 'Zusage')
    await login(page, 'rookie', info)
    await openMission(page, m)
    await page.getByTestId('signup-yes').click()
    await expect(page.getByText(`Diese Mission setzt ${E2E_DLC} voraus`)).toBeVisible()
    await page.getByRole('button', { name: 'Ja, vorhanden' }).click()
    await expect(page.getByTestId('signup-yes')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('random-slot').click()
    await expect(page.getByTestId('my-slot')).toContainText('E2E-Schütze')
    // wieder austragen: „Ja“ ohne Slot
    await page.getByTestId('my-slot').scrollIntoViewIfNeeded()
    const key = await page.locator('[data-testid^="slot-alpha:"]').filter({ hasText: who('rookie', info).callsign }).getAttribute('data-testid')
    const mine = page.getByTestId(key!)
    await mine.click()
    await expect(mine).toContainText('Austragen?')
    await mine.click()
    await expect(page.getByTestId('my-slot')).toContainText('noch kein Slot')

    const ctx = await browser.newContext()
    const zeus = await ctx.newPage()
    await login(zeus, 'admin', info)
    await openMission(zeus, m)
    await expect(zeus.getByText(/„Ja“ ohne Slot: \d+/)).toBeVisible()
    await zeus.getByTestId('auto-assign').click()
    await expect(zeus.getByText(/„Ja“ ohne Slot: \d+/)).toHaveCount(0)
    await expect(zeus.getByTestId('group-alpha')).toContainText(who('rookie', info).callsign)
    await ctx.close()
  })

  test('Übernehmen mit besserer Freigabe nach Rückfrage; der Verdrängte sieht, wer übernommen hat (MI-15, MI-29)', async ({ page, browser }, info) => {
    await people(info)
    await reset('private', info)
    // Flieger nur „fest ab 2nd UP“, Kadett freigeschaltet → Kadett darf übernehmen
    const m = await seed(info, 'Übernahme', { levels: { private: '2' } })
    const priv = who('private', info).callsign
    const rookie = who('rookie', info).callsign
    const takeSlot = async (p: Page) => {
      await p.getByTestId('signup-yes').click()
      await p.getByRole('button', { name: 'Ja, vorhanden' }).click()
      await expect(p.getByTestId('signup-yes')).toHaveAttribute('aria-pressed', 'true')
      await p.getByTestId('slot-alpha:0').click()
    }
    await login(page, 'private', info)
    await openMission(page, m)
    await takeSlot(page)
    await expect(page.getByTestId('my-slot')).toContainText('E2E-Schütze')

    const ctx = await browser.newContext()
    const other = await ctx.newPage()
    await login(other, 'rookie', info)
    await openMission(other, m)
    await takeSlot(other)
    const ask = other.getByRole('group', { name: `Slot von ${priv} übernehmen?` })
    await expect(ask).toBeVisible()
    await ask.getByRole('button', { name: 'Übernehmen' }).click()
    await expect(other.getByTestId('my-slot')).toContainText('E2E-Schütze')
    await ctx.close()

    await page.reload()
    await expect(page.getByText(`${rookie} hat dich auf`)).toContainText('übernommen (mit Freigabe)')
    await expect(page.getByTestId('my-slot')).toContainText('noch kein Slot')
  })

  test('Zeus-Modus: mehrere Bedingungen mit UND/ODER und Bezug auf bestimmte Slots; Bezüge wandern beim Löschen mit', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Bedingungen')
    await login(page, 'admin', info)
    await openMission(page, m)
    await page.getByTestId('zeus-toggle').click()
    await page.getByTestId('slot-bravo:0').click()
    const cond = page.getByTestId('slot-editor').getByTestId('slot-condition')
    // Bisherige Bedingung „Alpha voll“ wird erster Teil der Kombination
    await cond.getByRole('combobox', { name: 'Bedingung', exact: true }).selectOption('multi')
    await expect(cond.getByTestId('cond-part')).toHaveCount(1)
    await cond.getByRole('button', { name: 'ODER – eine reicht' }).click()
    await cond.getByRole('button', { name: '+ Bedingung' }).click()
    const part = cond.getByTestId('cond-part').nth(1)
    await expect(cond.getByTestId('cond-problems')).toContainText('Noch kein Slot gewählt')
    await part.getByRole('combobox', { name: 'Slot hinzufügen' }).selectOption('alpha:0')
    await part.getByRole('combobox', { name: 'Slot hinzufügen' }).selectOption('alpha:1')
    await expect(part.getByTestId('cond-slot-chip')).toHaveCount(2)
    await expect(cond).toContainText('wenn Alpha voll ODER Alpha E2E-Schütze 1 & Alpha E2E-Schütze 2 besetzt')
    await expect(cond.getByTestId('cond-problems')).toHaveCount(0)
    // Zweiten Alpha-Slot entfernen: der Bezug darauf fällt weg
    await page.getByTestId('slot-alpha:1').click()
    await page.getByTestId('slot-editor').getByRole('button', { name: 'Slot löschen' }).click()
    await expect(page.getByTestId('slot-bravo:0')).toContainText('wenn Alpha voll ODER Alpha E2E-Schütze besetzt')
    await page.getByRole('button', { name: 'Prüfen & speichern' }).click()
    await page.getByTestId('zeus-review').getByRole('button', { name: /^Speichern/ }).click()
    await expect(page.getByTestId('zeus-review')).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('slot-bravo:0')).toContainText('wenn Alpha voll ODER Alpha E2E-Schütze besetzt')
  })

  test('Zeus-Modus: Spieler einteilen, Teams sortieren, Slot-Editor, Gruppe und Trupp als eigene Vorlage; Meine Vorlagen nur mit Recht (SR-32, ME-08, ME-09, ME-27, ME-28, NV-03, ME-22)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Zeus')
    const rookie = who('rookie', info).callsign
    await login(page, 'admin', info)
    await openMission(page, m)
    await page.getByTestId('zeus-toggle').click()
    await page.getByTestId('slot-alpha:0').click()
    await page.getByRole('combobox', { name: 'Spieler einteilen' }).selectOption({ label: rookie })
    await page.getByRole('button', { name: 'Einteilen' }).click()
    await expect(page.getByTestId('slot-editor')).toContainText(`Belegt von ${rookie}`)
    // Fester Slot über dieselbe Stelle: Haken setzen und erneut einteilen, wirkt sofort
    const assign = page.getByTestId('zeus-slot-assign')
    await page.getByRole('combobox', { name: 'Spieler einteilen' }).selectOption({ label: rookie })
    await assign.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Einteilen' }).click()
    await expect(assign).toContainText(`Belegt von ${rookie} · fester Slot`)
    await page.getByRole('combobox', { name: 'Spieler einteilen' }).selectOption({ label: rookie })
    await assign.getByRole('checkbox').uncheck()
    await page.getByRole('button', { name: 'Einteilen' }).click()
    await expect(assign).not.toContainText('fester Slot')
    // Rolle des besetzten Slots ändern → „Prüfen & speichern“ zeigt die Ankündigung für Discord (ME-22)
    // Felder des Slot-Editors (ME-08)
    const editor = page.getByTestId('slot-editor')
    for (const f of ['Rolle', 'Bereich', 'Trupp', 'Buddyteam', 'Bedingung']) await expect(editor.getByRole('combobox', { name: f, exact: true })).toBeVisible()
    // Fester Inhaber nur noch beim Einteilen, nicht im Strukturformular
    await expect(editor.getByRole('combobox', { name: 'Fester Inhaber', exact: true })).toHaveCount(0)
    await expect(editor.getByRole('textbox', { name: 'Kommentar', exact: true })).toHaveValue('E2E-Slotkommentar')
    await expect(editor.getByText('DLC für diesen Slot')).toBeVisible()
    // DLCs als Chips mit „+ DLC hinzufügen“ wie bei „Event-Details bearbeiten“
    const dlcPick = editor.getByRole('combobox', { name: 'DLC hinzufügen' })
    const dlcName = (await dlcPick.locator('option').nth(1).textContent())!.trim()
    await dlcPick.selectOption({ label: dlcName })
    await expect(editor.getByRole('button', { name: `${dlcName} entfernen` })).toBeVisible()
    await editor.getByRole('button', { name: `${dlcName} entfernen` }).click()
    await expect(editor.getByRole('button', { name: `${dlcName} entfernen` })).toHaveCount(0)
    // Rollenauswahl alphabetisch
    const roleOpts = (await editor.getByRole('combobox', { name: 'Rolle', exact: true }).locator('option').allTextContents()).map(t => t.trim())
    expect(roleOpts).toEqual(roleOpts.toSorted((a, b) => a.localeCompare(b, 'de')))
    await page.getByTestId('slot-editor').getByRole('combobox', { name: 'Rolle', exact: true }).selectOption({ label: 'E2E-Hauptzeus' })

    // Teams sortieren: Bravo vor Alpha
    const teams = page.getByTestId('editor-team')
    await page.getByRole('button', { name: 'Bravo nach vorn' }).click()
    await expect(teams.nth(1).getByRole('textbox', { name: 'Teamname' })).toHaveValue('Bravo')
    await page.getByRole('button', { name: 'Prüfen & speichern' }).click()
    const review = page.getByTestId('zeus-review')
    await expect(review).toContainText('Änderung an besetzten Slots')
    await expect(review).toContainText(rookie)
    await review.getByRole('button', { name: 'Speichern & Betroffene benachrichtigen' }).click()
    await expect(page.getByTestId('zeus-review')).toHaveCount(0)
    await page.reload()
    await page.getByTestId('zeus-toggle').click()
    await expect(teams.nth(1).getByRole('textbox', { name: 'Teamname' })).toHaveValue('Bravo')

    // Gruppe als eigene Vorlage
    const alpha = teams.filter({ has: page.locator('input[value="Alpha"]') })
    await alpha.getByRole('button', { name: 'Kommentar & Trupps bearbeiten' }).click()
    await alpha.getByRole('button', { name: 'Gruppe als eigene Vorlage speichern' }).click()
    await expect(page.getByText('„Alpha“ unter Meine Vorlagen gespeichert.', { exact: true })).toBeVisible()
    // Trupp als eigene Vorlage; danach unter „+ Trupp hinzufügen“ wählbar (ME-09)
    await alpha.getByTitle('Trupp 1 als eigene Trupp-Vorlage speichern').click()
    await expect(page.getByText('„Trupp 1“ unter Meine Vorlagen gespeichert.', { exact: true })).toBeVisible()
    await expect(alpha.getByRole('combobox', { name: 'Trupp hinzufügen' }).locator('option', { hasText: 'Trupp 1' }).first()).toBeAttached()
    await page.goto('/portal/vorlagen')
    await page.getByRole('tab', { name: 'Presets' }).click()
    await expect(page.getByRole('textbox', { name: 'Name des Presets' }).first()).toHaveValue('Alpha')
    // Begrenzungen auch unter Meine Vorlagen: Prüfung der Team-Vorlage und Nur-Lese-Liste
    await page.getByRole('tab', { name: 'Team-Vorlagen' }).click()
    await expect(page.getByTestId('limit-summary')).toBeVisible()
    await page.getByRole('tab', { name: 'Begrenzungen' }).click()
    await expect(page.getByText('Diese Begrenzungen gelten beim Missionsbau')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Begrenzungen speichern' })).toHaveCount(0)

    if (desktop(info)) {
      await expect(page.getByRole('link', { name: /Meine Vorlagen/ })).toBeVisible()
      const ctx = await page.context().browser()!.newContext()
      const other = await ctx.newPage()
      await login(other, 'rookie', info)
      await other.goto('/portal')
      await expect(other.getByRole('link', { name: /Dashboard/ }).first()).toBeVisible()
      await expect(other.getByRole('link', { name: /Meine Vorlagen/ })).toHaveCount(0)
      await ctx.close()
    }
  })

  test('Zeus-Modus: Gast ohne Mitgliedskonto per Freitext auf einen Slot setzen und wieder entfernen', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Gast')
    await login(page, 'admin', info)
    await openMission(page, m)
    await page.getByTestId('zeus-toggle').click()
    await page.getByTestId('slot-alpha:1').click()
    const guest = page.getByTestId('zeus-guest')
    await guest.getByRole('textbox', { name: 'Name des Gasts' }).fill('E2E-Gastspieler')
    await guest.getByRole('button', { name: 'Gast eintragen' }).click()
    const assign = page.getByTestId('zeus-slot-assign')
    await expect(assign).toContainText('Belegt von Gast E2E-Gastspieler · kein Mitglied')
    await expect(page.getByTestId('slot-alpha:1')).toContainText('(Gast)')
    await assign.getByRole('button', { name: 'Gast entfernen' }).click()
    await expect(assign).toContainText('Frei')
    await expect(page.getByTestId('slot-alpha:1')).not.toContainText('(Gast)')
  })

  test('Manöver: Teilnahme anderer ändern (Nein mit Grund, Entfernen), ohne Grund unentschuldigt, Bestätigen, alle Mitglieder (MI-13, MI-21, MI-22, SR-28)', async ({ page, browser }, info) => {
    await people(info)
    await reset('private', info)
    const m = await seed(info, 'Manöver', { type: 'drill' })
    const rookie = who('rookie', info).callsign
    // Kadett sagt ohne Grund ab
    await login(page, 'rookie', info)
    await openMission(page, m)
    await page.getByTestId('signup-no').click()

    const ctx = await browser.newContext()
    const zeus = await ctx.newPage()
    await login(zeus, 'admin', info)
    await openMission(zeus, m)
    // Teilnehmer stehen in der Schublade, die die Statusleiste öffnet
    await zeus.getByTestId('open-participants').click()
    const box = zeus.getByTestId('participants')
    const table = zeus.getByTestId('participants-table')
    await expect(table.getByRole('row').filter({ hasText: rookie })).toContainText('OHNE GRUND · UNENTSCHULDIGT')
    // Alle Mitglieder: auch ohne Rückmeldung
    const priv = who('private', info).callsign
    await expect(table).not.toContainText(priv)
    await box.getByRole('button', { name: /^Alle Mitglieder/ }).click()
    const row = table.getByRole('row').filter({ hasText: priv })
    await expect(row).toBeVisible()
    // Verwaltung meldet „Flieger“ mit Grund ab → sofort bestätigt (Recht „Manöver-Abmeldungen bestätigen“)
    await row.getByRole('button', { name: `Teilnahme von ${priv} ändern` }).click()
    // Auswahl in einer eigenen Zeile unter der Person, über die ganze Tabellenbreite
    await table.getByRole('group', { name: `Neue Teilnahme von ${priv}` }).getByRole('button', { name: 'Nein' }).click()
    await table.getByRole('textbox', { name: `Grund oder Kommentar für ${priv}` }).fill('E2E-Schicht')
    // Enter statt „OK“: auf dem Handy liegt die Zeile am unteren Rand des quer scrollenden Tabellencontainers
    await table.getByRole('textbox', { name: `Grund oder Kommentar für ${priv}` }).press('Enter')
    await box.getByRole('button', { name: /^Rückmeldungen/ }).click()
    const privRow = table.getByRole('row').filter({ hasText: priv })
    await expect(privRow).toContainText('Abmeldung bestätigt')
    // Anmeldung wieder entfernen → zurück zu „ohne Rückmeldung“
    await privRow.getByRole('button', { name: `Teilnahme von ${priv} ändern` }).click()
    const edit = table.getByRole('group', { name: `Neue Teilnahme von ${priv}` })
    await edit.getByRole('button', { name: 'Entfernen' }).click()
    await edit.locator('xpath=..').getByRole('button', { name: 'OK' }).click()
    await expect(table).not.toContainText(priv)
    await ctx.close()

    // Kadett trägt einen Grund nach → offen, Verwaltung lehnt mit Begründung ab
    await page.getByTestId('signup-comment').fill('E2E-Familienfeier')
    await page.getByTestId('signup-comment').press('Enter')
    await expect(page.getByText('Deine Abmeldung wartet auf Bestätigung.')).toBeVisible()
  })

  test('Genehmigung: Ablehnen nur mit Begründung, Ersteller sieht die Begründung (ME-15, ME-17)', async ({ page, browser }, info) => {
    await people(info)
    await reset('planner', info)
    const m = await seed(info, 'Genehmigung', { pending: true, creator: 'planner' })
    await login(page, 'admin', info)
    await page.goto('/portal/missionen')
    await expect(page.getByTestId(`mission-card-${m.id}`)).toContainText('Genehmigung ausstehend')
    await openMission(page, m)
    await expect(page.getByTestId('approval')).toContainText('Bereich E2E → E2E2')
    await page.getByTestId('reject').click()
    await expect(page.getByTestId('approval')).toBeVisible()
    await page.getByRole('textbox', { name: 'Begründung' }).fill('E2E: Bereich bitte zurücksetzen')
    await page.getByTestId('reject').click()
    await expect(page.getByTestId('approval')).toContainText('ABGELEHNT')

    const ctx = await browser.newContext()
    const leader = await ctx.newPage()
    await login(leader, 'planner', info)
    await openMission(leader, m)
    await expect(leader.getByTestId('approval')).toContainText('E2E: Bereich bitte zurücksetzen')
    await expect(leader.getByRole('link', { name: 'Überarbeiten & erneut einreichen' })).toBeVisible()
    await ctx.close()
  })

  test('Briefing-Editor: Bausteine, Phasen sortieren, Platzhalter an der Cursorposition, Zähler, Vorschau; Kommandokette; Event-Details bearbeiten (ME-24, ME-30, ME-31, ME-32, MI-09)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Briefing')
    await login(page, 'admin', info)
    await openMission(page, m)
    await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
    await expect(page.getByTestId('briefing-view')).toContainText('5-PUNKTE-BEFEHL')
    await expect(page.getByText('KOMMANDOKETTE')).toBeVisible()
    await page.getByTestId('briefing-edit').click()

    const feind = page.getByRole('textbox', { name: 'Feindlage' })
    await feind.fill('Gegner bei  stark.')
    await feind.click()
    await feind.press('Home')
    for (let i = 0; i < 'Gegner bei '.length; i++) await feind.press('ArrowRight')
    await page.getByRole('button', { name: '[Karte]' }).click()
    await expect(feind).toHaveValue('Gegner bei [Karte] stark.')

    await page.getByRole('textbox', { name: 'Auftrag' }).fill('[Ziel] nehmen.')
    await expect(page.getByTestId('briefing-open')).toContainText('1 Platzhalter noch von Hand auszufüllen')
    await expect(page.getByTestId('briefing-open')).toContainText('[Ziel]')

    await page.getByRole('button', { name: '+ Phase' }).click()
    await page.getByRole('button', { name: '+ Phase' }).click()
    await page.getByRole('textbox', { name: 'Phase', exact: true }).nth(0).fill('Erste')
    await page.getByRole('textbox', { name: 'Phase', exact: true }).nth(1).fill('Zweite')
    await page.getByRole('button', { name: 'Phase nach oben' }).nth(1).click()
    await expect(page.getByRole('textbox', { name: 'Phase', exact: true }).nth(0)).toHaveValue('Zweite')

    await page.getByRole('tab', { name: 'Vorschau' }).click()
    await expect(page.getByTestId('briefing-view')).toContainText('Gegner bei E2E-Insel stark.')
    await page.getByRole('tab', { name: 'Bearbeiten' }).click()
    await page.getByTestId('briefing-save').click()
    await expect(page.getByTestId('briefing-view')).toContainText('Gegner bei E2E-Insel stark.')
    await expect(page.getByTestId('briefing-view')).toContainText('Zweite')

    // „Event-Details bearbeiten“ mit Recht (MI-09)
    await page.getByTestId('mission-actions').click()
    await page.getByRole('menuitem', { name: /Event-Details bearbeiten/ }).click()
    await page.getByTestId('mission-title').fill(`${m.title} geändert`)
    await page.getByTestId('details-save').click()
    await expect(page.getByText('Event-Details gespeichert.', { exact: true })).toBeVisible()
    await expect(page.getByTestId('mission-heading')).toHaveText(`${m.title} geändert`)
  })

  test('Briefing: Phasen-Vorlagen übernehmen die gewählte Vorlage, eigene Textbausteine und Phasen-Vorlagen anlegen (ME-24)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Bausteine')
    await login(page, 'admin', info)
    await page.request.put('/api/briefing-templates/own', { data: { templates: { blocks: [], phases: [] } } })
    await openMission(page, m)
    await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
    await page.getByTestId('briefing-edit').click()

    // Vorher: erste Auswahl tat nichts, die zweite übernahm die vorher gewählte Vorlage
    const phase = page.getByRole('textbox', { name: 'Phase', exact: true })
    const pick = page.getByTestId('briefing-phase-template')
    await pick.selectOption({ label: 'Standard · 3 Phasen (3)' })
    await expect(phase).toHaveCount(3)
    await expect(phase.nth(0)).toHaveValue('Verlegen')
    await expect(phase.nth(2)).toHaveValue('Ausweichen / Exfil')
    await expect(pick).toHaveValue('')
    await pick.selectOption({ label: 'Angriff · 4 Phasen (4)' })
    await expect(phase).toHaveCount(4)
    await expect(phase.nth(1)).toHaveValue('Bereitstellen')

    await page.getByRole('button', { name: '+ Zivilisten anwesend' }).click()
    await expect(page.getByRole('textbox', { name: 'Zivile Lage' })).toHaveValue(/Zivilbevölkerung in \[Ortschaft\]/)

    // Eigener Baustein, nur für einen selbst
    await page.getByTestId('briefing-templates-toggle').click()
    const own = page.getByTestId('briefing-templates-own')
    const zivil = own.getByTestId('briefing-tpl-field-zivil')
    await zivil.getByRole('button', { name: '+ Baustein' }).click()
    await zivil.getByRole('textbox', { name: 'Name des Bausteins' }).fill('E2E-Markt')
    await zivil.getByRole('textbox', { name: 'Text des Bausteins' }).fill('Markttag in [Ortschaft].')
    await page.getByTestId('briefing-templates-save-own').click()
    await expect(page.getByText('Eigene Bausteine gespeichert.', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '+ E2E-Markt' }).click()
    await expect(page.getByRole('textbox', { name: 'Zivile Lage' })).toHaveValue(/Markttag in \[Ortschaft\]\.$/)

    // Aktuelle Phasen als eigene Vorlage
    await page.getByRole('button', { name: 'Als eigene Vorlage sichern' }).click()
    await page.getByRole('textbox', { name: 'Name der eigenen Phasen-Vorlage' }).fill('E2E-Raid')
    await page.getByRole('button', { name: 'Sichern', exact: true }).click()
    await expect(pick.locator('optgroup[label="Meine"] option')).toHaveText(['E2E-Raid (4)'])
    await page.request.put('/api/briefing-templates/own', { data: { templates: { blocks: [], phases: [] } } })
  })

  test('Assistent: Ausbildung als eigener Schritt, Briefing-Schritt, Vorlage wechseln mit Rückfrage, Slotlimits überschreiten und Spezialevent für alle (ME-03, ME-05, ME-29, ME-23)', async ({ page }, info) => {
    await people(info)
    await login(page, 'admin', info)
    await page.goto('/portal/missionen/neu')
    await page.getByRole('button', { name: 'Ausbildung' }).click()
    await expect(page.getByText('2 · AUSBILDUNG')).toBeVisible()
    await expect(page.getByText('4 · BRIEFING / OPORD', { exact: false })).toBeVisible()
    await expect(page.getByTestId('limits-override')).toBeEnabled()
    await expect(page.getByTestId('limits-free')).toBeEnabled()

    // Team ändern, dann Vorlage wechseln → Rückfrage
    const team = page.getByTestId('wizard-team').first()
    await team.getByRole('textbox').first().fill('Umbenannt')
    const options = await page.getByTestId('teamset').locator('option').allTextContents()
    const other = options.find(o => !o.includes('(Vorschlag)')) ?? options[0]!
    await page.getByTestId('teamset').selectOption({ label: other })
    await expect(page.getByRole('alertdialog', { name: 'Team-Vorlage wechseln' })).toBeVisible()
    await page.getByRole('button', { name: 'Abbrechen' }).click()
    await expect(page.getByTestId('wizard-team').first().getByRole('textbox').first()).toHaveValue('Umbenannt')
    await page.getByTestId('teamset').selectOption({ label: other })
    await page.getByRole('button', { name: 'Ersetzen' }).click()
    await expect(page.getByRole('alertdialog', { name: 'Team-Vorlage wechseln' })).toHaveCount(0)

    await reset('planner', info)
    const ctx = await page.context().browser()!.newContext()
    const leader = await ctx.newPage()
    await login(leader, 'planner', info)
    await leader.goto('/portal/missionen/neu')
    await expect(leader.getByTestId('mission-title')).toBeVisible()
    // Nur „Missionen erstellen“: Hauptevent und Offduty, aber weder Ausbildung noch Manöver (FED-8)
    const types = leader.getByRole('group', { name: 'Typ' })
    await expect(types.getByRole('button', { name: 'Hauptevent' })).toBeVisible()
    await expect(types.getByRole('button', { name: 'Ausbildung' })).toHaveCount(0)
    await expect(types.getByRole('button', { name: 'Manöver' })).toHaveCount(0)
    // Ohne „Alle Missionen verwalten“: Überschreiten geht (mit Genehmigung), Spezialevent ebenso
    await expect(leader.getByTestId('limits-override')).toBeEnabled()
    await leader.getByTestId('limits-override').check()
    await expect(leader.getByTestId('slot-settings')).toContainText('Mit Genehmigung')
    await leader.getByTestId('limits-free').check()
    await expect(leader.getByTestId('limits-override')).toBeChecked()
    await expect(leader.getByTestId('limits-override')).toBeDisabled()
    await expect(leader.getByTestId('slot-settings')).toContainText('Einmal genehmigen')
    await ctx.close()
  })

  test('Verwaltung 06.1 bis 06.3: Vorlage anlegen und mit Rückfrage löschen, Presets, Rollen pflegen, bedingte Freigaben, Katalog (AD-04, AD-05, AD-08, AD-09, AD-10, AD-12, AD-24)', async ({ page }, info) => {
    await people(info)
    const v = variantOf(info.project.name)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    await cleanAdminLeftovers(db, v).finally(() => pool.end())
    await login(page, 'admin', info)

    // 06.1: neue Vorlage aus „Leer“, Team hinzufügen, speichern, mit Rückfrage löschen
    await page.goto('/portal/admin/slotvorlagen')
    await page.getByRole('combobox', { name: 'Neue Team-Vorlage', exact: true }).selectOption({ label: 'Kopie von E2E-Vorlage' })
    // erst prüfen, dass wirklich eine neue (ungespeicherte) Vorlage offen ist – sonst würde eine bestehende umbenannt
    await expect(page.getByTestId('teamset-select').locator('option:checked')).toContainText('(ungespeichert)')
    await expect(page.getByTestId('limit-summary')).toBeVisible()
    await expect(page.getByTestId('template-team').first().getByRole('combobox', { name: 'Art' }).locator('option', { hasText: 'Ausbildung' })).toBeAttached()
    await page.getByRole('textbox', { name: 'Name der Vorlage' }).fill(`E2E-Wegwerfvorlage ${v}`)
    await page.getByTestId('template-save').click()
    await expect(page.getByText('Vorlage gespeichert.', { exact: true })).toBeVisible()
    await expect(page.getByTestId('teamset-select').locator('option:checked')).toHaveText(`E2E-Wegwerfvorlage ${v}`)
    await page.getByRole('button', { name: 'Vorlage löschen' }).click()
    const ask = page.getByRole('alertdialog', { name: 'Vorlage löschen' })
    await expect(ask).toContainText('wird dort dann gegen „Standard“ geprüft')
    await ask.getByRole('button', { name: 'Ja, löschen' }).click()
    await expect(page.getByTestId('teamset-select')).not.toContainText(`E2E-Wegwerfvorlage ${v}`)
    // JSON-Export der offenen Vorlage und Re-Import als neue, ungespeicherte Vorlage
    const exportName = (await page.getByRole('textbox', { name: 'Name der Vorlage' }).inputValue())
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('template-export').click()])
    expect(download.suggestedFilename()).toMatch(/^slotvorlage-.+\.json$/)
    const fileText = await (await download.createReadStream()).toArray().then(c => Buffer.concat(c).toString('utf8'))
    const file = JSON.parse(fileText) as { format: string, version: number, name: string, groups: unknown[] }
    expect(file).toMatchObject({ format: 'eudef-slotvorlage', version: 1, name: exportName })
    expect(file.groups.length).toBeGreaterThan(0)
    expect(fileText).not.toMatch(/"(id|roleId)"/)
    await page.getByTestId('template-import-file').setInputFiles({ name: 'vorlage.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...file, name: `E2E-Import ${v}` })) })
    await expect(page.getByTestId('teamset-select').locator('option:checked')).toContainText(`E2E-Import ${v} (ungespeichert)`)
    await expect(page.getByTestId('template-team')).toHaveCount(file.groups.length)
    await expect(page.getByTestId('template-save')).toBeVisible()
    await page.getByTestId('template-import-file').setInputFiles({ name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"etwas"}') })
    await expect(page.getByText('Das ist keine EUDEF-Slotvorlage.', { exact: true })).toBeVisible()
    await page.getByTestId('teamset-select').selectOption({ index: 1 })
    // Presets (AD-05): eigener Reiter im Bereich Missionen; leeres Preset anlegen, benennen, speichern, nach dem Neuladen wieder löschen
    await page.getByTestId('admin-tab-presets').click()
    await expect(page).toHaveURL(/\/portal\/admin\/presets$/)
    await page.getByRole('combobox', { name: 'Preset hinzufügen' }).selectOption({ label: 'Leer' })
    const presetName = page.getByRole('textbox', { name: 'Name des Presets' }).last()
    await presetName.fill(`E2E-Preset ${v}`)
    await page.getByRole('button', { name: 'Speichern', exact: true }).last().click()
    await expect(page.getByText('Preset gespeichert.', { exact: true })).toBeVisible()
    await page.reload()
    // Desktop und Mobil legen parallel Presets für alle an: die eigene Zeile über den Namen suchen, nicht über .last()
    const presetRow = page.getByTestId('preset-row').filter({ has: page.locator(`input[value="E2E-Preset ${v}"]`) })
    await expect(presetRow).toHaveCount(1)
    // Deaktivieren: Preset bleibt in der Liste, markiert
    await presetRow.getByTestId('preset-toggle').click()
    await expect(page.getByText('Preset deaktiviert.', { exact: true })).toBeVisible()
    await expect(presetRow).toContainText('Deaktiviert')
    await expect(presetRow.getByTestId('preset-toggle')).toHaveText('Aktivieren')
    await presetRow.getByRole('button', { name: 'Löschen', exact: true }).click()
    await expect(page.getByText('Preset gelöscht.', { exact: true })).toBeVisible()

    // 06.2: Rolle anlegen, Hinweis und Grundfreigabe setzen, löschen
    const role = `E2E-Rolle ${v}`
    await page.goto('/portal/admin/rollen')
    await page.getByRole('textbox', { name: 'Neue Rolle' }).fill(role)
    await page.getByRole('button', { name: '+ Rolle' }).click()
    const roleRow = (name: string) => page.getByTestId('role-row').filter({ has: page.getByRole('textbox', { name: `Name ${name}`, exact: true }) })
    const row = roleRow(role)
    await expect(row).toContainText('nie genutzt')
    await row.getByRole('textbox', { name: `Hinweis ${role}` }).fill('Max 1/Gruppe')
    const posted = () => page.waitForResponse(r => r.url().endsWith('/api/admin/roles') && r.request().method() === 'POST')
    let saved = posted()
    await row.getByRole('textbox', { name: `Hinweis ${role}` }).press('Tab')
    await saved
    saved = posted()
    await row.getByRole('combobox', { name: `Freigabe für alle ${role}` }).selectOption('base')
    await saved
    await page.reload()
    await expect(row.getByRole('textbox', { name: `Hinweis ${role}` })).toHaveValue('Max 1/Gruppe')
    await expect(row.getByRole('combobox', { name: `Freigabe für alle ${role}` })).toHaveValue('base')
    // Für alle sperren schaltet die Grundfreigabe ab
    saved = posted()
    await row.getByRole('combobox', { name: `Freigabe für alle ${role}` }).selectOption('locked')
    await saved
    await expect(page.getByText(`„${role}“ ist für alle gesperrt. Eigene Freigaben im Profil sind die Ausnahmen.`, { exact: true })).toBeVisible()
    await expect(row).toContainText('0 AUSNAHMEN')
    await expect(roleRow('E2E-Schütze')).toContainText('IN VORLAGE')
    // Umbenennen und wieder zurück
    await row.getByRole('textbox', { name: `Name ${role}` }).fill(`${role} B`)
    saved = posted()
    await row.getByRole('textbox', { name: `Name ${role}` }).press('Enter')
    await saved
    await expect(page.getByText(`„${role}“ heißt jetzt „${role} B“.`, { exact: true })).toBeVisible()
    await page.reload()
    await expect(roleRow(`${role} B`)).toContainText('nie genutzt')
    await roleRow(`${role} B`).getByRole('textbox', { name: `Name ${role} B` }).fill(role)
    saved = posted()
    await roleRow(`${role} B`).getByRole('textbox', { name: `Name ${role} B` }).press('Enter')
    await saved
    await expect(row).toHaveCount(1)
    // Bedingte Freigaben (AD-10): Regel anlegen, speichern; nur Desktop, weil alle Regeln auf einmal gespeichert werden
    // und zwei gleichzeitige Läufe sich sonst gegenseitig (mit 409) aussperren
    if (info.project.name === 'chromium') {
      await page.getByRole('tab', { name: 'Bedingte Freigaben' }).click()
      // Bereiche sind eingeklappt: aufklappen, damit die Nummerierung aller Regeln sichtbar ist. Den Knopf gibt es nur,
      // wenn schon Regeln da sind (legen andere Testdateien an; im Shard-Lauf fehlen die womöglich)
      await expandAllRules(page)
      await page.getByRole('button', { name: '+ Regel' }).click()
      const rule = page.getByTestId('unlock-rule').last()
      const n = await page.getByTestId('unlock-rule').count()
      await rule.getByRole('combobox', { name: `Regel ${n}: Bedingungsrolle` }).selectOption({ label: 'E2E-Schütze' })
      await rule.getByRole('combobox', { name: `Regel ${n}: Rolle hinzufügen` }).selectOption({ label: role })
      await expect(rule).toContainText(`Wenn E2E-Schütze mindestens Fest ab 1st UP, dann ${role} mindestens Fest ab 2nd UP.`)
      await rule.getByRole('button', { name: 'Fest ab 1st UP' }).click()
      await expect(rule).toContainText('Wenn E2E-Schütze mindestens Freigeschaltet')
      // Rang-Bedingung: „ab Rang“ nimmt alle höheren Ränge mit (Rangfolge über alle Laufbahnen), ODER statt UND
      await rule.getByRole('combobox', { name: `Regel ${n}: ab Rang …` }).selectOption({ label: 'E2E-Gefreiter' })
      await expect(rule).toContainText('Wenn E2E-Schütze mindestens Freigeschaltet und Rang E2E-Gefreiter oder')
      await expect(rule.getByRole('button', { name: 'Rang E2E-Hauptmann aus Regel' })).toBeVisible()
      // bis auf E2E-Gefreiter alle wieder entfernen
      const others = rule.getByRole('button', { name: /^Rang .* aus Regel/ })
      for (let left = await others.count(); left > 1; left--) {
        const labels = await others.evaluateAll(els => els.map(e => e.getAttribute('aria-label') ?? ''))
        const drop = labels.find(l => !l.startsWith('Rang E2E-Gefreiter '))
        if (!drop) break
        await rule.getByRole('button', { name: drop, exact: true }).click()
      }
      await rule.getByRole('button', { name: 'ODER', exact: true }).click()
      await expect(rule).toContainText('Wenn E2E-Schütze mindestens Freigeschaltet oder Rang E2E-Gefreiter, dann')
      await page.getByTestId('rules-save').click()
      await expect(page.getByText('Bedingte Freigaben gespeichert.', { exact: true })).toBeVisible()
      await page.reload()
      await expandAllRules(page)
      await expect(page.getByTestId('unlock-rule').filter({ hasText: `Wenn E2E-Schütze mindestens Freigeschaltet oder Rang E2E-Gefreiter, dann ${role} mindestens Fest ab 2nd UP.` })).toHaveCount(1)
      await page.getByRole('tab', { name: 'Rollen' }).click()
    }
    await row.getByRole('button', { name: `${role} löschen` }).click()
    await expect(roleRow(role)).toHaveCount(0)
    if (info.project.name === 'chromium') {
      // Regel, die nur auf die gelöschte Rolle zielte, fällt mit weg
      await page.getByRole('tab', { name: 'Bedingte Freigaben' }).click()
      await expandAllRules(page)
      await expect(page.getByTestId('unlock-rule').filter({ hasText: `dann ${role}` })).toHaveCount(0)
    }

    // 06.3: Karte mit Gelände, Loadout
    await page.goto('/portal/admin/katalog')
    // Karten zeigen 9 je Seite: per Suche finden
    await page.getByRole('textbox', { name: 'Karten suchen' }).fill('E2E-Karte')
    await expect(page.getByRole('textbox', { name: 'Name E2E-Karte', exact: true })).toBeVisible()
    // AD-12: Karte mit Gelände und Loadout anlegen, umbenennen, Bild hochladen und wieder entfernen; Funkgeräte mit Standard
    const map = `E2E-Wegwerfkarte ${v}`
    await page.getByRole('textbox', { name: 'Neue Karte' }).fill(map)
    await page.getByRole('combobox', { name: 'Gelände', exact: true }).selectOption({ index: 1 })
    await page.getByRole('button', { name: '+ Karte' }).click()
    await expect(page.getByRole('combobox', { name: `Gelände ${map}` })).not.toHaveValue('')
    const renamed = `${map} neu`
    await page.getByRole('textbox', { name: `Name ${map}`, exact: true }).fill(renamed)
    await page.getByRole('textbox', { name: `Name ${map}`, exact: true }).press('Enter')
    await expect(page.getByRole('textbox', { name: `Name ${renamed}`, exact: true })).toHaveValue(renamed)
    const mapRow = page.getByTestId('catalog-map').filter({ has: page.getByRole('textbox', { name: `Name ${renamed}`, exact: true }) })
    // 1×1-PNG als Kartenbild
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    const chooser = page.waitForEvent('filechooser')
    await mapRow.getByRole('button', { name: `Bild für ${renamed} hochladen` }).click()
    await (await chooser).setFiles({ name: 'karte.png', mimeType: 'image/png', buffer: png })
    await expect(mapRow.locator('img')).toHaveAttribute('src', /\/api\/maps\/\d+\/image\?v=/)
    const src = await mapRow.locator('img').getAttribute('src')
    expect((await page.request.get(src!)).headers()['content-type']).toBe('image/png')
    await mapRow.getByRole('button', { name: `Bild von ${renamed} entfernen` }).click()
    await expect(mapRow.locator('img')).toHaveAttribute('src', /^data:image\/svg/)
    await mapRow.getByRole('button', { name: `${renamed} entfernen` }).click()
    await expect(mapRow).toHaveCount(0)
    const loadout = `E2E-Loadout ${v}`
    await page.getByRole('textbox', { name: 'Neues Loadout' }).fill(loadout)
    await page.getByRole('button', { name: '+ Loadout' }).click()
    await page.getByRole('textbox', { name: `Name ${loadout}`, exact: true }).fill(`${loadout} B`)
    await page.getByRole('textbox', { name: `Name ${loadout}`, exact: true }).press('Enter')
    await page.getByRole('button', { name: `${loadout} B entfernen` }).click()
    await expect(page.getByRole('button', { name: `${loadout} B entfernen` })).toHaveCount(0)
    await expect(page.getByText('FUNKGERÄTE', { exact: true })).toBeVisible()
    await expect(page.getByText('Band und Empfehlung prüfen den Funkplan')).toBeVisible()
  })
})
