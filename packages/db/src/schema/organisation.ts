import { type AnyMySqlColumn, index, json, mysqlEnum, mysqlTable, primaryKey, smallint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, factor, flag, fk, hexColor, hours, name, pk, sortOrder } from './_columns.ts'
import { area } from './role.ts'
import { upload } from './upload.ts'

/* Laufbahnen, Ränge, Dienstposten und Organigramm. */

/** Laufbahn (Demo `laufbahnen`), Reihenfolge = Rangfolge */
export const career = mysqlTable('career', {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Anwärter und Reservist: feste Laufbahnen ohne Manöver-Pflicht */
  exemptFromDrills: flag(),
  sort: sortOrder(),
})

/** Ranggruppe (Demo `rankGroups`), Reihenfolge = „steht über“ */
export const rankGroup = mysqlTable('rank_group', {
  id: pk(),
  key: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull(),
  color: hexColor().notNull(),
  sort: sortOrder(),
})

/** Rangtabelle je Laufbahn-Track (Demo `RT`, Schlüssel M, T, G, W, Z, K) */
export const rankTrack = mysqlTable('rank_track', {
  id: pk(),
  code: varchar({ length: 4 }).notNull().unique(),
  name: name(64).notNull(),
  careerId: fk().notNull().references(() => career.id),
  sort: sortOrder(),
})

/**
 * Rang (Demo `RT[].rows`) mit Beförderungsvoraussetzungen und Abzeichen (`rankImg`).
 * Der Name ist nur je Rangtabelle eindeutig: „Unteroffizier“ steht bei Mannschaften und Truppführern,
 * „Hauptmann“ bei Zugführung und Kompanieführung, jeweils mit eigenen Voraussetzungen.
 */
export const rank = mysqlTable('rank', {
  id: pk(),
  trackId: fk().notNull().references(() => rankTrack.id),
  groupId: fk().notNull().references(() => rankGroup.id),
  name: name(64).notNull(),
  abbr: varchar({ length: 16 }).notNull().default(''),
  /** +KI: Kern-Infanterie-Stunden seit der letzten Beförderung */
  kiHours: hours().notNull().default(0),
  /** ΣKI: Kern-Infanterie gesamt */
  kiTotalHours: hours().notNull().default(0),
  leadHours: hours().notNull().default(0),
  platoonLeadHours: hours().notNull().default(0),
  missionSupportHours: hours().notNull().default(0),
  /** Faktor auf die reguläre Zeit; NULL = Vergabe unabhängig von der Zeit („/“) */
  minTimeFactor: factor(),
  /** Feste Tage ersetzen die Formel */
  fixedMinDays: smallint({ unsigned: true }),
  fixedRegularDays: smallint({ unsigned: true }),
  /** Ernennung statt Beförderung */
  appointment: flag(),
  func: varchar({ length: 128 }).notNull().default(''),
  note: varchar({ length: 255 }).notNull().default(''),
  /** Zusätzliche Anforderung zum manuellen Prüfen */
  extraRequirement: varchar({ length: 255 }).notNull().default(''),
  /** Pfad des Rangabzeichens (mitgeliefert oder /api/ranks/<id>/insignia für ein hochgeladenes) */
  insignia: varchar({ length: 255 }),
  /** Hochgeladenes Abzeichen (06.4, AD-14): PNG/WebP/JPG/SVG bis 1 MB */
  insigniaUploadId: fk().references((): AnyMySqlColumn => upload.id),
  /**
   * Anwärter-Bewertung (AAR Schritt 7): Bogen für Personen in diesem Rang (keiner, voll, vereinfacht), freiwillig
   * (niemand wird automatisch angefragt), erlaubte und automatisch angefragte Bewerter, gewertete Events, die in
   * diesem Rang für die nächste Beförderung nötig sind (leer = keine Vorgabe).
   */
  candidateForm: mysqlEnum(['none', 'full', 'simple']).notNull().default('none'),
  candidateOptional: flag(),
  candidateReviewers: json().$type<string[]>(),
  candidateRequired: json().$type<string[]>(),
  candidateEvents: smallint({ unsigned: true }),
  /** Bewertung nur nach einem Slot mit diesen Rollen oder in diesen Bereichen (WUN-55); leer = immer */
  candidateRoles: json().$type<number[]>(),
  candidateAreas: json().$type<number[]>(),
  sort: sortOrder(),
}, t => [uniqueIndex('rank_track_name_uq').on(t.trackId, t.name), index('rank_track_sort_idx').on(t.trackId, t.sort)])

/** Dienstposten (Demo `dienstposten` + `dpMeta`) */
export const post = mysqlTable('post', {
  id: pk(),
  name: name(64).notNull().unique(),
  minRankId: fk().references(() => rank.id, { onDelete: 'set null' }),
  sort: sortOrder(),
})

/** Erlaubte Laufbahnen eines Dienstpostens (leer = alle) */
export const postCareer = mysqlTable('post_career', {
  postId: fk().notNull().references(() => post.id, { onDelete: 'cascade' }),
  careerId: fk().notNull().references(() => career.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.postId, t.careerId] })])

/** Wechselregel in eine Laufbahn (Demo `lbRules`); erzeugt nur den Vorschlag „wechselbereit“ */
export const careerRule = mysqlTable('career_rule', {
  id: pk(),
  careerId: fk().notNull().unique().references(() => career.id, { onDelete: 'cascade' }),
  minRankId: fk().references(() => rank.id, { onDelete: 'set null' }),
  operationHours: hours(),
  operationAreaId: fk().references(() => area.id, { onDelete: 'set null' }),
  trainingHours: hours(),
  trainingAreaId: fk().references(() => area.id, { onDelete: 'set null' }),
  serviceDays: smallint({ unsigned: true }),
})

/**
 * Abteilung im Organigramm (Demo `org`): die Führung (command), die Stabsabteilungen B1–B3 (staff)
 * und die Abteilung „Züge / OEs“ (oe), deren Einheiten die OEs sind.
 */
export const orgDepartment = mysqlTable('org_department', {
  id: pk(),
  kind: mysqlEnum(['command', 'staff', 'oe']).notNull(),
  code: varchar({ length: 8 }).notNull().default(''),
  /** Stabsbereich S1–S3 */
  staffCode: varchar({ length: 8 }).notNull().default(''),
  name: name().notNull(),
  /** Führungsebene im NATO-Symbol (command, z. B. „I“) */
  echelon: varchar({ length: 8 }),
  sort: sortOrder(),
})

/** Einheit einer Abteilung (Demo `org.staff[].units`) */
export const orgSection = mysqlTable('org_section', {
  id: pk(),
  departmentId: fk().notNull().references(() => orgDepartment.id, { onDelete: 'cascade' }),
  name: name().notNull(),
  sort: sortOrder(),
})

/**
 * Posten im Organigramm mit Titel und Soll-Stärke. Hängt an einer Abteilung (Leitung bzw. Führung)
 * oder an einer Einheit. Entfernte Einheiten lassen ihre Dienstposten ohne Einheit zurück.
 */
export const orgPostSlot = mysqlTable('org_post_slot', {
  id: pk(),
  postId: fk().notNull().references(() => post.id, { onDelete: 'cascade' }),
  departmentId: fk().references(() => orgDepartment.id, { onDelete: 'set null' }),
  sectionId: fk().references(() => orgSection.id, { onDelete: 'set null' }),
  title: varchar({ length: 128 }).notNull().default(''),
  target: smallint({ unsigned: true }).notNull().default(1),
  sort: sortOrder(),
}, t => [uniqueIndex('org_post_slot_post_uq').on(t.postId)])

/** Organisationseinheit (Demo `oes`): 1.–4. OE, Reserve, „Ohne Zuordnung“ */
export const orgUnit = mysqlTable('org_unit', {
  id: pk(),
  kind: mysqlEnum(['oe', 'reserve', 'unassigned']).notNull().default('oe'),
  name: name().notNull().unique(),
  color: hexColor(),
  /** Einheit im Organigramm; „Ohne Zuordnung“ hat keine */
  sectionId: fk().references(() => orgSection.id, { onDelete: 'set null' }),
  /** Leiter-Posten („Leiter 1. OE“); Leitung = Inhaber */
  leadPostId: fk().references(() => post.id, { onDelete: 'set null' }),
  sort: sortOrder(),
})

/** Aufnahme-Checkliste für Anwärter (Demo `joinList`) */
export const onboardingStep = mysqlTable('onboarding_step', {
  id: pk(),
  text: varchar({ length: 255 }).notNull(),
  sort: sortOrder(),
  createdAt: createdAt(),
})
