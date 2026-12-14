import { index, int, mysqlEnum, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, mediumblob, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Alle hochgeladenen Bilder und Dateien an einer Stelle, als echte Binärdaten (vorher fünf Tabellen mit Base64 und zwei
 * mit MEDIUMBLOB, Migration 0071). Die Fachtabellen verweisen per `*_upload_id` hierher und halten ihre eigenen Angaben
 * (Titel, Reihenfolge, Sichtbarkeit). Listen laden `data` nie mit.
 *
 * Aufräumen: Startseite und Changelog verweisen aus JSON (Inhalt bzw. Punkte) und räumen selbst auf (Art `landing`,
 * `changelog`). Alle anderen Arten hängen per Fremdschlüssel an ihrer Fachtabelle; fällt die Zeile dort weg (auch per
 * Cascade, z. B. Mission gelöscht), räumt der Job `uploads:prune` die verwaiste Datei nach einem Tag ab.
 */

export const UPLOAD_KINDS = ['rank_insignia', 'map_image', 'briefing', 'changelog', 'landing', 'gallery', 'wish', 'shop_product', 'mission_cover', 'vehicle_image'] as const
export type UploadKind = (typeof UPLOAD_KINDS)[number]

export const upload = mysqlTable('upload', {
  id: pk(),
  kind: mysqlEnum(UPLOAD_KINDS).notNull(),
  /** Zufälliger öffentlicher Schlüssel statt der ID (Changelog: Discord lädt das Bild, Bilder lassen sich nicht durchzählen) */
  key: varchar({ length: 48 }),
  mime: varchar({ length: 64 }).notNull(),
  bytes: int({ unsigned: true }).notNull(),
  data: mediumblob().notNull(),
  uploadedById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('upload_key_uq').on(t.key),
  index('upload_kind_created_idx').on(t.kind, t.createdAt),
])
