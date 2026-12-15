/**
 * Gemeinsame Ablage für hochgeladene Bilder und Dateien (Tabelle `upload`, Migration 0071). Die Fachtabellen halten
 * nur den Verweis (`*_upload_id`) und ihre eigenen Angaben; Prüfen (Größe, Bildkopf) bleibt bei der jeweiligen Funktion.
 */
import { and, eq, inArray, lt, schema as s, sql } from '@eudef/db'
import type { UploadKind } from '@eudef/db/schema'
import type { Db } from './people.ts'

export interface StoredFile { mime: string, data: Buffer }

/** Datei ablegen; liefert die ID für den Verweis in der Fachtabelle */
export async function storeUpload(db: Db, input: { kind: UploadKind, mime: string, data: Buffer, uploadedById?: number | null, key?: string | null, createdAt?: Date }): Promise<number> {
  const [r] = await db.insert(s.upload).values({
    kind: input.kind,
    key: input.key ?? null,
    mime: input.mime,
    bytes: input.data.length,
    data: input.data,
    uploadedById: input.uploadedById ?? null,
    ...(input.createdAt ? { createdAt: input.createdAt } : {}),
  })
  return r.insertId
}

export async function loadUpload(db: Db, id: number | null | undefined, kind?: UploadKind): Promise<StoredFile | null> {
  if (!id) return null
  const [row] = await db.select({ mime: s.upload.mime, data: s.upload.data }).from(s.upload)
    .where(kind ? and(eq(s.upload.id, id), eq(s.upload.kind, kind)) : eq(s.upload.id, id))
  return row ?? null
}

/** Dateien löschen, deren Verweis schon entfernt ist (sonst verhindert der Fremdschlüssel das Löschen) */
export async function deleteUploads(db: Db, ids: (number | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is number => !!x))]
  if (list.length) await db.delete(s.upload).where(inArray(s.upload.id, list))
}

/** Dateien einer Mission (Galerie, Briefing-Anlagen, Missionsbild): vor dem Löschen der Mission holen, danach mit deleteUploads entfernen */
export async function missionUploadIds(db: Db, missionId: number): Promise<number[]> {
  const [gallery, briefing, cover] = await Promise.all([
    db.select({ large: s.galleryImage.largeUploadId, thumb: s.galleryImage.thumbUploadId }).from(s.galleryImage).where(eq(s.galleryImage.missionId, missionId)),
    db.select({ id: s.briefingAttachment.uploadId }).from(s.briefingAttachment).where(eq(s.briefingAttachment.missionId, missionId)),
    db.select({ id: s.mission.coverUploadId }).from(s.mission).where(eq(s.mission.id, missionId)),
  ])
  return [...gallery.flatMap(g => [g.large, g.thumb]), ...briefing.map(b => b.id), ...cover.flatMap(c => (c.id ? [c.id] : []))]
}

/**
 * Verweise je Art, die per Fremdschlüssel an einer Fachtabelle hängen. Startseite und Changelog verweisen aus JSON und
 * räumen selbst auf (pruneLanding, purgeChangelogImages); sie fehlen hier bewusst.
 */
const REFERENCES: { kind: UploadKind, table: string, columns: string[] }[] = [
  { kind: 'rank_insignia', table: 'rank', columns: ['insignia_upload_id'] },
  { kind: 'map_image', table: 'catalog_map', columns: ['image_upload_id'] },
  { kind: 'vehicle_image', table: 'catalog_vehicle', columns: ['image_upload_id'] },
  { kind: 'vehicle_image', table: 'catalog_vehicle_kind', columns: ['image_upload_id'] },
  { kind: 'briefing', table: 'briefing_attachment', columns: ['upload_id'] },
  { kind: 'briefing', table: 'mission_draft_attachment', columns: ['upload_id'] },
  { kind: 'gallery', table: 'gallery_image', columns: ['large_upload_id', 'thumb_upload_id'] },
  { kind: 'wish', table: 'portal_wish_file', columns: ['upload_id'] },
  { kind: 'shop_product', table: 'shop_product', columns: ['image_upload_id'] },
  { kind: 'mission_cover', table: 'mission', columns: ['cover_upload_id'] },
  { kind: 'mission_cover', table: 'mission_draft', columns: ['cover_upload_id'] },
]

/**
 * Job `uploads:prune`: Dateien, auf die nichts mehr zeigt, nach einem Tag löschen. So entstehen sie: Die Fachzeile fällt
 * per Cascade weg (Mission, Ticket oder Rang gelöscht), oder ein Hochladen brach zwischen Ablegen und Verweisen ab.
 */
export async function pruneUploads(db: Db, now = new Date()) {
  const cutoff = new Date(now.getTime() - 86_400_000)
  let removed = 0
  // Eine Art kann aus mehreren Tabellen verwiesen werden (Briefing: Mission und Entwurf) → je Art alle Verweise vereinen
  for (const kind of new Set(REFERENCES.map(r => r.kind))) {
    const refs = REFERENCES.filter(r => r.kind === kind).flatMap(r => r.columns.map(c => ({ table: r.table, column: c })))
    const used = sql.join(refs.map(r => sql`SELECT ${sql.identifier(r.column)} FROM ${sql.identifier(r.table)} WHERE ${sql.identifier(r.column)} IS NOT NULL`), sql` UNION `)
    const [res] = await db.delete(s.upload).where(and(eq(s.upload.kind, kind), lt(s.upload.createdAt, cutoff), sql`${s.upload.id} NOT IN (${used})`))
    removed += res.affectedRows
  }
  return removed
}
