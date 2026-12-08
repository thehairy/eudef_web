import { json, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Landingpage-Baukasten (06.10). Der Entwurf liegt als Einstellung `landing.draft` in `setting`;
 * jede Veröffentlichung wird hier als ganze Seite (JSON, Form siehe @eudef/domain LandingPage) gesichert.
 * Die neueste Zeile ist die öffentliche Seite. Ohne Zeile gilt der Startstand aus dem Code.
 * Hochgeladene Bilder liegen in `upload` (Art landing); die Seite verweist per ID darauf.
 */
export const landingVersion = mysqlTable('landing_version', {
  id: pk(),
  content: json().notNull(),
  /** Kurze Notiz zur Veröffentlichung, z. B. „Wiederhergestellt aus Version 3“ */
  note: varchar({ length: 200 }).notNull().default(''),
  publishedById: fk().references(() => member.id, { onDelete: 'set null' }),
  publishedAt: createdAt(),
})
