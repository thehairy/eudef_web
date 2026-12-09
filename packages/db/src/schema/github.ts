import { index, int, mysqlEnum, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, flag, instant, pk, sortOrder, updatedAt } from './_columns.ts'
import { changelogEntry } from './changelog.ts'
import { member } from './member.ts'
import { portalWish } from './wish.ts'

/*
 * Entwicklerportal › GitHub: weitere Repos neben dem Portal-Repo (das kommt aus NUXT_GITHUB_REPO), z. B. Mods oder
 * Server-Skripte. Je Repo ein Thema mit Farbe, die Quelle (gemergte PRs oder Commits auf dem Hauptzweig) und optional
 * ein Release-Zweig: Eine Änderung ist live, sobald sie dort angekommen ist; ohne Release-Zweig gleich beim Merge.
 * Ihre Änderungen stehen in github_change, mit Eingang und Stand für den Changelog wie changelog_pr fürs Portal.
 */

export const GITHUB_REPO_COLORS = ['blau', 'gruen', 'lila', 'tuerkis', 'rosa', 'gelb'] as const
export const GITHUB_REPO_SOURCES = ['pulls', 'commits'] as const

export const githubRepo = mysqlTable('github_repo', {
  id: pk(),
  /** owner/name */
  repo: varchar({ length: 140 }).notNull(),
  /** Thema, z. B. „Mods“: Chip an jeder Änderung und Filter */
  theme: varchar({ length: 40 }).notNull(),
  color: mysqlEnum(GITHUB_REPO_COLORS).notNull().default('tuerkis'),
  source: mysqlEnum(GITHUB_REPO_SOURCES).notNull().default('pulls'),
  /** Hauptzweig: PRs in diesen Zweig bzw. Commits darauf sind Änderungen */
  branch: varchar({ length: 100 }).notNull().default('main'),
  /** Release-Zweig; leer = live, sobald gemergt */
  releaseBranch: varchar({ length: 100 }).notNull().default(''),
  /** Neue Änderungen kommen offen in den Changelog-Eingang (sonst gleich als intern) */
  inbox: flag(),
  /** Vorschlag für Bereich und Sichtbarkeit im Eingang (Bereich leer = aus dem PR bzw. geraten) */
  area: varchar({ length: 40 }).notNull().default(''),
  visibility: mysqlEnum(['all', 'admin', 'superuser']).notNull().default('all'),
  /** Eigenes Token (verschlüsselt mit NUXT_SECRET_KEY); leer = Portal-Token */
  token: varchar({ length: 600 }),
  position: sortOrder(),
  /** Ab hier kommen Änderungen in den Eingang (beim Anlegen: 7 Tage zurück) */
  inboxSince: instant().notNull(),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('github_repo_repo_uq').on(t.repo),
])

export const GITHUB_CHANGE_KINDS = ['pull', 'commit'] as const

/** Eingang für weitere Repos: je gemergtem PR bzw. Commit eine Zeile mit Vorschlag, Entscheidung und Live-Stand */
export const githubChange = mysqlTable('github_change', {
  id: pk(),
  repoId: fk().notNull().references(() => githubRepo.id, { onDelete: 'cascade' }),
  /** PR-Nummer als Text oder volle Commit-SHA */
  ref: varchar({ length: 40 }).notNull(),
  kind: mysqlEnum(GITHUB_CHANGE_KINDS).notNull(),
  title: varchar({ length: 255 }).notNull(),
  author: varchar({ length: 64 }).notNull(),
  url: varchar({ length: 255 }).notNull(),
  mergedAt: instant().notNull(),
  suggestion: varchar({ length: 2000 }).notNull(),
  type: mysqlEnum(['new', 'improved', 'fixed', 'removed']).notNull(),
  area: varchar({ length: 40 }).notNull(),
  visibility: mysqlEnum(['all', 'admin', 'superuser']).notNull(),
  fromSection: flag(),
  status: mysqlEnum(['open', 'taken', 'internal']).notNull().default('open'),
  /** Im Release-Zweig angekommen (ohne Release-Zweig: immer) */
  live: flag(),
  entryId: fk().references(() => changelogEntry.id, { onDelete: 'set null' }),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('github_change_ref_uq').on(t.repoId, t.ref),
  index('github_change_status_idx').on(t.status, t.mergedAt),
])

export const PULL_REVIEW_VERDICTS = ['tested', 'broken'] as const

/**
 * Entwicklerportal › 03 GitHub: Testvermerke an PRs des Portal-Repos („getestet“ oder „fehlerhaft“, optional mit
 * Kommentar). Jeder Vermerk bleibt als Verlauf stehen; es gilt der neueste. `headSha` hält fest, welcher Stand getestet
 * wurde (neue Commits danach machen den Vermerk „älter“). Aus einem Fehler-Vermerk kann ein BUG-Ticket entstehen.
 */
export const githubPullReview = mysqlTable('github_pull_review', {
  id: pk(),
  number: int({ unsigned: true }).notNull(),
  verdict: mysqlEnum(PULL_REVIEW_VERDICTS).notNull(),
  comment: varchar({ length: 2000 }).notNull().default(''),
  headSha: varchar({ length: 40 }).notNull(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  wishId: fk().references(() => portalWish.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [
  index('github_pull_review_number_idx').on(t.number, t.createdAt),
])

export type GithubRepoRow = typeof githubRepo.$inferSelect
export type GithubChangeRow = typeof githubChange.$inferSelect
/** Höchstens so viele weitere Repos (jedes kostet Abfragen bei GitHub) */
export const GITHUB_REPO_LIMIT = 12
