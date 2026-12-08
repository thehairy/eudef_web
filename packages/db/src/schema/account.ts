import { boolean, index, json, mysqlEnum, mysqlTable, smallint, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, flag, fk, instant, pk, updatedAt } from './_columns.ts'
import { devViewAs } from './dev.ts'
import { member } from './member.ts'

/* Konto, Sitzungen, Datenschutz. */

/** Einstellungen je Mitglied (Demo `acct`) */
export const accountSetting = mysqlTable('account_setting', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  notifyMissions: boolean().notNull().default(true),
  notifySlot: boolean().notNull().default(true),
  notifyFeedback: boolean().notNull().default(true),
  notifyPromotion: boolean().notNull().default(true),
  accent: mysqlEnum(['blue', 'olive', 'amber', 'red', 'neon-green', 'neon-pink', 'neon-cyan']).notNull().default('blue'),
  slotView: mysqlEnum(['tiles', 'list']).notNull().default('tiles'),
})

/**
 * Login-Sitzung, serverseitig und widerrufbar („Auf allen anderen Geräten abmelden“, Sperre bei Entlassung).
 * Das Cookie trägt nur die Sitzungs-ID; gespeichert wird ihr SHA-256-Hash.
 * Ohne `member_id` gehört die Sitzung einem Discord-Konto ohne bestätigte Akte (Erstanmeldung, nicht freigeschaltet).
 */
export const session = mysqlTable('session', {
  idHash: varchar({ length: 64 }).primaryKey(),
  discordId: varchar({ length: 32 }).notNull(),
  memberId: fk().references(() => member.id, { onDelete: 'cascade' }),
  device: varchar({ length: 255 }).notNull().default(''),
  ip: varchar({ length: 45 }).notNull().default(''),
  /** „Angemeldet bleiben“ */
  persistent: boolean().notNull().default(false),
  createdAt: createdAt(),
  lastSeenAt: createdAt(),
  expiresAt: instant().notNull(),
  revokedAt: instant(),
  /** Entwicklerportal › 08: laufende Ansicht als Mitglied (nur lesen), siehe dev_view_as */
  viewAsId: fk().references(() => devViewAs.id, { onDelete: 'set null' }),
}, t => [index('session_member_idx').on(t.memberId), index('session_discord_idx').on(t.discordId)])

/**
 * Stand eines Discord-Kontos beim letzten Login (Demo: Gast-Profil „nicht freigeschaltet“).
 * Nur Name, ID und ob Server und Mitglieder-Rolle da sind (DSGVO: keine Nachrichten, kein Avatar).
 * `profile_created_at` gesetzt = „Ich bin neu – Profil anlegen“ oder Zuordnung angefragt.
 */
export const discordAccount = mysqlTable('discord_account', {
  discordId: varchar({ length: 32 }).primaryKey(),
  /** Anzeigename (global_name, sonst username) */
  name: varchar({ length: 128 }).notNull(),
  username: varchar({ length: 64 }).notNull(),
  onServer: boolean().notNull().default(false),
  hasMemberRole: boolean().notNull().default(false),
  checkedAt: instant().notNull(),
  profileCreatedAt: instant(),
  createdAt: createdAt(),
})

/** Anmelde-Protokoll (Demo `logins`); IP-Adressen werden nach Frist gelöscht (Worker-Job) */
export const loginLog = mysqlTable('login_log', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
  device: varchar({ length: 255 }).notNull().default(''),
  ip: varchar({ length: 45 }),
}, t => [index('login_log_member_at_idx').on(t.memberId, t.at)])

/** DSGVO-Löschauftrag (Demo `delReq`); Frist 1 Monat */
export const deletionRequest = mysqlTable('deletion_request', {
  id: pk(),
  /** NULL nach Durchführung; der Name steht dann nur noch als Platzhalter im Protokoll */
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  requestedAt: createdAt(),
  status: mysqlEnum(['open', 'withdrawn', 'done']).notNull().default('open'),
  doneAt: instant(),
  doneById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Einwilligung: eigene Galerie-Bilder der Einheit anonym überlassen (sonst werden sie mitgelöscht) */
  keepGallery: flag(),
})

/** Durchgeführte Löschung (Demo `delLog`): nur der Platzhalter, nie der Name */
export const deletionLog = mysqlTable('deletion_log', {
  id: pk(),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** „Gelöschtes Mitglied #n“ */
  alias: varchar({ length: 64 }).notNull(),
  requestId: fk().references(() => deletionRequest.id, { onDelete: 'set null' }),
  /** Anzahl ersetzter Freitext-Stellen */
  replacedTexts: smallint({ unsigned: true }).notNull().default(0),
})

/**
 * Online-Status im Portal (grün/gelb/grau wie bei Discord, Regeln in @eudef/domain presence.ts).
 * Eine Zeile je Mitglied, der Browser meldet sich jede Minute. Nur zwei Zeitpunkte, kein Verlauf.
 */
export const memberPresence = mysqlTable('member_presence', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  /** Letzter Herzschlag eines offenen Portal-Fensters */
  lastSeenAt: instant().notNull(),
  /** Letzte Eingabe (Maus, Tastatur, Touch) */
  lastActiveAt: instant(),
  /** Letzter Aufruf des Dashboards (Rückblick „seit deinem letzten Besuch“) */
  dashboardSeenAt: instant(),
  /** Beginn des Rückblicks im laufenden Besuch; bleibt beim Neuladen stehen */
  dashboardSince: instant(),
})

/**
 * Eigene Briefing-Textbausteine und Phasen-Vorlagen (Form `BriefingTemplates` in @eudef/domain). Nur für das
 * Mitglied selbst sichtbar; die Vorlagen für alle liegen in `setting` unter `briefingTemplates`.
 */
export const memberBriefingTemplate = mysqlTable('member_briefing_template', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  value: json().notNull(),
  updatedAt: updatedAt(),
})
