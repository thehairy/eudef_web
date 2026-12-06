import { int, json, mediumtext, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Landingpage-Baukasten (06.10). Der Entwurf liegt als Einstellung `landing.draft` in `setting`;
 * jede Veröffentlichung wird hier als ganze Seite (JSON, Form siehe @eudef/domain LandingPage) gesichert.
 * Die neueste Zeile ist die öffentliche Seite. Ohne Zeile gilt der Startstand aus dem Code.
 */
export const landingVersion = mysqlTable('landing_version', {
  id: pk(),
  content: json().notNull(),
  /** Kurze Notiz zur Veröffentlichung, z. B. „Wiederhergestellt aus Version 3“ */
  note: varchar({ length: 200 }).notNull().default(''),
  publishedById: fk().references(() => member.id, { onDelete: 'set null' }),
  publishedAt: createdAt(),
})

/** Hochgeladene Bilder der Landingpage: PNG, JPG oder WebP bis 3 MB, Base64 wie `catalog_map_image` */
export const landingImage = mysqlTable('landing_image', {
  id: pk(),
  mime: varchar({ length: 32 }).notNull(),
  bytes: int({ unsigned: true }).notNull(),
  data: mediumtext().notNull(),
  uploadedById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})
