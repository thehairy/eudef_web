/**
 * Gemeinsame Upload-Tabelle (Migration 0071): Rangabzeichen und Kartenbilder ersetzen und entfernen ihre Datei,
 * der Job uploads:prune löscht nur verwaiste Dateien mit Fremdschlüssel-Verweis. Ohne DATABASE_URL übersprungen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import { removeMapImage, setMapImage } from '../../server/lib/mission-admin.ts'
import { removeInsignia, setInsignia } from '../../server/lib/rank-admin.ts'
import { loadUpload, pruneUploads, storeUpload } from '../../server/lib/uploads.ts'

const url = process.env.DATABASE_URL
// 1×1-PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

describe.skipIf(!url)('Upload-Tabelle gegen MySQL', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `up${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const created: number[] = []
  const exists = async (id: number | null | undefined) => !!id && (await db.select({ id: s.upload.id }).from(s.upload).where(eq(s.upload.id, id))).length > 0

  beforeAll(async () => {
    const [m] = await db.insert(s.member).values({ callsign: `${tag}-chef`, kind: 'person', isSuperuser: true })
    ids.chef = m.insertId
    const [map] = await db.insert(s.catalogMap).values({ name: `${tag} Karte`, biome: 'wald' })
    ids.map = map.insertId
    const [r] = await db.select({ id: s.rank.id }).from(s.rank).limit(1)
    ids.rank = r?.id ?? 0
  })

  afterAll(async () => {
    await db.update(s.catalogMap).set({ imageUploadId: null }).where(eq(s.catalogMap.id, ids.map!))
    await db.delete(s.catalogMap).where(eq(s.catalogMap.id, ids.map!))
    if (created.length) await db.delete(s.upload).where(inArray(s.upload.id, created))
    await db.delete(s.auditLog).where(eq(s.auditLog.actorId, ids.chef!))
    await db.delete(s.member).where(eq(s.member.id, ids.chef!))
    await pool.end()
  })

  it('Kartenbild: Ersetzen löscht die alte Datei, Entfernen die aktuelle', async () => {
    const actor = { id: ids.chef!, callsign: `${tag}-chef` }
    await setMapImage(db, actor, ids.map!, PNG)
    const [a] = await db.select({ id: s.catalogMap.imageUploadId, image: s.catalogMap.image }).from(s.catalogMap).where(eq(s.catalogMap.id, ids.map!))
    expect(a!.image).toMatch(new RegExp(`^/api/maps/${ids.map}/image\\?v=`))
    expect(await loadUpload(db, a!.id, 'map_image')).toEqual({ mime: 'image/png', data: Buffer.from(PNG, 'base64') })
    await setMapImage(db, actor, ids.map!, PNG)
    const [b] = await db.select({ id: s.catalogMap.imageUploadId }).from(s.catalogMap).where(eq(s.catalogMap.id, ids.map!))
    expect(b!.id).not.toBe(a!.id)
    expect(await exists(a!.id)).toBe(false)
    await removeMapImage(db, actor, ids.map!)
    expect(await exists(b!.id)).toBe(false)
  })

  it('Rangabzeichen: Hochladen und Entfernen', async () => {
    if (!ids.rank) return
    const actor = { id: ids.chef!, callsign: `${tag}-chef` }
    const [before] = await db.select({ insignia: s.rank.insignia, uploadId: s.rank.insigniaUploadId }).from(s.rank).where(eq(s.rank.id, ids.rank))
    await setInsignia(db, actor, ids.rank, 'image/png', PNG)
    const [r] = await db.select({ uploadId: s.rank.insigniaUploadId }).from(s.rank).where(eq(s.rank.id, ids.rank))
    expect(await loadUpload(db, r!.uploadId, 'rank_insignia')).toEqual({ mime: 'image/png', data: Buffer.from(PNG, 'base64') })
    await removeInsignia(db, actor, ids.rank)
    expect(await exists(r!.uploadId)).toBe(false)
    // Stand vor dem Test wiederherstellen
    await db.update(s.rank).set({ insignia: before!.insignia, insigniaUploadId: before!.uploadId }).where(eq(s.rank.id, ids.rank))
  })

  it('uploads:prune löscht verwaiste Dateien nach einem Tag, nicht aber benutzte, frische oder JSON-verwiesene', async () => {
    const old = new Date(Date.now() - 2 * 86_400_000)
    const orphan = await storeUpload(db, { kind: 'briefing', mime: 'image/png', data: Buffer.from(PNG, 'base64'), createdAt: old })
    const fresh = await storeUpload(db, { kind: 'briefing', mime: 'image/png', data: Buffer.from(PNG, 'base64') })
    const used = await storeUpload(db, { kind: 'map_image', mime: 'image/png', data: Buffer.from(PNG, 'base64'), createdAt: old })
    const landing = await storeUpload(db, { kind: 'landing', mime: 'image/png', data: Buffer.from(PNG, 'base64'), createdAt: old })
    created.push(orphan, fresh, used, landing)
    await db.update(s.catalogMap).set({ imageUploadId: used }).where(eq(s.catalogMap.id, ids.map!))
    expect(await pruneUploads(db)).toBeGreaterThanOrEqual(1)
    expect([await exists(orphan), await exists(fresh), await exists(used), await exists(landing)]).toEqual([false, true, true, true])
  })
})
