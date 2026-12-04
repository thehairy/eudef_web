import { sql } from 'drizzle-orm'
import { check, index, json, mysqlTable, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, pk, sortOrder } from './_columns.ts'
import { member } from './member.ts'
import { career, post } from './organisation.ts'

/* Berechtigungen (Funktionen) und ihre Vergabe. Superuser stehen als member.is_superuser. */

/** Funktion (Demo `perms`); befüllt aus @eudef/domain PERMISSIONS */
export const permission = mysqlTable('permission', {
  id: pk(),
  key: varchar({ length: 64 }).notNull().unique(),
  name: varchar({ length: 128 }).notNull(),
  area: varchar({ length: 64 }).notNull(),
  description: text(),
  sort: sortOrder(),
})

/** Vergabe einer Funktion an genau eine Laufbahn, einen Dienstposten oder ein Mitglied (Demo `grants.lb/dp/mb`) */
export const permissionGrant = mysqlTable('permission_grant', {
  id: pk(),
  permissionId: fk().notNull().references(() => permission.id, { onDelete: 'cascade' }),
  /*
   * Ohne ON DELETE-Aktion, weil MySQL kein CHECK auf Spalten mit referenzieller Aktion erlaubt:
   * Vor dem Löschen einer Laufbahn, eines Postens oder Mitglieds entfernt die Anwendung dessen Vergaben.
   */
  careerId: fk().references(() => career.id),
  postId: fk().references(() => post.id),
  memberId: fk().references(() => member.id),
}, t => [
  check('permission_grant_one_target_chk', sql`(${t.careerId} IS NOT NULL) + (${t.postId} IS NOT NULL) + (${t.memberId} IS NOT NULL) = 1`),
  uniqueIndex('permission_grant_uq').on(t.permissionId, t.careerId, t.postId, t.memberId),
  index('permission_grant_post_idx').on(t.postId),
  index('permission_grant_member_idx').on(t.memberId),
])

/** Änderungsprotokoll der Rechtevergabe (Demo `grants.log`) */
export const grantLog = mysqlTable('grant_log', {
  id: pk(),
  at: createdAt(),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  text: varchar({ length: 512 }).notNull(),
  data: json().$type<Record<string, unknown>>(),
})
