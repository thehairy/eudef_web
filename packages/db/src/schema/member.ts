import { type AnyMySqlColumn, index, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, flag, fk, instant, name, pk, updatedAt } from './_columns.ts'
import { operation } from './operation.ts'
import { career, onboardingStep, orgUnit, post, rank } from './organisation.ts'

/* Mitglieder, Identitäten, Aufnahme, Dienstakte, Notizen, Urlaub. */

/**
 * Mitglied (Demo `members`). Die ID ist der feste Schlüssel, das Callsign ist eindeutig, aber änderbar.
 * `kind = 'placeholder'` sind gesperrte Platzhalter-Datensätze („Gelöschtes Mitglied #n“,
 * „Ehemaliges Mitglied“), damit alte Besetzungen und Statistiken stimmen.
 */
export const member = mysqlTable('member', {
  id: pk(),
  callsign: name(64).notNull(),
  kind: mysqlEnum(['person', 'placeholder']).notNull().default('person'),
  careerId: fk().references(() => career.id),
  rankId: fk().references(() => rank.id),
  orgUnitId: fk().references(() => orgUnit.id, { onDelete: 'set null' }),
  isSuperuser: flag(),
  joinedOn: day(),
  /** Stichtag der letzten Beförderung (Demo `mem[].lp`) */
  lastPromotionOn: day(),
  /** Zuletzt aktiv laut Mitgliederliste; im Portal aus den Einsätzen berechnet */
  lastActiveOn: day(),
  /**
   * Von der Aktivitätsprüfung ausgeklammert: bleibt im Verband, zählt aber nicht als inaktiv (Status „Ausgeklammert“),
   * steht nicht in der Liste der Inaktiven und wird nicht angeschrieben. Gesetzt mit Grund und durch wen.
   */
  activityExemptAt: instant(),
  activityExemptReason: varchar({ length: 255 }).notNull().default(''),
  activityExemptById: fk().references((): AnyMySqlColumn => member.id, { onDelete: 'set null' }),
  /** Entlassung: Datum, Grund, durch wen. Gesetzt = kein Zugang zum Portal. */
  dischargedOn: day(),
  dischargeReason: text(),
  dischargedById: fk().references((): AnyMySqlColumn => member.id, { onDelete: 'set null' }),
  /** Mentor für die Anwärter-Bewertung (AAR Schritt 7), zugewiesen mit „Mentoren zuweisen“ */
  mentorId: fk().references((): AnyMySqlColumn => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('member_callsign_uq').on(t.callsign), index('member_org_unit_idx').on(t.orgUnitId)])

/** Dienstposten eines Mitglieds (Demo `members[].dp`), n:m */
export const memberPost = mysqlTable('member_post', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  postId: fk().notNull().references(() => post.id, { onDelete: 'cascade' }),
  since: day(),
}, t => [primaryKey({ columns: [t.memberId, t.postId] }), index('member_post_post_idx').on(t.postId)])

/**
 * Externe Identität: Discord, TeamSpeak-UID und SteamID64 (Demo `discord`).
 * Login sucht nur über (provider, external_id), nie über den Anzeigenamen.
 * Steam (Punkteshop/Arsenal): SteamID64 aus der Steam-Anmeldung (OpenID), je Mitglied höchstens eine und umgekehrt.
 */
export const externalIdentity = mysqlTable('external_identity', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  provider: mysqlEnum(['discord', 'teamspeak', 'steam']).notNull(),
  externalId: varchar({ length: 64 }).notNull(),
  displayName: varchar({ length: 128 }).notNull().default(''),
  /** Wie die Verknüpfung entstand, z. B. „erste Anmeldung“, „Zuordnung durch Verwaltung“ */
  via: varchar({ length: 64 }).notNull().default(''),
  linkedAt: createdAt(),
  /**
   * Von der Person bestätigt („Bist du das?“ → „Ja“). NULL = von der Verwaltung eingetragen,
   * aber noch nicht bestätigt; der Login zeigt dann „Akte gefunden“.
   */
  confirmedAt: instant(),
}, t => [
  uniqueIndex('external_identity_provider_external_uq').on(t.provider, t.externalId),
  uniqueIndex('external_identity_member_provider_uq').on(t.memberId, t.provider),
])

/** Anfrage „Discord-Konto einer Akte zuordnen“ aus dem Login (Demo `claims`) */
export const discordClaim = mysqlTable('discord_claim', {
  id: pk(),
  discordId: varchar({ length: 64 }).notNull(),
  discordName: varchar({ length: 128 }).notNull(),
  requestedCallsign: name(64).notNull(),
  /** Akte, die die Verwaltung zuordnet */
  memberId: fk().references(() => member.id, { onDelete: 'cascade' }),
  status: mysqlEnum(['open', 'accepted', 'rejected']).notNull().default('open'),
  createdAt: createdAt(),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
}, t => [index('discord_claim_status_idx').on(t.status)])

/** Aufnahme eines Anwärters (Demo `joinState`) */
export const onboarding = mysqlTable('onboarding', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  startedOn: day().notNull(),
  startedById: fk().references(() => member.id, { onDelete: 'set null' }),
  discordName: varchar({ length: 128 }).notNull().default(''),
  /** Geworben von (Freitext, da nicht immer ein Mitglied) */
  recruitedBy: varchar({ length: 128 }).notNull().default(''),
  completedAt: instant(),
})

export const onboardingProgress = mysqlTable('onboarding_progress', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  stepId: fk().notNull().references(() => onboardingStep.id, { onDelete: 'cascade' }),
  doneOn: day().notNull(),
  doneById: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [primaryKey({ columns: [t.memberId, t.stepId] })])

export const RECORD_KINDS = [
  'EINTRITT',
  'BEFÖRDERUNG',
  'DEGRADIERUNG',
  'LAUFBAHN',
  'DIENSTPOSTEN',
  'DISCORD',
  'FEHLEN',
  'SANKTION',
  'ENTLASSUNG',
  'WIEDERAUFNAHME',
  'QUALIFIKATION',
  'KORREKTUR',
  'BEWERTUNG',
  'SONSTIGES',
] as const

/** Eintrag der Dienstakte (Demo `akte`, Quelle Personalakten 2.0) */
export const recordEntry = mysqlTable('record_entry', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  date: day().notNull(),
  kind: mysqlEnum(RECORD_KINDS).notNull(),
  text: text().notNull(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Eingetragen von, wenn keine Person zugeordnet werden kann (Import) */
  byName: varchar({ length: 128 }).notNull().default(''),
  comment: text(),
  /**
   * Herkunft beim Import („Personalakten 2.0!03!A4“). NULL = im Portal angelegt.
   * Der Import ersetzt nur Einträge mit Herkunft; Portal-Einträge bleiben stehen.
   */
  importRef: varchar({ length: 64 }),
  /** Gehört zu diesem Event (Nachbearbeitung, automatische Sanktion); fällt mit dem Event weg */
  operationId: fk().references((): AnyMySqlColumn => operation.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, t => [
  index('record_entry_member_date_idx').on(t.memberId, t.date),
  uniqueIndex('record_entry_import_ref_uq').on(t.importRef),
  index('record_entry_operation_idx').on(t.operationId),
])

/** Korrekturprotokoll der Dienstakte (Demo `akteFix`) */
export const recordFix = mysqlTable('record_fix', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  recordEntryId: fk().references(() => recordEntry.id, { onDelete: 'set null' }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  text: text().notNull(),
}, t => [index('record_fix_member_idx').on(t.memberId)])

/** Interne Notiz der Verwaltung (Demo `notes`) */
export const note = mysqlTable('note', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  text: text().notNull(),
}, t => [index('note_member_idx').on(t.memberId)])

/** Urlaub (Demo `leave`); ohne Enddatum = „bis auf Weiteres“ */
export const leave = mysqlTable('leave_request', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  fromOn: day(),
  toOn: day(),
  reason: varchar({ length: 255 }).notNull().default(''),
  status: mysqlEnum(['pending', 'approved', 'rejected']).notNull().default('pending'),
  requestedAt: instant(),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
}, t => [index('leave_member_idx').on(t.memberId), index('leave_status_idx').on(t.status)])

/** Schreibweisen aus den Sheets → Mitglied (Import, Phase 2). member_id NULL = bewusst verworfen (Testeintrag). */
export const importAlias = mysqlTable('import_alias', {
  alias: varchar({ length: 128 }).primaryKey(),
  memberId: fk().references(() => member.id, { onDelete: 'cascade' }),
  note: varchar({ length: 255 }).notNull().default(''),
})

/**
 * Rangverlauf (WUN-70): jede Rangänderung im Portal mit Zeitpunkt. Daraus ergibt sich der Rang an einem Einsatz
 * (Credits: dauerhafter Rang-Zuschlag). Vor dem ersten Eintrag gilt `fromRankId` des ältesten Eintrags, ohne Eintrag der
 * aktuelle Rang.
 */
export const memberRankLog = mysqlTable('member_rank_log', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  fromRankId: fk().references(() => rank.id, { onDelete: 'set null' }),
  toRankId: fk().references(() => rank.id, { onDelete: 'set null' }),
  at: instant().notNull(),
}, t => [index('member_rank_log_member_at_idx').on(t.memberId, t.at)])
