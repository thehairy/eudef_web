import { type AnyMySqlColumn, index, int, json, mysqlEnum, mysqlTable, primaryKey, text, tinyint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, eventType, flag, fk, instant, name, pk, sortOrder, updatedAt } from './_columns.ts'
import { catalogDlc, catalogLoadout, catalogMap } from './catalog.ts'
import { gameServer } from './gameserver.ts'
import { member } from './member.ts'
import { area } from './role.ts'
import { type ListRadio, slot, teamSet } from './slotlist.ts'
import { upload } from './upload.ts'

/* Kommende Missionen: Eckdaten, Zeus, Uptiering, Briefing, Genehmigung, Anmeldung, Belegung. */

export const MISSION_STATUS = ['draft', 'pending_approval', 'rejected', 'published', 'ended', 'cancelled'] as const

/** Stunden bei abgebrochener Mission: normale Zeit, keine, anteilig (bis zum Abbruch), nur Kern-Infanterie */
export const ABORT_HOURS = ['normal', 'none', 'partial', 'core_inf'] as const

/** Mission (Demo `missions`). Wird nach dem AAR zum Einsatz (operation). */
export const mission = mysqlTable('mission', {
  id: pk(),
  /** Durchgehende Event-Nummer (#1, #2 …) über alle Arten, geteilt mit operation */
  eventNo: int().unique(),
  type: eventType().notNull(),
  status: mysqlEnum(MISSION_STATUS).notNull().default('draft'),
  title: name(255).notNull(),
  startsAt: instant().notNull(),
  endsAt: instant().notNull(),
  /** Geplantes Ende, wenn die Mission vorzeitig beendet wurde (`endsAt` ist dann das tatsächliche Ende) */
  plannedEndsAt: instant(),
  /** Abgebrochen: Zeitpunkt, Grund (optional) und Vorschlag für die Stunden im AAR */
  abortedAt: instant(),
  abortReason: varchar({ length: 512 }).notNull().default(''),
  abortHours: mysqlEnum(ABORT_HOURS),
  /**
   * Mission abgeschlossen (beendet): durch die Leitung („Mission beenden“) oder automatisch nach der Einstellung
   * Missionen › Einstellungen (Job `missions:close`). Erst dann gilt sie als vorbei (AAR, Rückblick); bis dahin läuft
   * sie, auch über `endsAt` hinaus (Überziehung). Wunsch thehairy 09.12.2026.
   */
  closedAt: instant(),
  mapId: fk().references(() => catalogMap.id, { onDelete: 'set null' }),
  /** Karte als Freitext, wenn sie nicht im Katalog steht */
  mapName: varchar({ length: 128 }).notNull().default(''),
  loadoutId: fk().references(() => catalogLoadout.id, { onDelete: 'set null' }),
  /** Modset-Version für diese Mission (z. B. „v2.1.0“); leer = immer die aktuelle */
  modsetVersion: varchar({ length: 32 }).notNull().default(''),
  /** Arma-3-Server der Mission; null = Standard-Server (Verbindungen › Gameserver) */
  gameServerId: fk().references(() => gameServer.id, { onDelete: 'set null' }),
  /** Eigenes Missionsbild (WUN-44); ersetzt überall das Kartenbild, leer = Kartenbild bzw. Kartenmotiv */
  coverUploadId: fk().references(() => upload.id),
  builderId: fk().references(() => member.id, { onDelete: 'set null' }),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Anmeldung (Slots) öffnet */
  signupOpensAt: instant(),
  /**
   * Eigene Texte des Missionserstellers für Discord: Ankündigung ({hinweis}) und Erinnerung zum 1st UP bzw. 2nd UP
   * ({erinnerung} im jeweiligen UP-Post)
   */
  announceNote: varchar({ length: 1000 }).notNull().default(''),
  reminderNote: varchar({ length: 1000 }).notNull().default(''),
  reminder2Note: varchar({ length: 1000 }).notNull().default(''),
  /** Eigener „Ablauf des Abends“ (Schritte relativ zu Beginn/Ende); null = Standard aus der Landingpage (06.10) */
  schedule: json().$type<{ at: string, title: string, text: string }[]>(),
  publishedAt: instant(),
  /** „Slotlimits überschreiben“ */
  limitsOverridden: flag(),
  /** „Ohne Genehmigung“ zu „Slotlimits überschreiben“ (Spezialevents): einmal genehmigt, danach brauchen Begrenzungs-Verstöße keine Genehmigung mehr */
  limitsFree: flag(),
  /** Kommentar des Zeus zur Genehmigung (z. B. warum eine Begrenzung missachtet wird); leer nach Genehmigung/Ablehnung */
  approvalNote: varchar({ length: 1000 }).notNull().default(''),
  approvalNoteById: fk().references((): AnyMySqlColumn => member.id, { onDelete: 'set null' }),
  /** Team-Vorlage, aus der die Slotliste stammt (Vergleich für die Genehmigung) */
  sourceTeamSetId: fk().references((): AnyMySqlColumn => teamSet.id, { onDelete: 'set null' }),
  /** Longrange-Netze des Funkplans, beim Erstellen aus der Team-Vorlage kopiert; null = alte Mission (Funk aus dem Briefing) */
  radio: json().$type<ListRadio>(),
  changedById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('mission_starts_at_idx').on(t.startsAt), index('mission_status_idx').on(t.status)])

/** Zeus einer Mission, Position 1 = Hauptzeus */
export const missionZeus = mysqlTable('mission_zeus', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  position: tinyint({ unsigned: true }).notNull(),
}, t => [primaryKey({ columns: [t.missionId, t.memberId] }), uniqueIndex('mission_zeus_position_uq').on(t.missionId, t.position)])

/** Benötigte DLCs der Mission */
export const missionDlc = mysqlTable('mission_dlc', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  dlcId: fk().notNull().references(() => catalogDlc.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.missionId, t.dlcId] })])

/** Uptiering-Zeitpunkte: Stufe 1 = 1st UP, 2 = 2nd UP */
export const missionUptier = mysqlTable('mission_uptier', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  stage: tinyint({ unsigned: true }).notNull(),
  at: instant().notNull(),
}, t => [primaryKey({ columns: [t.missionId, t.stage] })])

/** Nur Art Ausbildung: Bereich, Ausbilder, Inhalte */
export const missionTraining = mysqlTable('mission_training', {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: 'cascade' }),
  areaId: fk().notNull().references(() => area.id),
  trainerId: fk().references(() => member.id, { onDelete: 'set null' }),
  contents: json().$type<string[]>().notNull(),
})

/** Briefing / OPORD nach dem 5-Punkte-Befehl; Freitexte mit Platzhaltern wie [Karte] */
export const briefing = mysqlTable('briefing', {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: 'cascade' }),
  data: json().$type<Record<string, unknown>>().notNull(),
  updatedAt: updatedAt(),
  updatedById: fk().references(() => member.id, { onDelete: 'set null' }),
})

/**
 * Briefing-Anlage: Lagekarte oder Operationsskizze als Bild (ME-33; in der Demo nur Platzhalter).
 * Höchstens 3 MB je Bild; nur PNG, JPG und WebP (kein SVG). Die Datei liegt in `upload`.
 */
export const briefingAttachment = mysqlTable('briefing_attachment', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  title: varchar({ length: 128 }).notNull(),
  uploadId: fk().notNull().references(() => upload.id),
  sort: sortOrder(),
  uploadedById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [index('briefing_attachment_mission_idx').on(t.missionId)])

/** Genehmigter Stand der Slotliste als Vergleichsbasis für erneute Genehmigung (Demo `appr`) */
export const missionApproval = mysqlTable('mission_approval', {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: 'cascade' }),
  snapshot: json().$type<unknown>().notNull(),
  /** Bereits genehmigte Abweichungen */
  approvedKeys: json().$type<string[]>().notNull(),
  approvedById: fk().references(() => member.id, { onDelete: 'set null' }),
  approvedAt: instant(),
})

/** Ablehnung einer Mission mit Begründung, geht an den Ersteller zurück (Demo `returned`) */
export const missionRejection = mysqlTable('mission_rejection', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  reason: text().notNull(),
  rejectedById: fk().references(() => member.id, { onDelete: 'set null' }),
  rejectedAt: createdAt(),
  /** Hinweis auf dem Dashboard des Erstellers gesehen */
  seenAt: instant(),
})

export const SIGNUP_STATUS = ['yes', 'later', 'no', 'reserve', 'leave'] as const

/** Rückmeldung zu einer Mission (Demo `signup`, `signupComment`) */
export const signup = mysqlTable('signup', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  status: mysqlEnum(SIGNUP_STATUS).notNull(),
  comment: varchar({ length: 512 }).notNull().default(''),
  updatedAt: updatedAt(),
}, t => [primaryKey({ columns: [t.missionId, t.memberId] }), index('signup_member_idx').on(t.memberId)])

/**
 * Belegung (Demo `slotAssign`). UNIQUE(slot) und UNIQUE(mission, member): Zwei gleichzeitige Klicks
 * können nie denselben Slot bekommen, und niemand hat zwei Slots.
 */
export const slotAssignment = mysqlTable('slot_assignment', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  slotId: fk().notNull().references(() => slot.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  assignedAt: createdAt(),
  assignedById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Vom Zeus eingeteilt bzw. bestätigt → fest unabhängig von der Freigabe */
  zeusConfirmedAt: instant(),
  zeusConfirmedById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Automatisch durch die Zufallsverteilung gesetzt */
  random: flag(),
}, t => [
  uniqueIndex('slot_assignment_slot_uq').on(t.slotId),
  uniqueIndex('slot_assignment_mission_member_uq').on(t.missionId, t.memberId),
])

/**
 * Gast auf einem Slot: Person ohne Mitgliedskonto, vom Zeus per Freitext eingetragen. Belegt den Slot wie ein
 * Mitglied (UNIQUE(slot)), bekommt aber keine Stunden, Benachrichtigungen oder Rückmeldung.
 */
export const slotGuest = mysqlTable('slot_guest', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  slotId: fk().notNull().references(() => slot.id, { onDelete: 'cascade' }),
  name: varchar({ length: 64 }).notNull(),
  assignedById: fk().references(() => member.id, { onDelete: 'set null' }),
  assignedAt: createdAt(),
}, t => [uniqueIndex('slot_guest_slot_uq').on(t.slotId), index('slot_guest_mission_idx').on(t.missionId)])

/** Slot-Protokoll: wer wann welchen Slot genommen, verloren oder geändert hat */
export const slotLog = mysqlTable('slot_log', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  slotId: fk().references(() => slot.id, { onDelete: 'set null' }),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  action: mysqlEnum(['take', 'leave', 'displaced', 'take_over', 'zeus_assign', 'zeus_remove', 'random', 'slot_changed', 'no_unlock', 'auto', 'zeus_confirm', 'group_off']).notNull(),
  /** Verdrängte bzw. vorherige Person (Übernehmen, Einteilen durch den Zeus) */
  previousMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Beschreibung zum Zeitpunkt der Aktion (Slot kann später gelöscht werden) */
  label: varchar({ length: 255 }).notNull().default(''),
  at: createdAt(),
}, t => [index('slot_log_mission_at_idx').on(t.missionId, t.at)])

/** Bestätigte DLCs je Mission und Mitglied (Demo `dlcOk`) */
export const dlcConfirmation = mysqlTable('dlc_confirmation', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  dlcId: fk().notNull().references(() => catalogDlc.id, { onDelete: 'cascade' }),
  confirmedAt: createdAt(),
}, t => [primaryKey({ columns: [t.missionId, t.memberId, t.dlcId] })])

/** Manöver-Abmeldung mit Grund (Demo `offReq`) */
export const drillAbsenceRequest = mysqlTable('drill_absence_request', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  reason: varchar({ length: 512 }).notNull().default(''),
  status: mysqlEnum(['pending', 'approved', 'rejected']).notNull().default('pending'),
  requestedById: fk().references(() => member.id, { onDelete: 'set null' }),
  requestedAt: createdAt(),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
  decisionReason: varchar({ length: 512 }).notNull().default(''),
}, t => [primaryKey({ columns: [t.missionId, t.memberId] })])

export const MISSION_LOG_KINDS = ['slots_changed', 'approved', 'rejected', 'reset', 'briefing', 'details', 'announcement', 'published', 'ended'] as const

/**
 * Verlauf einer Mission (Demo `slotLog`, `apprLog`, `announce`): Änderungen an der Slotliste mit Betroffenen,
 * Genehmigungen und Ablehnungen, Briefing-Updates und Discord-Ankündigungen (bis Phase 9 nur als Vorschau).
 */
export const missionLog = mysqlTable('mission_log', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  kind: mysqlEnum(MISSION_LOG_KINDS).notNull(),
  text: text().notNull(),
  items: json().$type<string[]>(),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  at: createdAt(),
}, t => [index('mission_log_mission_at_idx').on(t.missionId, t.at)])

/**
 * Entwurf aus „Mission erstellen“: der ganze Assistenten-Stand als JSON, automatisch gespeichert.
 * Nur für die Person, die ihn angelegt hat; wird beim Veröffentlichen bzw. Einreichen gelöscht.
 * `title` und `day` sind Kopien aus `data` für die Übersicht.
 */
export const missionDraft = mysqlTable('mission_draft', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  title: name(255).notNull().default(''),
  /** Geplanter Tag YYYY-MM-DD (Europe/Berlin), leer = noch offen */
  day: varchar({ length: 10 }).notNull().default(''),
  type: eventType().notNull(),
  data: json().notNull(),
  /** Missionsbild des Entwurfs (WUN-44), geht beim Veröffentlichen an die Mission */
  coverUploadId: fk().references(() => upload.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('mission_draft_member_idx').on(t.memberId)])

/**
 * Briefing-Anlagen eines Entwurfs (z. B. Aufklärungsbilder, WUN-45): schon beim Erstellen hochladen; beim
 * Veröffentlichen wandern sie als `briefing_attachment` an die neue Mission. Fallen mit dem Entwurf weg.
 */
export const missionDraftAttachment = mysqlTable('mission_draft_attachment', {
  id: pk(),
  draftId: fk().notNull().references(() => missionDraft.id, { onDelete: 'cascade' }),
  title: varchar({ length: 128 }).notNull(),
  uploadId: fk().notNull().references(() => upload.id),
  sort: sortOrder(),
  createdAt: createdAt(),
}, t => [index('mission_draft_attachment_draft_idx').on(t.draftId)])

/**
 * Zwischenstand des AAR (Wunsch WUN-46): ab Missionsbeginn füllen Hauptzeus, Missionsbauer und „Alle Missionen
 * verwalten“ Anwesenheit, Verlauf usw. schon während der Mission aus. Ein Stand je Mission, gemeinsam für alle
 * Berechtigten; `rev` erkennt gleichzeitiges Speichern. Wird beim Veröffentlichen gelöscht.
 */
export const aarDraft = mysqlTable('aar_draft', {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: 'cascade' }),
  data: json().notNull(),
  rev: int({ unsigned: true }).notNull().default(1),
  updatedById: fk().references(() => member.id, { onDelete: 'set null' }),
  updatedAt: updatedAt(),
})
