import { customType, index, int, mysqlEnum, mysqlTable, primaryKey, smallint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, instant, pk } from './_columns.ts'
import { member } from './member.ts'
import { mission } from './mission.ts'

/*
 * Einsatz-Galerie (Reiter „04 Bilder“): Bilder je Mission, Markierungen, Stimmen „Bild der Woche“, Meldungen.
 * Die Bilddaten liegen als echte Binärdaten in der Datenbank (Entscheidung 07.12.2026), getrennt von den Metadaten,
 * damit Listen sie nie mitladen. Der Browser verkleinert vor dem Hochladen (WebP, EXIF entfällt dabei).
 */

/** MEDIUMBLOB (bis 16 MB) als Buffer */
const mediumblob = customType<{ data: Buffer, driverData: Buffer }>({
  dataType: () => 'mediumblob',
  fromDriver: v => Buffer.isBuffer(v) ? v : Buffer.from(v as unknown as Uint8Array),
})

export const GALLERY_STATUS = ['visible', 'hidden', 'deleted'] as const

/** Bild: sichtbar, ausgeblendet (Meldungen) oder im Papierkorb (gelöscht von Moderation) */
export const galleryImage = mysqlTable('gallery_image', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  /** NULL, wenn ein gelöschtes Mitglied seine Bilder der Einheit anonym überlassen hat */
  uploaderId: fk().references(() => member.id, { onDelete: 'set null' }),
  title: varchar({ length: 128 }).notNull().default(''),
  /** Phase aus Punkt 3b als Name (optional) */
  phase: varchar({ length: 64 }).notNull().default(''),
  width: smallint({ unsigned: true }).notNull(),
  height: smallint({ unsigned: true }).notNull(),
  /** Größe der großen Fassung in Bytes */
  bytes: int({ unsigned: true }).notNull(),
  status: mysqlEnum(GALLERY_STATUS).notNull().default('visible'),
  createdAt: createdAt(),
  deletedAt: instant(),
  deletedById: fk().references(() => member.id, { onDelete: 'set null' }),
  deleteReason: varchar({ length: 16 }).notNull().default(''),
  deleteNote: varchar({ length: 256 }).notNull().default(''),
}, t => [
  index('gallery_image_mission_idx').on(t.missionId),
  index('gallery_image_uploader_idx').on(t.uploaderId),
  index('gallery_image_status_idx').on(t.status, t.deletedAt),
  index('gallery_image_created_idx').on(t.createdAt),
])

/** Bilddaten: große Fassung (lange Seite 2560 px) und Vorschau (480 px) */
export const galleryFile = mysqlTable('gallery_file', {
  imageId: fk().notNull().references(() => galleryImage.id, { onDelete: 'cascade' }),
  variant: mysqlEnum(['large', 'thumb']).notNull(),
  mime: varchar({ length: 32 }).notNull(),
  bytes: int({ unsigned: true }).notNull(),
  data: mediumblob().notNull(),
}, t => [primaryKey({ columns: [t.imageId, t.variant] })])

/** Wer auf dem Bild ist (nur Teilnehmer des Einsatzes); die Person kann sich selbst entfernen */
export const galleryTag = mysqlTable('gallery_tag', {
  imageId: fk().notNull().references(() => galleryImage.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.imageId, t.memberId] }), index('gallery_tag_member_idx').on(t.memberId)])

/** Eine Stimme je Mitglied und Woche (Montag, Berlin) */
export const galleryVote = mysqlTable('gallery_vote', {
  week: day().notNull(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  imageId: fk().notNull().references(() => galleryImage.id, { onDelete: 'cascade' }),
  at: createdAt(),
}, t => [primaryKey({ columns: [t.week, t.memberId] }), index('gallery_vote_image_idx').on(t.imageId), index('gallery_vote_member_idx').on(t.memberId)])

/** „Gefällt mir“: jederzeit, unabhängig von Woche und Abstimmung (thehairy 07.12.2026); eins je Person und Bild */
export const galleryLike = mysqlTable('gallery_like', {
  imageId: fk().notNull().references(() => galleryImage.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
}, t => [primaryKey({ columns: [t.imageId, t.memberId] }), index('gallery_like_member_idx').on(t.memberId)])

/** Meldung eines Bildes; offen, bis ein Moderator freigibt oder löscht */
export const galleryReport = mysqlTable('gallery_report', {
  id: pk(),
  imageId: fk().notNull().references(() => galleryImage.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  reason: varchar({ length: 16 }).notNull(),
  note: varchar({ length: 256 }).notNull().default(''),
  createdAt: createdAt(),
  resolvedAt: instant(),
  resolvedById: fk().references(() => member.id, { onDelete: 'set null' }),
  outcome: mysqlEnum(['released', 'deleted']),
}, t => [uniqueIndex('gallery_report_image_member_uq').on(t.imageId, t.memberId), index('gallery_report_member_idx').on(t.memberId)])
