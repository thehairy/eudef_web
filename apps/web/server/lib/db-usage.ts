/**
 * Entwicklerportal › 06 Datenbank (nur Superuser): Belegung, Wachstum, Migrationen und Tabellen.
 * Größen kommen aus information_schema.TABLES (Daten + Index je Tabelle; Zeilen bei InnoDB geschätzt). MySQL 8 hält
 * diese Werte bis zu 24 h im Zwischenspeicher; deshalb setzt die Abfrage für ihre Verbindung
 * information_schema_stats_expiry = 0 (MariaDB kennt die Variable nicht und liefert ohnehin frische Werte).
 * Bilder und Anhänge liegen in der Datenbank (gallery_file als MEDIUMBLOB, Changelog-/Startseiten-/Kartenbilder,
 * Briefing-Anhänge als Base64), der Webspace hält nur das Paket. Das Kontingent gibt das Webhosting nicht heraus; es
 * steht von Hand eingetragen im Setting dev.dbQuota. Der Tagesjob db:snapshot misst jede Tabelle einmal am Tag
 * (db_size_snapshot) und hält neu eingespielte Migrationen fest (db_migration_seen), daraus Wachstum und Prognose.
 * Migrationen: Journal aus dem Server-Bundle (@eudef/db/journal) gegen __drizzle_migrations, nur lesen.
 */
import { existsSync } from 'node:fs'
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { desc, eq, gte, lt, schema as s, sql } from '@eudef/db'
import { MIGRATION_JOURNAL } from '@eudef/db/journal'
import {
  type AppliedMigration, compareMigrations, DB_AREAS, DB_GROWTH_WINDOW_DAYS, DB_QUOTA_KEY, DB_QUOTA_WARN, DB_SNAPSHOT_KEEP_DAYS,
  type DbAreaKey, dbAreaOf, dbAreaUsage, dbDayTotals, dbGrowth, type DbGrowth, type DbQuota, type DbTableSize, dbWeeksLeft,
  type MigrationCompare, type MigrationState, mbToBytes, parseDbQuota, quotaShare,
} from '@eudef/domain'
import { z } from 'zod'
import { buildInfo } from './deploy.ts'
import type { Actor } from './member-admin.ts'
import type { Db } from './people.ts'

const DAY_MS = 86_400_000

/* ---------- Messen ---------- */

type Rows<T> = [T[], unknown]

/** Alle Tabellen der Datenbank mit Größe; frische Werte auch unter MySQL 8 */
export async function readTableSizes(db: Db): Promise<DbTableSize[]> {
  return db.transaction(async (tx) => {
    // Eine Transaktion, damit SET und SELECT auf derselben Verbindung laufen
    const fresh = await tx.execute(sql`SET SESSION information_schema_stats_expiry = 0`).then(() => true, () => false)
    const [rows] = await tx.execute(sql`
      SELECT TABLE_NAME AS name, TABLE_ROWS AS est_rows, DATA_LENGTH AS data_bytes, INDEX_LENGTH AS index_bytes
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`) as unknown as Rows<{ name: string, est_rows: unknown, data_bytes: unknown, index_bytes: unknown }>
    if (fresh) await tx.execute(sql`SET SESSION information_schema_stats_expiry = DEFAULT`).catch(() => {})
    return rows.map(r => ({ name: String(r.name), rows: Number(r.est_rows ?? 0), dataBytes: Number(r.data_bytes ?? 0), indexBytes: Number(r.index_bytes ?? 0) }))
  })
}

async function readApplied(db: Db): Promise<AppliedMigration[] | null> {
  try {
    const [rows] = await db.execute(sql`SELECT hash, created_at FROM __drizzle_migrations`) as unknown as Rows<{ hash: string, created_at: unknown }>
    return rows.map(r => ({ hash: String(r.hash), createdAt: Number(r.created_at) }))
  }
  catch {
    // Tabelle fehlt (nie migriert): wie leer
    return null
  }
}

export interface ServerInfo {
  version: string
  timeZone: string
  charset: string
  /** Laufzeit einer leeren Abfrage in ms */
  pingMs: number
}

async function readServerInfo(db: Db): Promise<ServerInfo> {
  const t0 = performance.now()
  await db.execute(sql`SELECT 1`)
  const pingMs = Math.round((performance.now() - t0) * 10) / 10
  const [rows] = await db.execute(sql`SELECT VERSION() AS version, @@session.time_zone AS tz, @@character_set_database AS cs`) as unknown as Rows<{ version: string, tz: string, cs: string }>
  const r = rows[0]
  return { version: String(r?.version ?? '?'), timeZone: String(r?.tz ?? '?'), charset: String(r?.cs ?? '?'), pingMs }
}

/* ---------- Webspace ---------- */

const WEB_CACHE_MS = 60 * 60_000
const WEB_MAX_ENTRIES = 200_000
let webCache: { at: number, value: WebspaceUsage | null } | null = null

export interface WebspaceUsage {
  bytes: number
  files: number
  /** Ordner, der gemessen wurde */
  dir: string
  truncated: boolean
}

/**
 * Größe des Anwendungsordners (Paket mit server/, public/, db/ …), nur wenn der Server aus dem Paket läuft (app.cjs im
 * Arbeitsordner, so auf dem Webhosting). Folgt keinen Verknüpfungen; höchstens einmal pro Stunde.
 */
async function readWebspace(now: number): Promise<WebspaceUsage | null> {
  if (webCache && now - webCache.at < WEB_CACHE_MS) return webCache.value
  const dir = process.cwd()
  let value: WebspaceUsage | null = null
  if (existsSync(join(dir, 'app.cjs'))) {
    let bytes = 0
    let files = 0
    let truncated = false
    const stack = [dir]
    while (stack.length) {
      const cur = stack.pop()!
      const entries = await readdir(cur, { withFileTypes: true }).catch(() => [])
      for (const e of entries) {
        if (files >= WEB_MAX_ENTRIES) {
          truncated = true
          break
        }
        const p = join(cur, e.name)
        if (e.isDirectory()) stack.push(p)
        else if (e.isFile()) {
          files++
          bytes += (await lstat(p).catch(() => null))?.size ?? 0
        }
      }
    }
    value = { bytes, files, dir, truncated }
  }
  webCache = { at: now, value }
  return value
}

/* ---------- Kontingent ---------- */

export async function loadDbQuota(db: Db): Promise<DbQuota & { updatedAt: string | null }> {
  const [row] = await db.select({ value: s.setting.value, at: s.setting.updatedAt }).from(s.setting).where(eq(s.setting.key, DB_QUOTA_KEY)).limit(1)
  return { ...parseDbQuota(row?.value), updatedAt: row?.at?.toISOString() ?? null }
}

const quotaField = z.number().int().min(1, 'Kontingent mindestens 1 MB').max(10_000_000, 'Kontingent zu groß').nullable()
export const DbQuotaInput = z.object({ dbMb: quotaField, webMb: quotaField })

export async function saveDbQuota(db: Db, actor: Actor, raw: z.input<typeof DbQuotaInput>): Promise<DbQuota> {
  const value = DbQuotaInput.parse(raw)
  if (value.dbMb === null && value.webMb === null) await db.delete(s.setting).where(eq(s.setting.key, DB_QUOTA_KEY))
  else await db.insert(s.setting).values({ key: DB_QUOTA_KEY, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'dev.db_quota', entity: 'setting', entityId: DB_QUOTA_KEY, data: value })
  summaryCache = null
  return value
}

/* ---------- Tagesjob ---------- */

/** Neu eingespielte Migrationen festhalten; beim allerersten Mal gilt alles als „vor der Aufzeichnung“ */
export async function recordSeenMigrations(db: Db, now = new Date(), build = buildInfo().commit): Promise<number> {
  const applied = await readApplied(db)
  if (!applied?.length) return 0
  const known = await db.select({ at: s.dbMigrationSeen.migrationAt }).from(s.dbMigrationSeen)
  const have = new Set(known.map(k => k.at))
  const fresh = applied.filter(a => !have.has(a.createdAt))
  if (!fresh.length) return 0
  const first = !known.length
  await db.insert(s.dbMigrationSeen).ignore().values(fresh.map(a => ({
    migrationAt: a.createdAt,
    hash: a.hash.slice(0, 64),
    seenAt: first ? null : now,
    build: first ? null : build,
  })))
  return first ? 0 : fresh.length
}

/** Tagesmessung: Größe je Tabelle für heute (UTC), alte Messungen löschen, neue Migrationen festhalten */
export async function snapshotDbSizes(db: Db, now = new Date()): Promise<{ tables: number, pruned: number, migrations: number }> {
  const tables = await readTableSizes(db)
  const day = now.toISOString().slice(0, 10)
  // Löschen und neu schreiben statt ON DUPLICATE KEY … VALUES() (in MySQL 8 veraltet, `AS neu` kennt MariaDB nicht)
  await db.transaction(async (tx) => {
    await tx.delete(s.dbSizeSnapshot).where(eq(s.dbSizeSnapshot.day, day))
    if (!tables.length) return
    await tx.insert(s.dbSizeSnapshot).values(tables.map(t => ({
      day, tableName: t.name.slice(0, 64), rowCount: Math.max(0, t.rows), dataBytes: Math.max(0, t.dataBytes), indexBytes: Math.max(0, t.indexBytes),
    })))
  })
  const cutoff = new Date(now.getTime() - DB_SNAPSHOT_KEEP_DAYS * DAY_MS).toISOString().slice(0, 10)
  const [res] = await db.delete(s.dbSizeSnapshot).where(lt(s.dbSizeSnapshot.day, cutoff))
  const migrations = await recordSeenMigrations(db, now)
  return { tables: tables.length, pruned: res.affectedRows, migrations }
}

/* ---------- Seite ---------- */

export interface DbTableView extends DbTableSize {
  area: DbAreaKey
  areaLabel: string
  /** Wachstum pro Woche; null = noch zu wenige Messungen */
  perWeek: number | null
}

export interface DbMigrationView {
  no: string
  name: string
  tag: string
  state: MigrationState
  hash: string | null
  /** erstes Mal eingespielt gesehen; null = vor der Aufzeichnung oder nicht eingespielt */
  seenAt: string | null
  /** vor der ersten Aufzeichnung eingespielt */
  before: boolean
  build: string | null
  /** Dauer aller Migrationen beim Start mit diesem Stand (deploy_run) */
  startMs: number | null
  /** PR, der die Migration gebracht hat (github_pull_info) */
  pr: number | null
}

/** Grenze für Messungen in die Vergangenheit: Diagramm (30 Tage) und Wachstum (28 Tage) */
const HISTORY_DAYS = Math.max(30, DB_GROWTH_WINDOW_DAYS)

async function loadSnapshotRows(db: Db, now: Date) {
  const from = new Date(now.getTime() - HISTORY_DAYS * DAY_MS).toISOString().slice(0, 10)
  const rows = await db.select({ day: s.dbSizeSnapshot.day, table: s.dbSizeSnapshot.tableName, data: s.dbSizeSnapshot.dataBytes, index: s.dbSizeSnapshot.indexBytes })
    .from(s.dbSizeSnapshot).where(gte(s.dbSizeSnapshot.day, from))
  return rows.map(r => ({ day: r.day, table: r.table, bytes: Number(r.data) + Number(r.index) }))
}

async function firstSnapshotDay(db: Db): Promise<string | null> {
  const [row] = await db.select({ day: s.dbSizeSnapshot.day }).from(s.dbSizeSnapshot).orderBy(s.dbSizeSnapshot.day).limit(1)
  return row?.day ?? null
}

export async function loadMigrationView(db: Db): Promise<{ compare: Omit<MigrationCompare, 'rows'>, rows: DbMigrationView[], tableMissing: boolean }> {
  const [applied, seen, runs, pulls] = await Promise.all([
    readApplied(db),
    db.select().from(s.dbMigrationSeen),
    db.select({ sha: s.deployRun.sha, ms: s.deployRun.migrateMs }).from(s.deployRun).orderBy(desc(s.deployRun.startedAt)).limit(200),
    db.select({ number: s.githubPullInfo.number, migrations: s.githubPullInfo.migrations }).from(s.githubPullInfo)
      .where(sql`JSON_LENGTH(${s.githubPullInfo.migrations}) > 0`),
  ])
  const { rows, ...compare } = compareMigrations(MIGRATION_JOURNAL, applied ?? [])
  const seenBy = new Map(seen.map(x => [x.migrationAt, x]))
  const msBy = new Map(runs.map(r => [r.sha, r.ms]))
  const prBy = new Map<string, number>()
  for (const p of pulls) for (const m of p.migrations ?? []) if (!prBy.has(m)) prBy.set(m, p.number)
  return {
    compare,
    tableMissing: applied === null,
    rows: rows.map((r) => {
      const x = r.state === 'applied' ? seenBy.get(r.when) : undefined
      return {
        no: r.no,
        name: r.name,
        tag: r.tag,
        state: r.state,
        hash: r.hash,
        seenAt: x?.seenAt?.toISOString() ?? null,
        before: !!x && !x.seenAt,
        build: x?.build ?? null,
        startMs: x?.build ? msBy.get(x.build) ?? null : null,
        pr: prBy.get(r.tag) ?? null,
      }
    }).reverse(),
  }
}

export interface DbUsageSummary {
  totalBytes: number
  tables: number
  quota: DbQuota & { updatedAt: string | null }
  /** Anteil am Datenbank-Kontingent (0–1+); null ohne Kontingent */
  share: number | null
  growth: DbGrowth
  /** reicht noch etwa so viele Wochen; null = ohne Kontingent, ohne Wachstum oder zu wenige Messungen */
  weeksLeft: number | null
  /** größter Bereich */
  top: { label: string, share: number } | null
  migrations: { expected: number, matched: number, applied: number, pending: number, skipped: number, unknown: number, ok: boolean }
  warn: boolean
}

function summarize(tables: DbTableSize[], quota: DbQuota & { updatedAt: string | null }, growth: DbGrowth, mig: Omit<MigrationCompare, 'rows'>): DbUsageSummary {
  const totalBytes = tables.reduce((n, t) => n + t.dataBytes + t.indexBytes, 0)
  const share = quotaShare(totalBytes, quota.dbMb)
  const top = dbAreaUsage(tables)[0]
  return {
    totalBytes,
    tables: tables.length,
    quota,
    share,
    growth,
    weeksLeft: quota.dbMb && growth.enough ? dbWeeksLeft(totalBytes, mbToBytes(quota.dbMb), growth.perWeek) : null,
    top: top ? { label: top.label, share: top.share } : null,
    migrations: { expected: mig.expected, matched: mig.matched, applied: mig.applied, pending: mig.pending, skipped: mig.skipped, unknown: mig.unknown.length, ok: mig.ok },
    warn: (share !== null && share >= DB_QUOTA_WARN) || !mig.ok,
  }
}

/** Kurzstand für 01 Übersicht und die Seitenleiste; im Speicher zwischengehalten (höchstens alle 5 Minuten neu) */
let summaryCache: { at: number, value: DbUsageSummary } | null = null
const SUMMARY_TTL_MS = 5 * 60_000

export async function loadDbSummary(db: Db, now = new Date()): Promise<DbUsageSummary> {
  if (summaryCache && now.getTime() - summaryCache.at < SUMMARY_TTL_MS) return summaryCache.value
  const [tables, quota, snaps, applied] = await Promise.all([readTableSizes(db), loadDbQuota(db), loadSnapshotRows(db, now), readApplied(db)])
  const { rows: _rows, ...mig } = compareMigrations(MIGRATION_JOURNAL, applied ?? [])
  const value = summarize(tables, quota, dbGrowth(dbDayTotals(snaps)), mig)
  summaryCache = { at: now.getTime(), value }
  return value
}

export async function loadDbUsage(db: Db, now = new Date()) {
  const [tables, quota, snaps, firstDay, server, migrations, web] = await Promise.all([
    readTableSizes(db),
    loadDbQuota(db),
    loadSnapshotRows(db, now),
    firstSnapshotDay(db),
    readServerInfo(db),
    loadMigrationView(db),
    readWebspace(now.getTime()),
  ])
  const totals = dbDayTotals(snaps)
  const growth = dbGrowth(totals)
  const summary = summarize(tables, quota, growth, migrations.compare)
  summaryCache = { at: now.getTime(), value: summary }
  const areas = dbAreaUsage(tables).map((a) => {
    const g = dbGrowth(dbDayTotals(snaps, { area: a.key }))
    return { ...a, perWeek: g.enough ? g.perWeek : null }
  })
  const view: DbTableView[] = tables.map((t) => {
    const area = dbAreaOf(t.name)
    const g = growth.enough ? dbGrowth(dbDayTotals(snaps, { table: t.name })) : null
    return { ...t, area, areaLabel: DB_AREAS.find(a => a.key === area)!.label, perWeek: g?.enough ? g.perWeek : null }
  }).sort((a, b) => (b.dataBytes + b.indexBytes) - (a.dataBytes + a.indexBytes))
  return {
    summary,
    areas,
    tables: view,
    /** Tagessummen der letzten 30 Tage für das Diagramm */
    history: totals.slice(-30),
    firstSnapshot: firstDay,
    server,
    webspace: web ? { ...web, share: quotaShare(web.bytes, quota.webMb) } : null,
    migrations,
    build: buildInfo().commit,
  }
}

export type DbUsage = Awaited<ReturnType<typeof loadDbUsage>>
