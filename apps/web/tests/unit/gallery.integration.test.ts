/**
 * Einsatz-Galerie gegen eine echte MySQL: Hochladen nur für Teilnehmer, Kontingent, Stimme je Woche, Ausblenden nach
 * Meldungen, Moderation mit Papierkorb und Benachrichtigung ohne Moderatorname, Papierkorb-Job, Bild der Woche,
 * Datenschutz (Auskunft, Mitlöschen oder anonym behalten). Ohne DATABASE_URL übersprungen. Erfundene Personen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { galleryWeek } from '@eudef/domain'
import {
  galleryAction, galleryAdmin, galleryPrivacyRows, type GalleryViewer, lastWeekPick, missionGallery, purgeGalleryTrash, purgeMemberGallery,
  saveGallerySettings, topImages, uploadImage,
} from '../../server/lib/gallery.ts'

const url = process.env.DATABASE_URL
/** Nur der Dateikopf zählt beim Server (er rechnet nicht selbst um) */
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(64, 7)]).toString('base64')
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(64, 3)]).toString('base64')

describe.skipIf(!url)('Einsatz-Galerie gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `ga${Date.now().toString(36)}`
  const ids = { up: 0, mate: 0, mod: 0, out: 0 }
  let missionId = 0
  const now = new Date()
  const viewer = (k: keyof typeof ids, mod = false): GalleryViewer => ({ id: ids[k], callsign: `${tag}-${k}`, permissions: mod ? ['gallery.moderate'] : [], isSuperuser: false })
  const up = (k: keyof typeof ids, title = 'Bild') => uploadImage(db, viewer(k), missionId, { title, phase: '', tags: [ids.mate, ids.out], width: 2560, height: 1440, large: WEBP, thumb: PNG }, now)

  beforeAll(async () => {
    for (const k of Object.keys(ids) as (keyof typeof ids)[]) ids[k] = (await db.insert(s.member).values({ callsign: `${tag}-${k}` }))[0].insertId
    missionId = (await db.insert(s.mission).values({ type: 'main_event', status: 'published', title: `${tag} Einsatz`, startsAt: new Date(now.getTime() - 3_600_000), endsAt: new Date(now.getTime() + 3_600_000) }))[0].insertId
    // Teilnehmer vor dem AAR: Zeus und Slotbelegung; hier reichen zwei Zeus
    await db.insert(s.missionZeus).values([{ missionId, memberId: ids.up, position: 0 }, { missionId, memberId: ids.mate, position: 1 }])
    await saveGallerySettings(db, { id: ids.mod, callsign: 'x' }, { maxPerMission: 2, hideAt: 2 })
  })

  afterAll(async () => {
    await db.delete(s.mission).where(eq(s.mission.id, missionId))
    await db.delete(s.member).where(inArray(s.member.id, Object.values(ids)))
    await db.delete(s.setting).where(eq(s.setting.key, 'gallery'))
    await pool.end()
  })

  it('Hochladen: nur Teilnehmer, Markierungen nur von Teilnehmern, Kontingent je Person', async () => {
    await expect(up('out')).rejects.toThrow(/Teilnehmer und Zeus/)
    const a = await up('up', `${tag} erstes`)
    const [img] = await db.select().from(s.galleryImage).where(eq(s.galleryImage.id, a.id))
    expect(img).toMatchObject({ width: 2560, height: 1440, status: 'visible', uploaderId: ids.up })
    const files = await db.select({ variant: s.galleryFile.variant, mime: s.galleryFile.mime }).from(s.galleryFile).where(eq(s.galleryFile.imageId, a.id))
    expect(files.sort((x, y) => x.variant.localeCompare(y.variant))).toEqual([{ variant: 'large', mime: 'image/webp' }, { variant: 'thumb', mime: 'image/png' }])
    // „out“ ist kein Teilnehmer und wird nicht markiert
    expect((await db.select().from(s.galleryTag).where(eq(s.galleryTag.imageId, a.id))).map(t => t.memberId)).toEqual([ids.mate])
    await expect(uploadImage(db, viewer('up'), missionId, { title: '', phase: '', tags: [], width: 10, height: 10, large: Buffer.from('<svg/>').toString('base64'), thumb: PNG }, now)).rejects.toThrow(/Nur Bilder/)
    await up('up', `${tag} zweites`)
    await expect(up('up')).rejects.toThrow(/Höchstens 2/)
  })

  it('Stimme: eine je Woche, nicht für eigene; Melden blendet ab der Schwelle aus', async () => {
    const g = await missionGallery(db, viewer('mate'), missionId, now)
    const [first, second] = g.images
    expect(first!.votable).toBe(true)
    await galleryAction(db, viewer('mate'), first!.id, { action: 'vote', on: true }, now)
    await galleryAction(db, viewer('mate'), second!.id, { action: 'vote', on: true }, now)
    const votes = await db.select().from(s.galleryVote).where(eq(s.galleryVote.memberId, ids.mate))
    expect(votes).toHaveLength(1)
    expect(votes[0]).toMatchObject({ imageId: second!.id, week: galleryWeek(now) })
    await expect(galleryAction(db, viewer('up'), first!.id, { action: 'vote', on: true }, now)).rejects.toThrow(/Eigene/)

    await expect(galleryAction(db, viewer('up'), first!.id, { action: 'report', reason: 'rules' }, now)).rejects.toThrow(/Eigene/)
    expect(await galleryAction(db, viewer('mate'), first!.id, { action: 'report', reason: 'real' }, now)).toMatchObject({ hidden: false })
    await expect(galleryAction(db, viewer('mate'), first!.id, { action: 'report', reason: 'real' }, now)).rejects.toThrow(/schon gemeldet/)
    expect(await galleryAction(db, viewer('out'), first!.id, { action: 'report', reason: 'unfit', note: 'zu dunkel' }, now)).toMatchObject({ hidden: true })
    // Ausgeblendet: Mitglieder sehen es nicht mehr, Uploader und Moderation schon
    expect((await missionGallery(db, viewer('mate'), missionId, now)).images.map(i => i.id)).not.toContain(first!.id)
    expect((await missionGallery(db, viewer('up'), missionId, now)).images.find(i => i.id === first!.id)?.status).toBe('hidden')
    expect((await missionGallery(db, viewer('mod', true), missionId, now)).images.find(i => i.id === first!.id)?.reports).toBe(2)
  })

  it('Gefällt mir: jederzeit, auch für alte Bilder, eins je Person; nicht für eigene', async () => {
    const [img] = await db.select().from(s.galleryImage).where(eq(s.galleryImage.title, `${tag} zweites`))
    const later = new Date(now.getTime() + 90 * 864e5)
    const before = (await missionGallery(db, viewer('mate'), missionId, later)).images.find(i => i.id === img!.id)!
    expect(before).toMatchObject({ votable: false, likable: true, liked: false, likes: 0 })
    await galleryAction(db, viewer('mate'), img!.id, { action: 'like', on: true }, later)
    await galleryAction(db, viewer('mate'), img!.id, { action: 'like', on: true }, later)
    await galleryAction(db, viewer('mod', true), img!.id, { action: 'like', on: true }, later)
    expect((await missionGallery(db, viewer('mate'), missionId, later)).images.find(i => i.id === img!.id)).toMatchObject({ liked: true, likes: 2 })
    await expect(galleryAction(db, viewer('up'), img!.id, { action: 'like', on: true }, later)).rejects.toThrow(/Eigene/)
    await galleryAction(db, viewer('mate'), img!.id, { action: 'like', on: false }, later)
    expect((await missionGallery(db, viewer('mate'), missionId, later)).images.find(i => i.id === img!.id)).toMatchObject({ liked: false, likes: 1 })
  })

  it('Moderation: löschen mit Grund (Papierkorb, Nachricht ohne Namen), wiederherstellen, Job leert den Papierkorb', async () => {
    const [img] = await db.select().from(s.galleryImage).where(eq(s.galleryImage.title, `${tag} erstes`))
    // Der Uploader sieht sein ausgeblendetes Bild, darf es aber nicht freigeben
    await expect(galleryAction(db, viewer('up'), img!.id, { action: 'release' }, now)).rejects.toThrow(/Moderatoren/)
    await expect(galleryAction(db, viewer('mate'), img!.id, { action: 'release' }, now)).rejects.toThrow(/nicht gefunden/)
    const admin = await galleryAdmin(db, viewer('mod', true), now)
    expect(admin.reported.find(r => r.id === img!.id)?.reports.map(r => r.reason)).toEqual(['Echte Person oder echte Daten erkennbar', 'Unpassend'])

    await galleryAction(db, viewer('mod', true), img!.id, { action: 'delete', reason: 'duplicate', note: 'gibt es zweimal' }, now)
    const [n] = await db.select({ title: s.notification.title, body: s.notification.body }).from(s.notificationReceipt)
      .innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId)).where(eq(s.notificationReceipt.memberId, ids.up))
    expect(n?.title).toBe('Dein Bild wurde gelöscht')
    expect(n?.body).toContain('Doppelt: gibt es zweimal')
    expect(n?.body).not.toContain(`${tag}-mod`)
    const reports = await db.select().from(s.galleryReport).where(eq(s.galleryReport.imageId, img!.id))
    expect(reports.every(r => r.outcome === 'deleted' && r.resolvedAt)).toBe(true)
    expect((await missionGallery(db, viewer('up'), missionId, now)).images.map(i => i.id)).not.toContain(img!.id)
    expect((await galleryAdmin(db, viewer('mod', true), now)).trash.map(t => t.id)).toContain(img!.id)

    await galleryAction(db, viewer('mod', true), img!.id, { action: 'restore' }, now)
    expect((await db.select().from(s.galleryImage).where(eq(s.galleryImage.id, img!.id)))[0]?.status).toBe('visible')

    await galleryAction(db, viewer('mod', true), img!.id, { action: 'delete', reason: 'rules' }, now)
    expect(await purgeGalleryTrash(db, new Date(now.getTime() + 6 * 864e5))).toBe(0)
    expect(await purgeGalleryTrash(db, new Date(now.getTime() + 8 * 864e5))).toBeGreaterThanOrEqual(1)
    expect(await db.select().from(s.galleryImage).where(eq(s.galleryImage.id, img!.id))).toEqual([])
    const log = (await galleryAdmin(db, viewer('mod', true), now)).log.filter(l => l.text.includes(tag)).map(l => l.action)
    expect(log).toEqual(expect.arrayContaining(['Gemeldet', 'Ausgeblendet', 'Gelöscht', 'Wiederhergestellt']))
  })

  it('Bild der Woche und AAR-Streifen', async () => {
    const [img] = await db.select().from(s.galleryImage).where(eq(s.galleryImage.title, `${tag} zweites`))
    const top = await topImages(db, missionId)
    expect(top.images[0]).toMatchObject({ id: img!.id, votes: 1 })
    // Nächste Woche ist es das Bild der letzten Woche
    const pick = await lastWeekPick(db, new Date(now.getTime() + 7 * 864e5))
    expect(pick).toMatchObject({ id: img!.id, votes: 1, by: `${tag}-up` })
  })

  it('Datenschutz: Auskunft; ohne Einwilligung mitlöschen, mit Einwilligung bleiben die Bilder', async () => {
    const rows = await galleryPrivacyRows(db, ids.up)
    expect(rows.uploads.map(u => u.title)).toContain(`${tag} zweites`)
    expect((await galleryPrivacyRows(db, ids.mate)).votes).toHaveLength(1)
    // Behalten: nichts gelöscht (der Uploader wird beim Löschen des Mitglieds NULL)
    expect(await purgeMemberGallery(db, ids.up, true)).toBe(0)
    expect(await purgeMemberGallery(db, ids.up, false)).toBe(1)
    expect(await db.select().from(s.galleryImage).where(eq(s.galleryImage.uploaderId, ids.up))).toEqual([])
  })
})
