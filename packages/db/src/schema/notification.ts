import { boolean, index, json, mysqlEnum, mysqlTable, primaryKey, smallint, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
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

/**
 * Web-Push: ein Abo je Gerät bzw. Browser (Service Worker), angelegt im Konto unter „Push-Benachrichtigungen“.
 * Jede Benachrichtigung aus der Glocke geht zusätzlich als Push an alle Abos der Empfänger (Job push:send).
 * Der Push-Dienst (Google, Apple, Mozilla, Microsoft) bekommt nur verschlüsselte Inhalte.
 */
export const pushSubscription = mysqlTable('push_subscription', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  /** Adresse beim Push-Dienst; über den Hash eindeutig, weil sie für einen Index zu lang werden kann */
  endpoint: text().notNull(),
  endpointHash: varchar({ length: 64 }).notNull(),
  /** Schlüssel des Browsers (base64url) */
  p256dh: varchar({ length: 128 }).notNull(),
  auth: varchar({ length: 64 }).notNull(),
  /** Gerätebezeichnung für die Liste im Konto, z. B. „iPhone · Safari“ */
  label: varchar({ length: 80 }).notNull().default(''),
  createdAt: createdAt(),
  lastSuccessAt: instant(),
  /** Fehlversuche in Folge; ab 5 wird das Abo gelöscht (abgelaufene Abos löscht schon die Antwort 404/410) */
  failures: smallint({ unsigned: true }).notNull().default(0),
}, t => [
  uniqueIndex('push_subscription_endpoint_uq').on(t.endpointHash),
  index('push_subscription_member_idx').on(t.memberId),
])
