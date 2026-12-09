import { crc32, deflateSync } from 'node:zlib'
import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { and, eq, inArray, loadSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { galleryWeek } from '@eudef/domain'
import { galleryAction, uploadImage } from '../../server/lib/gallery.ts'
import { createMission } from '../../server/lib/mission-create.ts'
import { callsignOf, type PersonKey, variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Einsatz-Galerie: Reiter „04 Bilder“ ab Missionsbeginn, Hochladen mit Verkleinern im Browser, Markieren, Stimme,
 * Melden (ab 2 Meldungen ausgeblendet), Moderation im Adminpanel mit Papierkorb, Bild der Woche im Dashboard.
 * Erfundene Personen und Mission „E2E-Galerie“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
type Db = ReturnType<typeof openDb>['db']

async function withDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(url())
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

async function member(db: Db, key: PersonKey, variant: 1 | 2) {
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(key, variant)))
  return m!.id
}

/** Erfundener „Screenshot“: Farbverlauf als PNG (RGB, ohne Bibliothek) */
function png(w: number, h: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(td))
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1)
    for (let x = 0; x < w; x++) {
      const o = row + 1 + x * 3
      raw[o] = Math.round(232 - (y / h) * 200)
      raw[o + 1] = Math.round(162 - (y / h) * 120 + (x / w) * 20)
      raw[o + 2] = Math.round(90 - (y / h) * 40 + (x / w) * 60)
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

/** Laufende Mission (Beginn vor einer Stunde) mit Bildschütze und Bildkamerad in Slots */
async function seedMission(info: TestInfo) {
  const variant = variantOf(info.project.name)
  return withDb(async (db) => {
    const title = `E2E-Galerie ${variant}`
    await db.delete(s.mission).where(eq(s.mission.title, title))
    const [shooter, mate, mod] = [await member(db, 'galshooter', variant), await member(db, 'galmate', variant), await member(db, 'galmod', variant)]
    const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
    const slot = (): StoredGroup['slots'][number] => ({ roleId: role!.id, areaId: role!.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
    const d = new Date(Date.now() + 20 * 24 * 3600_000)
    const r = await createMission(db, { id: mod, callsign: callsignOf('galmod', variant), permissions: ['mission.create', 'mission.manage'] }, {
      type: 'main_event',
      title,
      date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      start: '19:00',
      end: '22:00',
      mapId: null,
      mapName: 'E2E-Insel',
      loadoutId: null,
      dlcIds: [],
      zeusIds: [mod],
      builderId: mod,
      teamSetId: null,
      groups: [{ key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', radio: null, squads: [], slots: [slot(), slot(), slot()] }],
      limitsOverridden: true,
    })
    // Vorbei, aber noch ohne AAR: der Reiter „04 Bilder“ ist offen, und die Mission drängt sich nicht in „Nächste Einsätze“
    await db.update(s.mission).set({ status: 'published', startsAt: new Date(Date.now() - 3 * 3600_000), endsAt: new Date(Date.now() - 600_000), closedAt: new Date(Date.now() - 600_000) }).where(eq(s.mission.id, r.id))
    // Galmod ist nur Zeus über die Eckdaten; für den Test reicht, dass er nicht im Slot ist
    await db.delete(s.missionZeus).where(eq(s.missionZeus.missionId, r.id))
    const mg = await loadSlotList(db, { missionId: r.id })
    const alpha = mg.find(g => g.key === 'alpha')!
    for (const [memberId, slotId] of [[shooter, alpha.slots[0]!.id!], [mate, alpha.slots[1]!.id!]] as const) {
      await db.insert(s.signup).values({ missionId: r.id, memberId, status: 'yes' })
      await db.insert(s.slotAssignment).values({ missionId: r.id, slotId, memberId })
    }
    await db.insert(s.briefing).values({ missionId: r.id, data: { phasen: [{ name: 'Verlegen', trigger: '', text: '' }, { name: 'Durchführen', trigger: '', text: '' }] } })
    return { id: r.id, title, shooter, mate, mod, variant }
  })
}

async function openGallery(page: Page, id: number) {
  await page.goto(`/portal/missionen/${id}?tab=bilder`)
  await expect(page.getByTestId('gallery')).toBeVisible()
}

test.describe('Einsatz-Galerie', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Beide Tests legen dieselbe Mission neu an: im selben Lauf nacheinander
  test.describe.configure({ mode: 'default' })

  test('Hochladen, markieren, abstimmen, melden; Moderation löscht und stellt wieder her', async ({ page, browser }, info) => {
    test.skip(info.project.name === 'mobile', 'Ablauf nur im Desktop-Lauf')
    for (const k of ['galshooter', 'galmate', 'galmod'] as const) await reset(k, info)
    const m = await seedMission(info)
    const mateName = callsignOf('galmate', m.variant)

    // Uploader: Reiter „04 Bilder“, Bild wird im Browser auf 2560 px WebP verkleinert
    await login(page, 'galshooter', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await page.getByTestId('tab-bilder').click()
    await expect(page.getByTestId('gallery-empty')).toContainText('Lad das erste hoch')
    await expect(page.getByTestId('gallery-window')).toContainText('0 von 10 eigenen')
    await page.getByTestId('gallery-upload-toggle').click()
    await page.getByTestId('gallery-file').setInputFiles({ name: 'screenshot.png', mimeType: 'image/png', buffer: png(3200, 1800) })
    await expect(page.getByTestId('gallery-upload-info')).toContainText('3200×1800')
    await expect(page.getByTestId('gallery-upload-info')).toContainText('→ 2560×1440 WebP')
    await page.getByTestId('gallery-title').fill('E2E Konvoi im Morgengrauen')
    await page.getByRole('combobox', { name: 'Phase' }).selectOption('Durchführen')
    await page.getByRole('combobox', { name: 'Person markieren' }).selectOption({ label: mateName })
    await page.getByTestId('gallery-upload').screenshot({ path: info.outputPath('galerie-hochladen.png') })
    await page.getByTestId('gallery-upload-send').click()
    await expect(page.getByTestId('gallery-tile')).toHaveCount(1)
    await expect(page.getByTestId('gallery-window')).toContainText('1 von 10 eigenen')
    const img = await withDb(async db => (await db.select().from(s.galleryImage).where(eq(s.galleryImage.missionId, m.id)))[0]!)
    expect(img).toMatchObject({ width: 2560, height: 1440, phase: 'Durchführen', title: 'E2E Konvoi im Morgengrauen', uploaderId: m.shooter })
    const files = await withDb(db => db.select({ mime: s.upload.mime }).from(s.upload).where(inArray(s.upload.id, [img.largeUploadId, img.thumbUploadId])))
    expect(files.map(f => f.mime)).toEqual(['image/webp', 'image/webp'])
    await page.getByTestId('gallery-tile').click()
    await expect(page.getByTestId('gallery-vote-box')).toContainText('Eigene Bilder kannst du nicht wählen.')
    await expect(page.getByTestId('gallery-large')).toHaveJSProperty('naturalWidth', 2560)
    await page.getByTestId('gallery-close').click()

    // Kamerad: markiert, gibt seine Stimme, entfernt die eigene Markierung, meldet
    const mateCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const mp = await mateCtx.newPage()
    await login(mp, 'galmate', info)
    await openGallery(mp, m.id)
    await mp.getByTestId('gallery-filter-me').click()
    await expect(mp.getByTestId('gallery-tile')).toHaveCount(1)
    await mp.getByTestId('gallery-tile').click()
    await expect(mp.getByTestId('gallery-tag-list')).toContainText(mateName)
    await mp.getByTestId('gallery-vote').click()
    await expect(mp.getByTestId('gallery-vote')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => withDb(async db => (await db.select().from(s.galleryVote).where(eq(s.galleryVote.memberId, m.mate))).map(v => v.imageId))).toEqual([img.id])
    await mp.getByTestId('gallery-like').click()
    await expect(mp.getByTestId('gallery-like')).toHaveAttribute('aria-pressed', 'true')
    await expect(mp.getByTestId('gallery-like')).toContainText('Gefällt mir · 1')
    await mp.getByTestId('gallery-lightbox').screenshot({ path: info.outputPath('galerie-grossansicht.png') })
    await mp.getByTestId('gallery-untag-self').click()
    await expect(mp.getByTestId('gallery-tag-list')).toContainText('niemand markiert')
    await mp.getByTestId('gallery-report-open').click()
    await mp.getByTestId('gallery-report').getByLabel('Echte Person oder echte Daten erkennbar').check()
    await mp.getByTestId('gallery-report-send').click()
    await expect(mp.getByTestId('gallery-lightbox')).toContainText('Von dir gemeldet')

    // Zweite Meldung (Moderator ohne Moderationsrecht im Aufruf): ab 2 Meldungen ausgeblendet
    await withDb(db => galleryAction(db, { id: m.mod, callsign: 'x', permissions: [], isSuperuser: false }, img.id, { action: 'report', reason: 'rules' }))
    await mp.reload()
    await expect(mp.getByTestId('gallery-empty')).toBeVisible()
    // Der Uploader sieht es ausgegraut mit Hinweis
    await openGallery(page, m.id)
    await expect(page.getByTestId('gallery-tile')).toHaveAttribute('data-status', 'hidden')

    // Moderation: Gemeldet → löschen mit Grund → Papierkorb → wiederherstellen → Protokoll
    const modCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const mo = await modCtx.newPage()
    await login(mo, 'galmod', info)
    await mo.goto('/portal/admin/galerie')
    const card = mo.getByTestId('gal-reported').filter({ hasText: m.title })
    await expect(card).toContainText('AUSGEBLENDET · 2 MELDUNGEN')
    await expect(card).toContainText('Echte Person oder echte Daten erkennbar')
    await card.screenshot({ path: info.outputPath('galerie-gemeldet.png') })
    await card.getByRole('combobox', { name: 'Grund beim Löschen' }).selectOption('duplicate')
    await card.getByTestId('gal-delete').click()
    await expect(mo.getByText('gelöscht und im Papierkorb').first()).toBeVisible()
    const note = await withDb(async db => (await db.select({ title: s.notification.title, body: s.notification.body }).from(s.notificationReceipt)
      .innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId))
      .where(and(eq(s.notificationReceipt.memberId, m.shooter), eq(s.notification.title, 'Dein Bild wurde gelöscht'))))[0])
    expect(note?.body).toContain('Grund: Doppelt')
    expect(note?.body).not.toContain(callsignOf('galmod', m.variant))
    await mo.getByTestId('gal-tab-bin').click()
    const bin = mo.getByTestId('gal-trash').filter({ hasText: m.title })
    await expect(bin).toContainText('Grund: Doppelt')
    await bin.screenshot({ path: info.outputPath('galerie-papierkorb.png') })
    await bin.getByTestId('gal-restore').click()
    await expect(mo.getByText('Wieder in der Galerie.').first()).toBeVisible()
    await mo.getByTestId('gal-tab-log').click()
    await expect(mo.getByTestId('gal-log').filter({ hasText: 'E2E Konvoi' }).first()).toContainText('Wiederhergestellt')
    // Einstellungen ändern nur Superuser
    await mo.getByTestId('gal-tab-set').click()
    await expect(mo.getByTestId('gal-set-hideAt')).toBeDisabled()
    await mo.getByTestId('gal-settings').screenshot({ path: info.outputPath('galerie-einstellungen.png') })

    // Wieder sichtbar für den Kameraden
    await mp.reload()
    await expect(mp.getByTestId('gallery-tile')).toHaveCount(1)
    await expect(mp.getByTestId('gallery-tile')).toHaveAttribute('data-status', 'visible')
    await mateCtx.close()
    await modCtx.close()
  })

  test('Bild der Woche im Dashboard, Großansicht auf dem Handy', async ({ page }, info) => {
    for (const k of ['galshooter', 'galmate', 'galmod'] as const) await reset(k, info)
    const m = await seedMission(info)
    // Bild aus der letzten Woche mit einer Stimme der letzten Woche → Bild der Woche
    const lastWeek = new Date(Date.now() - 7 * 864e5)
    const id = await withDb(async (db) => {
      const big = png(1280, 720).toString('base64')
      const small = png(480, 270).toString('base64')
      const r = await uploadImage(db, { id: m.shooter, callsign: 'x', permissions: [], isSuperuser: false }, m.id, { title: `E2E Abendrot ${m.variant}`, phase: 'Verlegen', tags: [m.mate], width: 1280, height: 720, large: big, thumb: small })
      await db.update(s.galleryImage).set({ createdAt: lastWeek }).where(eq(s.galleryImage.id, r.id))
      // Stimmen früherer Läufe sind mit deren Mission (neu angelegt in seedMission) schon weg
      await db.insert(s.galleryVote).values({ week: galleryWeek(lastWeek), memberId: m.mate, imageId: r.id })
      return r.id
    })
    await login(page, 'galmate', info)
    await page.goto('/portal')
    await page.getByTestId('dash-recap-toggle').click()
    const card = page.getByTestId('dash-gallery-week')
    // Desktop und Handy laufen parallel: gewinnen kann das Bild des einen oder anderen Laufs
    await expect(card).toContainText(/E2E Abendrot [12]/)
    await expect(card).toContainText('1 Stimme')
    await card.click()
    await expect(page.getByTestId('gallery-lightbox')).toBeVisible()
    await expect(page.getByTestId('gallery-large')).toHaveJSProperty('naturalWidth', 1280)
    // Hochgeladen letzte Woche: diese Woche noch wählbar
    await expect(page.getByTestId('gallery-vote-box')).toContainText('Du hast diese Woche noch eine Stimme.')
    if (info.project.name === 'mobile') await page.screenshot({ path: info.outputPath('galerie-handy.png') })
    else {
      await page.getByTestId('gallery-close').click()
      await page.getByTestId('gallery').screenshot({ path: info.outputPath('galerie-reiter.png') })
    }
    expect(id).toBeGreaterThan(0)
  })
})
