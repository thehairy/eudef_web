import { boolean, index, int, json, mysqlEnum, mysqlTable, primaryKey, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, flag, instant, pk } from './_columns.ts'
import { member } from './member.ts'
import { operation } from './operation.ts'

/*
 * Punkteshop, Paket 2: Credits. Jede Bewegung ist eine Buchung im Journal (credit_entry); korrigiert wird per
 * Gegenbuchung, nie durch Ändern. Der Kontostand ist die Summe des Journals; credit_balance ist nur ein Zwischenspeicher,
 * der in derselben Transaktion gepflegt und nachts gegen das Journal geprüft wird. Regeln in @eudef/domain credits.ts.
 */

/**
 * Credits-Konto eines Mitglieds: Kontostand und Summe der offenen Vormerkungen. Die Zeile entsteht, sobald jemand den Rang
 * „Credits ab Rang“ hat (Konto eröffnet); Quellen zählen erst ab `opened_at` (nichts rückwirkend).
 */
export const creditBalance = mysqlTable('credit_balance', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  balance: int().notNull().default(0),
  held: int().notNull().default(0),
  openedAt: createdAt(),
  updatedAt: createdAt(),
})

/**
 * Buchungsjournal. `source`: Herkunft (participation, role, event, streak, milestone, promotion, aar, feedback, review,
 * sanction, slot, manual, später purchase …). `ref`: Bezug, über den Nachbuchungen gegen den Soll-Stand gerechnet werden
 * (z. B. `op:12` für alles aus einem Einsatz). `dedupe_key` verhindert doppelte Einmal-Buchungen (Beförderung je Rang).
 */
export const creditEntry = mysqlTable('credit_entry', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  amount: int().notNull(),
  source: varchar({ length: 24 }).notNull(),
  ref: varchar({ length: 64 }).notNull().default(''),
  operationId: fk().references(() => operation.id, { onDelete: 'set null' }),
  /** Text im Kontoauszug, z. B. „Einsatz „Nachtfalke“: 3,9 h × 10“ */
  note: varchar({ length: 255 }).notNull().default(''),
  /** Pflichtgrund bei manuellen Buchungen */
  reason: varchar({ length: 512 }).notNull().default(''),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  dedupeKey: varchar({ length: 96 }),
  createdAt: createdAt(),
}, t => [
  index('credit_entry_member_idx').on(t.memberId, t.createdAt),
  index('credit_entry_source_idx').on(t.source, t.createdAt),
  index('credit_entry_ref_idx').on(t.memberId, t.source, t.ref),
  uniqueIndex('credit_entry_dedupe_uq').on(t.dedupeKey),
])

/**
 * Vormerkung: senkt das verfügbare Guthaben, bis sie gebucht (charged) oder freigegeben (released) wird. Art `slot`
 * (Slot-Gebühr je Mission, Bezug `mission:<id>`), später Käufe, Anfragen und Geschenke. Je Mitglied, Art und Bezug höchstens eine.
 */
export const creditHold = mysqlTable('credit_hold', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  kind: varchar({ length: 16 }).notNull(),
  ref: varchar({ length: 64 }).notNull(),
  amount: int().notNull(),
  status: mysqlEnum(['open', 'charged', 'released']).notNull().default('open'),
  note: varchar({ length: 255 }).notNull().default(''),
  entryId: fk().references(() => creditEntry.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  resolvedAt: instant(),
}, t => [
  uniqueIndex('credit_hold_uq').on(t.memberId, t.kind, t.ref),
  index('credit_hold_status_idx').on(t.status, t.kind),
])

/**
 * Stände der Credits-Regeln (Sätze, Zusätze, Serien, Beträge, globale Events). Jede Änderung legt einen neuen Stand an;
 * ein Einsatz rechnet dauerhaft mit dem Stand, mit dem er zuerst abgerechnet wurde (credit_operation). So wirkt ein neuer
 * Satz nur auf künftige Einsätze, eine AAR-Änderung bucht aber weiter die Differenz nach.
 */
export const creditConfig = mysqlTable('credit_config', {
  rev: int({ unsigned: true }).primaryKey(),
  value: json().notNull(),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/** Abgerechneter Einsatz: mit welchem Regelstand (credit_config.rev) */
export const creditOperation = mysqlTable('credit_operation', {
  operationId: fk().primaryKey().references(() => operation.id, { onDelete: 'cascade' }),
  rev: int({ unsigned: true }).notNull(),
  bookedAt: createdAt(),
})

/** Meilenstein-Regeln (Paket 2, PR 3): Bedingungen mit UND, Betrag, einmalig oder wiederkehrend */
export const creditRule = mysqlTable('credit_rule', {
  id: pk(),
  name: varchar({ length: 128 }).notNull(),
  conditions: json().notNull(),
  amount: int().notNull(),
  /** Wiederkehrend: jede weitere Schwelle zahlt erneut („alle 100 Stunden“) */
  repeat: flag(),
  active: boolean().notNull().default(true),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/**
 * Erreichte Stufen einer Regel je Mitglied. Die erste Zeile je Regel und Mitglied hält den Stand beim Start fest
 * (`paid` 0, „schon erreicht“); danach bringt jede höhere Stufe den Betrag.
 */
export const creditRuleAward = mysqlTable('credit_rule_award', {
  ruleId: fk().notNull().references(() => creditRule.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  level: int({ unsigned: true }).notNull(),
  paid: int().notNull().default(0),
  at: createdAt(),
}, t => [primaryKey({ columns: [t.ruleId, t.memberId, t.level] })])
