import { index, int, json, mediumtext, mysqlEnum, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, instant, pk, updatedAt } from './_columns.ts'
import { member } from './member.ts'

/*
 * 07 Changelog: Ausgaben mit Punkten (Patchnotes), dazu der Eingang aus GitHub (je gemergtem PR eine Zeile)
 * und zwischengespeicherte Angaben zu PRs (Umfang, Migrationen) für 07.1.
 */

export const CHANGELOG_STATUS = ['draft', 'scheduled', 'waiting_live', 'published'] as const
export const CHANGELOG_PUBLISH_MODES = ['now', 'scheduled', 'live'] as const

/** Kanäle beim Veröffentlichen */
export interface ChangelogChannels {
  /** Systemnachricht in der Glocke */
  bell: boolean
  /** Post in den Changelog-Channel (nur Punkte für alle) */
  discord: boolean
  /** Wichtig: muss einmal bestätigt werden (Dialog über dem Portal) */
  important: boolean
}

/** Changelog (Menü 07). `items` sind ChangelogItem (packages/domain/src/changelog.ts); alte Einträge: Textzeilen + `tags`. */
export const changelogEntry = mysqlTable('changelog_entry', {
  id: pk(),
  /** Tag der Veröffentlichung (bei Entwürfen der geplante) */
  date: day().notNull(),
  /** Ausgabe, z. B. „2026.12-3“; entsteht beim Veröffentlichen */
  edition: varchar({ length: 20 }),
  title: varchar({ length: 255 }).notNull(),
  /** Ein Satz Zusammenfassung, steht auch oben im Discord-Post */
  summary: varchar({ length: 300 }).notNull().default(''),
  /** Titelbild der Ausgabe (optional): Schlüssel aus changelog_image */
  coverImage: varchar({ length: 48 }),
  /** Nur noch für alte Einträge (Bereich ihrer Punkte) */
  tags: json().$type<string[]>().notNull(),
  items: json().$type<unknown[]>().notNull(),
  status: mysqlEnum(CHANGELOG_STATUS).notNull().default('published'),
  publishMode: mysqlEnum(CHANGELOG_PUBLISH_MODES),
  /** Geplanter Zeitpunkt (status scheduled) */
  publishAt: instant(),
  channels: json().$type<ChangelogChannels>(),
  publishedAt: instant(),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  /** Zuletzt in den Changelog-Channel auf Discord gepostet */
  discordPostedAt: instant(),
}, t => [
  index('changelog_entry_status_idx').on(t.status, t.publishedAt),
])

export const CHANGELOG_PR_STATUS = ['open', 'taken', 'internal'] as const

/** Eingang: je gemergtem PR in den Entwicklungszweig eine Zeile mit Vorschlag und Entscheidung */
export const changelogPr = mysqlTable('changelog_pr', {
  number: int({ unsigned: true }).primaryKey(),
  title: varchar({ length: 255 }).notNull(),
  author: varchar({ length: 64 }).notNull(),
  url: varchar({ length: 255 }).notNull(),
  mergedAt: instant().notNull(),
  /** Vorschlag (Abschnitt „Für Mitglieder“ oder PR-Titel) */
  suggestion: varchar({ length: 2000 }).notNull(),
  type: mysqlEnum(['new', 'improved', 'fixed', 'removed']).notNull(),
  area: varchar({ length: 40 }).notNull(),
  visibility: mysqlEnum(['all', 'admin', 'superuser']).notNull(),
  fromSection: flag(),
  status: mysqlEnum(CHANGELOG_PR_STATUS).notNull().default('open'),
  /** Ausgabe, in der der PR steht (status taken) */
  entryId: fk().references(() => changelogEntry.id, { onDelete: 'set null' }),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
  createdAt: createdAt(),
}, t => [
  index('changelog_pr_status_idx').on(t.status, t.mergedAt),
])

/** Angaben zu einem gemergten PR, die sich nicht mehr ändern (07.1): Umfang und neue Migrationen */
export const githubPullInfo = mysqlTable('github_pull_info', {
  number: int({ unsigned: true }).primaryKey(),
  additions: int({ unsigned: true }).notNull(),
  deletions: int({ unsigned: true }).notNull(),
  changedFiles: int({ unsigned: true }).notNull(),
  /** Neue Migrationsdateien, z. B. ["0037_slot_help"] */
  migrations: json().$type<string[]>().notNull(),
  fetchedAt: createdAt(),
})

/**
 * Bilder im Changelog (Titelbild, Bild je Punkt): PNG, JPG oder WebP bis 3 MB. Ausgeliefert über einen zufälligen
 * Schlüssel statt der ID, damit Discord das Bild laden kann, ohne dass sich Bilder durchzählen lassen.
 */
export const changelogImage = mysqlTable('changelog_image', {
  id: pk(),
  key: varchar({ length: 48 }).notNull(),
  mime: varchar({ length: 32 }).notNull(),
  bytes: int({ unsigned: true }).notNull(),
  data: mediumtext().notNull(),
  uploadedById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('changelog_image_key_uq').on(t.key),
])

/** Letzter Besuch im Changelog je Mitglied, für „seit deinem letzten Besuch“ */
export const changelogSeen = mysqlTable('changelog_seen', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  seenAt: instant().notNull(),
})
