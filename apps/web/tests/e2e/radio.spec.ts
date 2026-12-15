import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { eq, loadSlotList, saveSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { acreRadioDefaults, type RadioDevice, suggestRadio } from '@eudef/domain'
import { createMission } from '../../server/lib/mission-create.ts'
import { loadRadioDevices } from '../../server/lib/radio.ts'
import { callsignOf, type PersonKey, variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Funkplan: Funkgeräte mit Band im Katalog, Funk in der Team-Vorlage („Frequenzen vorschlagen“, Hinweise sperren
 * nicht), Mission kopiert alles mit, Funkzettel je Slot, Zeus ändert alle Netze, Teamführer nur die seines Teams.
 * Erfundene Geräte „E2E-…“ und Vorlage „E2E-Funkvorlage“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
const SR = 'E2E-PRC-152'
const LR = 'E2E-PRC-117F'
/** Je Lauf ein eigenes Kanalgerät, weil Desktop und Handy parallel laufen */
const chOf = (info: TestInfo) => `E2E-PRC-343-${variantOf(info.project.name)}`
/** Kanal-Gerät wie SEM 70 in ACRE: AKW 001–999 oder HW mit Frequenz im 25-kHz-Raster */
const semOf = (info: TestInfo) => `E2E-SEM 70-${variantOf(info.project.name)}`

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(url())
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

async function member(db: ReturnType<typeof openDb>['db'], key: PersonKey, variant: 1 | 2) {
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(key, variant)))
  return m!.id
}

/** Geräte wie in der ACRE-Messung (nur erfundene Namen), Vorlage mit Zeus, Führung und einer Gruppe mit zwei Trupps */
async function seed(info: TestInfo, opts: { radio?: boolean } = {}) {
  const variant = variantOf(info.project.name)
  return withDb(async (db) => {
    const dev = async (name: string, v: Partial<typeof s.catalogRadio.$inferInsert>) => {
      await db.insert(s.catalogRadio).values({ name, sort: 900, ...v }).onDuplicateKeyUpdate({ set: v })
    }
    await db.update(s.catalogRadio).set({ isDefault: false })
    await dev(SR, { isDefault: true, reach: 'kurz', tuning: 'mhz', bandMin: 200, bandMax: 249, recMin: 210, recMax: 240, blocks: null, channels: null })
    await dev(LR, { isDefault: true, reach: 'lang', tuning: 'mhz', bandMin: 300, bandMax: 340, recMin: 305, recMax: 320, blocks: null, channels: null })
    await dev(chOf(info), { isDefault: false, reach: 'kurz', tuning: 'mhz', bandMin: null, bandMax: null, recMin: null, recMax: null, blocks: null, channels: null })
    await dev(semOf(info), { isDefault: false, recMin: null, recMax: null, blocks: null, ...acreRadioDefaults('SEM 70') })
    const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
    const [hz] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-hauptzeus'))
    const slot = (squadKey: string, roleId = role!.id): StoredGroup['slots'][number] => ({ roleId, areaId: role!.areaId, condition: null, squadKey, fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
    const groups: StoredGroup[] = [
      { key: 'zeus', name: 'Zeus', kind: 'fuehrung', side: '', mode: 'on', isOpen: false, note: '', radio: null, squads: [], slots: [slot('', hz!.id)] },
      { key: 'fox', name: 'Foxtrott · Zugführung', kind: 'fuehrung', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', radio: null, squads: [], slots: [slot('L'), slot('L')] },
      {
        key: 'alpha',
        name: 'Alpha',
        kind: 'gruppe',
        side: 'BLUFOR',
        mode: 'on',
        isOpen: false,
        note: '',
        radio: null,
        squads: [{ key: '1', name: 'Team 1', note: '', radio: null }, { key: '2', name: 'Team 2', note: '', radio: null }],
        slots: [slot('L'), slot('1'), slot('1'), slot('2'), slot('2')],
      },
    ]
    const name = `E2E-Funkvorlage ${variant}`
    await db.delete(s.teamSet).where(eq(s.teamSet.name, name))
    const devices: RadioDevice[] = (await loadRadioDevices(db)).filter(d => d.name.startsWith('E2E-'))
    const sug = suggestRadio(groups, { nets: [] }, devices)
    const teamSetId = (await db.insert(s.teamSet).values({ name, sort: 900, radio: opts.radio ? sug.list : null }))[0].insertId
    await saveSlotList(db, { teamSetId }, opts.radio ? sug.groups : groups)
    return { teamSetId, name, variant }
  })
}

async function seedMission(info: TestInfo) {
  const { teamSetId, variant } = await seed(info, { radio: true })
  return withDb(async (db) => {
    const title = `E2E-Funkplan ${variant}`
    await db.delete(s.mission).where(eq(s.mission.title, title))
    const [zeus, lead, crew] = [await member(db, 'radiozeus', variant), await member(db, 'radiolead', variant), await member(db, 'radiocrew', variant)]
    const d = new Date(Date.now() + 20 * 24 * 3600_000)
    const groups = await loadSlotList(db, { teamSetId })
    const r = await createMission(db, { id: zeus, callsign: callsignOf('radiozeus', variant), permissions: ['mission.create', 'mission.manage'] }, {
      type: 'main_event',
      title,
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      start: '19:00',
      end: '22:00',
      mapId: null,
      mapName: 'E2E-Insel',
      loadoutId: null,
      dlcIds: [],
      zeusIds: [zeus],
      builderId: zeus,
      teamSetId,
      groups: groups.map(g => ({ ...g, id: undefined, slots: g.slots.map(x => ({ ...x, id: undefined })) })),
      limitsOverridden: true,
    })
    const mg = await loadSlotList(db, { missionId: r.id })
    const alpha = mg.find(g => g.key === 'alpha')!
    for (const [memberId, slotId] of [[lead, alpha.slots[0]!.id!], [crew, alpha.slots[2]!.id!]] as const) {
      await db.insert(s.signup).values({ missionId: r.id, memberId, status: 'yes' })
      await db.insert(s.slotAssignment).values({ missionId: r.id, slotId, memberId })
    }
    await db.insert(s.briefing).values({ missionId: r.id, data: { auftrag: 'E2E: Meldungen auf [Frequenz Alpha 1].' } })
    return { id: r.id, title }
  })
}

async function openBriefing(page: Page, m: { id: number, title: string }) {
  await page.goto(`/portal/missionen/${m.id}`)
  await expect(page.getByTestId('mission-heading')).toHaveText(m.title)
  await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
}

test.describe('Funkplan', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Geräte und Standard gelten für alle: nacheinander laufen lassen
  test.describe.configure({ mode: 'default' })

  test('Katalog: Einstellart und Band; Team-Vorlage: Frequenzen vorschlagen, Hinweise sperren nicht', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'Verwaltung nur im Desktop-Lauf')
    await reset('radiozeus', info)
    const { name, teamSetId } = await seed(info)
    const CH = chOf(info)
    await login(page, 'radiozeus', info)

    // Katalog: Band einzeln eintragen (jedes Feld speichert für sich, halbes Paar ist erlaubt)
    await page.goto('/portal/admin/katalog')
    // Funkgeräte zeigen 5 je Seite: per Suche finden
    const radioSearch = page.getByRole('textbox', { name: 'Funkgeräte suchen' })
    await radioSearch.fill(CH)
    const row = page.getByTestId('catalog-radio').filter({ has: page.getByRole('textbox', { name: `Name ${CH}` }) })
    await row.getByRole('textbox', { name: `Band von ${CH}` }).fill('30')
    await row.getByRole('textbox', { name: `Band von ${CH}` }).blur()
    await expect(page.getByText(`${CH} gespeichert.`).first()).toBeVisible()
    await expect(row).toContainText('Bis-Wert fehlt, noch keine Prüfung')
    await row.getByRole('textbox', { name: `Band bis ${CH}` }).fill('87,975')
    await row.getByRole('textbox', { name: `Band bis ${CH}` }).blur()
    await expect.poll(() => withDb(async db => (await db.select().from(s.catalogRadio).where(eq(s.catalogRadio.name, CH)))[0])).toMatchObject({ bandMin: 30, bandMax: 87.975 })
    await expect(row).toContainText('(sonst rot)')

    // Block/Kanal-Gerät; das Band bleibt für den Rückweg gespeichert
    await row.getByRole('combobox', { name: `Einstellung ${CH}` }).selectOption('kanal')
    await expect(page.getByText(`${CH} gespeichert.`).first()).toBeVisible()
    await row.getByRole('textbox', { name: `Blöcke ${CH}` }).fill('16')
    await row.getByRole('textbox', { name: `Blöcke ${CH}` }).blur()
    await expect(page.getByText(`${CH} gespeichert.`).first()).toBeVisible()
    await row.getByRole('textbox', { name: `Kanäle ${CH}` }).fill('16')
    await row.getByRole('textbox', { name: `Kanäle ${CH}` }).blur()
    await expect.poll(() => withDb(async db => (await db.select().from(s.catalogRadio).where(eq(s.catalogRadio.name, CH)))[0])).toMatchObject({ tuning: 'kanal', blocks: 16, channels: 16, bandMin: 30, bandMax: 87.975 })
    await radioSearch.fill(SR)
    await expect(page.getByTestId('catalog-radio').filter({ has: page.getByRole('textbox', { name: `Name ${SR}` }) }).getByRole('textbox', { name: `Band von ${SR}` })).toHaveValue('200')
    await page.getByTestId('catalog-radios').screenshot({ path: info.outputPath('funk-katalog.png') })

    // Team-Vorlage
    await page.goto('/portal/admin/slotvorlagen')
    await page.getByTestId('teamset-select').selectOption({ label: name })
    const box = page.getByTestId('template-radio')
    await expect(box.getByTestId('radio-summary')).toHaveText('noch keine Frequenzen')
    await box.getByTestId('radio-suggest').click()
    await expect(box.getByRole('textbox', { name: 'Frequenz Führungsnetz' })).toHaveValue('305.0000')
    await expect(page.getByRole('textbox', { name: 'Frequenz Foxtrott Team' })).toHaveValue('210.0000')
    await expect(page.getByRole('textbox', { name: 'Frequenz Alpha Team', exact: true })).toHaveValue('211.0000')
    await expect(page.getByRole('textbox', { name: 'Frequenz Alpha Team 2' })).toHaveValue('211.2000')
    await expect(box.getByTestId('radio-summary')).toContainText('ohne Hinweis')

    // Doppelte Frequenz und außerhalb des Bands: Hinweise, Speichern geht trotzdem
    await page.getByRole('textbox', { name: 'Frequenz Alpha Team 2' }).fill('211.1')
    await expect(box.getByTestId('radio-conflict')).toContainText('Alpha 1 und Alpha 2')
    await page.getByRole('button', { name: 'Alpha Team 2 hoch' }).click()
    await expect(page.getByRole('textbox', { name: 'Frequenz Alpha Team 2' })).toHaveValue('211.2000')
    await page.getByRole('textbox', { name: 'Frequenz Alpha Team 2' }).fill('260')
    await expect(page.getByTestId('team-radio').getByTestId('radio-check').filter({ hasText: 'Außerhalb des Bands' })).toHaveAttribute('data-level', 'error')
    await box.screenshot({ path: info.outputPath('funk-vorlage-netze.png') })
    await page.getByTestId('template-team').filter({ hasText: 'Team 2' }).first().screenshot({ path: info.outputPath('funk-vorlage-team.png') })
    await page.getByTestId('template-save').click()
    await expect(page.getByText('Vorlage gespeichert.').first()).toBeVisible()

    const saved = await withDb(async db => ({ set: (await db.select().from(s.teamSet).where(eq(s.teamSet.id, teamSetId)))[0], groups: await loadSlotList(db, { teamSetId }) }))
    expect(saved.set?.radio?.nets[0]).toMatchObject({ name: 'Führungsnetz', call: 'Hotel', value: '305.0000' })
    const alpha = saved.groups.find(g => g.key === 'alpha')!
    expect(alpha.radio).toMatchObject({ sr: { value: '211.0000' }, lr: 'fuehrung' })
    expect(alpha.squads.map(q => q.radio?.value)).toEqual(['211.1000', '260'])
    expect(saved.groups.find(g => g.key === 'zeus')!.radio?.sr ?? null).toBeNull()

    // Longrange-Netz direkt aus der Auswahl „Gerät 2“ anlegen
    const lrAlpha = page.getByRole('combobox', { name: 'Longrange Alpha' })
    await lrAlpha.selectOption({ label: '+ Neues Longrange-Netz' })
    await expect(box.getByTestId('radio-lr-net')).toHaveCount(2)
    await expect(box.getByRole('textbox', { name: 'Name Longrange-Netz 2', exact: true })).toHaveValue('Longrange 2')
    await expect(lrAlpha).toHaveValue('lr')
  })

  test('Kanal-Gerät (SEM 70): AKW oder HW, Raster 25 kHz', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'Verwaltung nur im Desktop-Lauf')
    await reset('radiozeus', info)
    const { name, teamSetId } = await seed(info)
    const SEM = semOf(info)
    await login(page, 'radiozeus', info)

    // Katalog zeigt Einstellart, Bezeichnungen und Raster
    await page.goto('/portal/admin/katalog')
    await page.getByRole('textbox', { name: 'Funkgeräte suchen' }).fill(SEM)
    const row = page.getByTestId('catalog-radio').filter({ has: page.getByRole('textbox', { name: `Name ${SEM}` }) })
    await expect(row.getByRole('combobox', { name: `Einstellung ${SEM}` })).toHaveValue('preset')
    await expect(row.getByRole('textbox', { name: `Bezeichnung Kanalwahl ${SEM}` })).toHaveValue('AKW')
    await expect(row.getByRole('textbox', { name: `Bezeichnung freie Frequenz ${SEM}` })).toHaveValue('HW')
    await expect(row.getByRole('textbox', { name: `Kanäle ${SEM}` })).toHaveValue('999')
    await expect(row.getByRole('textbox', { name: `Raster ${SEM}` })).toHaveValue('25')
    await row.screenshot({ path: info.outputPath('funk-katalog-sem70.png') })

    await page.goto('/portal/admin/slotvorlagen')
    await page.getByTestId('teamset-select').selectOption({ label: name })
    await page.getByTestId('template-radio').getByTestId('radio-suggest').click()
    await page.getByRole('combobox', { name: 'Gerät Alpha Team 2' }).selectOption({ label: SEM })
    const mode = page.getByRole('combobox', { name: 'Einstellung Alpha Team 2' })
    const field = page.getByRole('textbox', { name: 'Frequenz Alpha Team 2' })

    // Wechsel von MHz auf das Kanal-Gerät: Start mit AKW 1
    await expect(mode).toHaveValue('channel')
    await expect(field).toHaveValue('1')

    // HW: Frequenz außerhalb des Rasters ist rot, ± springt ins Raster
    await mode.selectOption('free')
    await expect(field).toHaveValue('30.0000')
    await field.fill('47.01')
    const team = page.getByTestId('template-team').filter({ hasText: 'Team 2' }).first()
    await expect(page.getByTestId('team-radio').getByTestId('radio-check').filter({ hasText: '25-kHz-Schritten' })).toHaveAttribute('data-level', 'error')
    await page.getByRole('button', { name: 'Alpha Team 2 hoch' }).click()
    await expect(field).toHaveValue('47.0250')
    await expect(mode).toHaveValue('free')
    await team.screenshot({ path: info.outputPath('funk-vorlage-sem70-hw.png') })

    // AKW: Kanal 001–999
    await mode.selectOption('channel')
    await expect(field).toHaveValue('1')
    await page.getByRole('button', { name: 'Alpha Team 2 hoch' }).click()
    await expect(field).toHaveValue('2')
    await field.fill('1000')
    await expect(page.getByTestId('team-radio').getByTestId('radio-check').filter({ hasText: 'AKW 001–999' })).toHaveAttribute('data-level', 'error')
    await field.fill('5')
    await team.screenshot({ path: info.outputPath('funk-vorlage-sem70-akw.png') })
    await page.getByTestId('template-save').click()
    await expect(page.getByText('Vorlage gespeichert.').first()).toBeVisible()
    const groups = await withDb(db => loadSlotList(db, { teamSetId }))
    expect(groups.find(g => g.key === 'alpha')!.squads[1]!.radio?.value).toBe('5')
  })

  test('Mission: Funkzettel je Slot, Teamführer ändert sein Team, Zeus alle Netze', async ({ browser }, info) => {
    for (const k of ['radiozeus', 'radiolead', 'radiocrew'] as const) await reset(k, info)
    const m = await seedMission(info)
    const desktop = info.project.name !== 'mobile'

    // Mannschaft: ein Gerät, kein Bearbeiten; Platzhalter im Briefing
    const crewCtx = await browser.newContext()
    const crew = await crewCtx.newPage()
    await login(crew, 'radiocrew', info)

    // Slotliste: Frequenz an jedem Abschnitt, Longrange im Kopf der Führer-Teams
    await crew.goto(`/portal/missionen/${m.id}`)
    const alpha = crew.getByTestId('group-alpha')
    await expect(alpha.getByTestId('group-radio-freq')).toHaveText(['· 211.0000 MHz', '· 211.1000 MHz', '· 211.2000 MHz'])
    await expect(alpha.getByTestId('group-radio-lr')).toHaveText('Longrange · Führungsnetz · 305.0000 MHz')
    await expect(crew.getByTestId('group-zeus').getByTestId('group-radio-lr')).toHaveText('Hotel · hört Longrange')
    if (desktop) {
      await crew.setViewportSize({ width: 1440, height: 1100 })
      await crew.getByTestId('group-zeus').evaluate(e => e.scrollIntoView({ block: 'start' }))
      await crew.evaluate(() => window.scrollBy(0, -260))
      await crew.screenshot({ path: info.outputPath('funk-slotliste.png') })
    }

    await openBriefing(crew, m)
    const card = crew.getByTestId('radio-card')
    await expect(card).toContainText('Alpha 1')
    await expect(card.getByTestId('radio-card-entry')).toHaveCount(1)
    await expect(card.getByTestId('radio-card-entry')).toContainText('211.1000 MHz')
    await expect(crew.getByTestId('briefing-view')).toContainText('E2E: Meldungen auf 211.1000 MHz.')
    await expect(crew.getByTestId('radio-plan')).toBeVisible()
    await expect(crew.getByTestId('radio-edit')).toHaveCount(0)
    await crewCtx.close()

    // Teamführer: zwei Geräte, meldet an Foxtrott; darf nur sein Team ändern
    const leadCtx = await browser.newContext()
    const lead = await leadCtx.newPage()
    await login(lead, 'radiolead', info)
    await openBriefing(lead, m)
    const lc = lead.getByTestId('radio-card')
    await expect(lc.getByTestId('radio-card-entry')).toHaveText([/Alpha · Gruppenführung.*211\.0000 MHz/, /Führungsnetz.*305\.0000 MHz/])
    await expect(lc).toContainText('Meldet an: Foxtrott')
    await expect(lc.getByTestId('radio-card-squad')).toHaveText([/Team 1.*211\.1000 MHz/, /Team 2.*211\.2000 MHz/])
    if (desktop) await lc.screenshot({ path: info.outputPath('funk-zettel-gf.png') })
    await lc.getByTestId('radio-card-edit').click()
    await expect(lead.getByRole('textbox', { name: 'Frequenz Führungsnetz' })).toHaveCount(0)
    await lead.getByRole('textbox', { name: 'Frequenz Alpha · Team 1' }).fill('211.5333')
    await lead.getByTestId('radio-save').click()
    await expect(lead.getByText('Funkplan gespeichert.').first()).toBeVisible()
    await expect(lead.locator('[data-net="squad:alpha:1"]')).toContainText('211.5333 MHz')
    expect((await lead.request.post(`/api/missions/${m.id}/radio`, { data: { nets: [] } })).status()).toBe(403)
    expect((await lead.request.post(`/api/missions/${m.id}/radio`, { data: { teams: { fox: { sr: { radioId: null, value: '1' } } } } })).status()).toBe(403)
    await leadCtx.close()

    // Zeus: Longrange außerhalb der Empfehlung (gelb), ↺ Vorlage für Team 1
    const zeusCtx = await browser.newContext()
    const zeus = await zeusCtx.newPage()
    await login(zeus, 'radiozeus', info)
    await openBriefing(zeus, m)
    await zeus.getByTestId('radio-edit').click()
    await zeus.getByRole('textbox', { name: 'Frequenz Führungsnetz' }).fill('330')
    await zeus.getByRole('button', { name: 'Alpha · Team 1 auf Vorlage' }).click()
    await expect(zeus.getByRole('textbox', { name: 'Frequenz Alpha · Team 1' })).toHaveValue('211.1000')
    await zeus.getByTestId('radio-save').click()
    await expect(zeus.getByText('Funkplan gespeichert.').first()).toBeVisible()
    const lr = zeus.locator('[data-net="lr:fuehrung"]')
    await expect(lr).toContainText('330.0000 MHz')
    await expect(lr.getByTestId('radio-check')).toHaveAttribute('data-level', 'warn')
    await expect(zeus.locator('[data-net="squad:alpha:1"]')).toContainText('211.1000 MHz')
    await expect(zeus.getByTestId('radio-reports')).toContainText('Alpha → Foxtrott')
    if (desktop) {
      await zeus.getByTestId('radio-plan').screenshot({ path: info.outputPath('funk-briefing-zeus.png') })
    }
    await zeusCtx.close()
  })
})
