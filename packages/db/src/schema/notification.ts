import { boolean, index, json, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, instant, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Benachrichtigungscenter (Glocke im Portal-Kopf). Eine Benachrichtigung geht an eine feste Empfängerliste:
 * Beim Versenden entsteht je Empfänger eine Zeile in `notification_receipt`. So sieht, wer später dazukommt,
 * keine alten Ankündigungen, und die Absender sehen, wer gelesen und bestätigt hat.
 */

/** Art: Ankündigung (von Menschen), Systemnachricht (Portal oder Verwaltung), Willkommensnachricht */
export const NOTIFICATION_KINDS = ['announcement', 'system', 'welcome'] as const

/** Empfänger-Auswahl: Vereinigung aus Laufbahnen, Dienstposten, Personen und (nur Systemnachrichten) Berechtigungen */
export interface NotificationAudience {
  careerIds: number[]
  postIds: number[]
  memberIds: number[]
  permissions: string[]
}

export const notification = mysqlTable('notification', {
  id: pk(),
  kind: mysqlEnum(NOTIFICATION_KINDS).notNull(),
  title: varchar({ length: 160 }).notNull(),
  body: text().notNull(),
  /** Interner Link im Portal, z. B. /portal/profil */
  link: varchar({ length: 255 }),
  /** Muss einmal bestätigt werden („Gelesen und verstanden“); bis dahin blendet das Portal sie über allem ein */
  requiresAck: boolean().notNull().default(false),
  /** Über „Versenden“ geschickt (an alle oder eine Auswahl); false = Willkommen oder automatische Systemnachricht */
  broadcast: boolean().notNull().default(false),
  /** Auswahl der Empfänger beim Versand; NULL = an alle. Die Empfänger selbst stehen in notification_receipt. */
  audience: json().$type<NotificationAudience>(),
  /** Verhindert doppelte automatische Nachrichten, z. B. `welcome:12` */
  dedupeKey: varchar({ length: 96 }),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  /** Zurückgezogen: für Empfänger unsichtbar, für Absender mit Vermerk */
  withdrawnAt: instant(),
}, t => [
  uniqueIndex('notification_dedupe_uq').on(t.dedupeKey),
  index('notification_created_idx').on(t.createdAt),
])

export const notificationReceipt = mysqlTable('notification_receipt', {
  notificationId: fk().notNull().references(() => notification.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  readAt: instant(),
  ackAt: instant(),
}, t => [
  primaryKey({ columns: [t.notificationId, t.memberId] }),
  index('notification_receipt_member_idx').on(t.memberId, t.readAt),
])
