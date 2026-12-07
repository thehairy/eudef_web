import { bigint, index, int, json, mysqlEnum, mysqlTable, text, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, flag, instant, pk, updatedAt } from './_columns.ts'
import { member } from './member.ts'

/*
 * Serverstatus (05.3): aktueller Zustand je Dienst, Messwerte je Prüfung (für Verlauf und Verfügbarkeit) und
 * Meldungen (Störung, Wartung, Hinweis) mit Verlauf. Die Prüfungen laufen im Job `status:check` jede Minute.
 */

export const STATUS_STATE_VALUES = ['ok', 'slow', 'down', 'maint', 'off', 'unknown'] as const

/** Zustand je Dienst ('teamspeak', 'gameserver', 'skilltree', 'portal') nach der letzten Prüfung */
export const statusService = mysqlTable('status_service', {
  key: varchar({ length: 32 }).primaryKey(),
  state: mysqlEnum(STATUS_STATE_VALUES).notNull().default('unknown'),
  /** Fehlversuche in Folge */
  failCount: int({ unsigned: true }).notNull().default(0),
  /** Seit wann der Zustand gilt */
  since: instant().notNull(),
  checkedAt: instant(),
  lastOkAt: instant(),
  latencyMs: int({ unsigned: true }),
  /** Kennzahlen der letzten Prüfung (Personen, Spieler, Mission, Version …) */
  info: json().$type<Record<string, unknown>>(),
  /** Letzte Fehlermeldung, nur für die Leitung */
  error: varchar({ length: 500 }),
  /** Laufende automatische Störungsmeldung */
  noticeId: int({ unsigned: true }),
})

/** Eine Zeile je Prüfung und Dienst; der Job `status:prune` löscht nach 35 Tagen */
export const statusSample = mysqlTable('status_sample', {
  id: bigint({ mode: 'number', unsigned: true }).autoincrement().primaryKey(),
  service: varchar({ length: 32 }).notNull(),
  at: instant().notNull(),
  state: mysqlEnum(STATUS_STATE_VALUES).notNull(),
  latencyMs: int({ unsigned: true }),
}, t => [index('status_sample_service_at_idx').on(t.service, t.at), index('status_sample_at_idx').on(t.at)])

/** Meldung auf der Statusseite: Wartung (geplant), Störung (automatisch oder von Hand) oder Hinweis */
export const statusNotice = mysqlTable('status_notice', {
  id: pk(),
  kind: mysqlEnum(['maintenance', 'incident', 'info']).notNull(),
  title: varchar({ length: 160 }).notNull(),
  body: text().notNull(),
  /** Betroffene Dienste, z. B. ["gameserver"] */
  services: json().$type<string[]>().notNull(),
  startsAt: instant().notNull(),
  /** Geplantes bzw. ungefähres Ende */
  endsAt: instant(),
  /** Beendet bzw. behoben */
  resolvedAt: instant(),
  /** Von der Prüfung angelegt (Ausfall nach Fehlversuchen) */
  auto: flag(),
  /** In Discord posten (Beginn und Ende) */
  discordPost: flag(),
  discordStartedAt: instant(),
  discordEndedAt: instant(),
  /** Glocke an alle Mitglieder beim Beginn */
  notifyAll: flag(),
  notifiedAt: instant(),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('status_notice_starts_idx').on(t.startsAt)])

/** Fortschreibung einer Meldung („Server wird neu gestartet“) */
export const statusNoticeUpdate = mysqlTable('status_notice_update', {
  id: pk(),
  noticeId: fk().notNull().references(() => statusNotice.id, { onDelete: 'cascade' }),
  at: instant().notNull(),
  text: varchar({ length: 1000 }).notNull(),
  authorId: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [index('status_notice_update_notice_idx').on(t.noticeId)])
