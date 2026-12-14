/**
 * Arsenal › Umstellung auf die neue Struktur (Wunsch 14.12.2026, Feature-Schalter arsenal.tables): Waffenklassen,
 * Itemklassen und Arsenal statt zehn Tabellen Arsenal_<Klasse>. Die Umstellung (Superuser, nach bestätigter Sicherung)
 * legt die neuen Tabellen an („Tabellen einrichten“ mit Struktur v2), kopiert jede alte Tabelle in die Waffenklassen
 * (Allgemein → Keine, Klassenname → Waffe, Bezeichnung → Beschreibung), vergleicht danach je Klasse die Klassennamen
 * und stellt erst dann auf v2 um. Die alten Tabellen bleiben, bis man sie nach dem Spieltest ausdrücklich löscht.
 * Das Arsenal-Script ändert das Portal nicht; es liest die neuen Tabellen, sobald sein Verantwortlicher es umstellt.
 */
import { schema as s } from '@eudef/db'
import {
  type ArmaSetupPlan, type ArmaTableInfo, armaListsReady, armaSetupPlan, ARSENAL_LIST_KINDS, ARSENAL_LISTS, type ArsenalSettings,
  arsenalListTable, type ArsenalStructure, compareLegacy, legacyCopySql, legacyTables,
} from '@eudef/domain'
import {
  type ArmaEnv, armaErrorText, armaExec, armaId as q, type ArmaPool, armaRows, inspectArma, loadArsenalSettings, runArmaSetup,
  saveArsenalSettings,
} from './arma-sync.ts'
import { requirePool } from './arsenal-admin.ts'
import { featureEnabled, type FeatureViewerRef } from './feature-flags.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

/** Neue Reiter und Endpunkte: für alle mit Arsenal-Rechten, sobald umgestellt; vorher nur mit dem Feature-Schalter */
export async function arsenalListsAllowed(db: Db, viewer: FeatureViewerRef, settings?: ArsenalSettings): Promise<boolean> {
  if ((settings ?? await loadArsenalSettings(db)).structure === 'v2') return true
  return featureEnabled(db, 'arsenal.tables', viewer)
}

export async function requireArsenalLists(db: Db, viewer: FeatureViewerRef): Promise<void> {
  if (!await arsenalListsAllowed(db, viewer)) throw new ServiceError('Die neue Arsenal-Struktur ist noch nicht freigegeben (Feature-Schalter „arsenal.tables“).', 403)
}

export interface LegacyStatus {
  key: string
  klasse: string
  table: string
  exists: boolean
  rows: number
  distinct: number
  /** Zeilen dieser Klasse in den Waffenklassen */
  target: number
  missingCount: number
  /** die ersten fehlenden Klassennamen */
  missing: string[]
}

const MISSING_SHOWN = 20

async function compareAll(pool: ArmaPool, prefix: string, info: ReadonlyMap<string, ArmaTableInfo>): Promise<LegacyStatus[]> {
  const ready = armaListsReady(info, prefix)
  const target = q(arsenalListTable(prefix, 'weapons'))
  const out: LegacyStatus[] = []
  for (const t of legacyTables(prefix)) {
    const old = info.get(t.table)
    if (!old || !old.columns.some(c => c.name === 'Klassenname')) {
      out.push({ ...t, exists: !!old, rows: 0, distinct: 0, target: 0, missingCount: 0, missing: [] })
      continue
    }
    const oldNames = (await armaRows<{ n: string | null }>(pool, `SELECT ${q('Klassenname')} AS n FROM ${q(t.table)}`)).map(r => r.n)
    const newNames = ready ? (await armaRows<{ n: string }>(pool, `SELECT ${q('Waffe')} AS n FROM ${target} WHERE ${q('Klasse')} = ?`, [t.klasse])).map(r => r.n) : []
    const c = compareLegacy(oldNames, newNames)
    out.push({ ...t, exists: true, rows: c.rows, distinct: c.distinct, target: c.target, missingCount: c.missing.length, missing: c.missing.slice(0, MISSING_SHOWN) })
  }
  return out
}

async function countRows(pool: ArmaPool, table: string): Promise<number> {
  const [r] = await armaRows<{ n: number | string }>(pool, `SELECT COUNT(*) AS n FROM ${q(table)}`)
  return Number(r?.n ?? 0)
}

export interface ArsenalMigrationStatus {
  structure: ArsenalStructure
  /** Die drei neuen Tabellen sind da (mit Schlüsselspalten) */
  listsReady: boolean
  /** Was „Umstellen“ an Tabellen und Spalten noch anlegt */
  plan: ArmaSetupPlan
  tables: { kind: string, label: string, table: string, exists: boolean, rows: number }[]
  legacy: LegacyStatus[]
  /** Mindestens eine alte Tabelle gibt es noch */
  legacyExists: boolean
  /** Alle Klassennamen der alten Tabellen stehen in den Waffenklassen */
  complete: boolean
}

/** Stand mit eigenem Pool (Tests) */
export async function statusOf(pool: ArmaPool, settings: ArsenalSettings): Promise<ArsenalMigrationStatus> {
  const info = await inspectArma(pool, settings.prefix)
  const listsReady = armaListsReady(info, settings.prefix)
  const legacy = await compareAll(pool, settings.prefix, info)
  const tables = []
  for (const kind of ARSENAL_LIST_KINDS) {
    const table = arsenalListTable(settings.prefix, kind)
    const exists = info.has(table)
    tables.push({ kind, label: ARSENAL_LISTS[kind].label, table, exists, rows: exists ? await countRows(pool, table) : 0 })
  }
  return {
    structure: settings.structure,
    listsReady,
    plan: armaSetupPlan(info, settings.prefix, 'v2'),
    tables,
    legacy,
    legacyExists: legacy.some(l => l.exists),
    complete: listsReady && legacy.every(l => !l.exists || l.missingCount === 0),
  }
}

const armaFailure = (e: unknown) => (e instanceof ServiceError ? e : new ServiceError(armaErrorText(e), 502))

/** Stand der Umstellung: neue Tabellen, Zählvergleich je alter Tabelle */
export async function arsenalMigrationStatus(db: Db, env: ArmaEnv): Promise<ArsenalMigrationStatus> {
  const { settings, pool } = await requirePool(db, env)
  try {
    return await statusOf(pool, settings)
  }
  catch (e) {
    throw armaFailure(e)
  }
}

export interface ArsenalMigrationResult {
  setup: { done: number, failed: { why: string, error: string } | null }
  /** neu in die Waffenklassen kopierte Zeilen je alter Tabelle */
  copied: Record<string, number>
  /** jetzt auf v2 umgestellt (oder schon vorher) */
  switched: boolean
  status: ArsenalMigrationStatus
}

/** Kern der Umstellung ohne Struktur-Wechsel (Tests mit eigenem Präfix): einrichten, kopieren, vergleichen */
export async function copyLegacyTables(db: Db, actor: Actor, pool: ArmaPool, settings: ArsenalSettings): Promise<ArsenalMigrationResult> {
  const setup = await runArmaSetup(db, actor, pool, { ...settings, structure: 'v2' })
  const result: ArsenalMigrationResult = {
    setup: { done: setup.done.length, failed: setup.failed ? { why: setup.failed.why, error: setup.failed.error } : null },
    copied: {},
    switched: settings.structure === 'v2',
    status: await statusOf(pool, settings),
  }
  if (setup.failed || !result.status.listsReady) return result

  const info = await inspectArma(pool, settings.prefix)
  const target = q(arsenalListTable(settings.prefix, 'weapons'))
  const newCols = new Set(info.get(arsenalListTable(settings.prefix, 'weapons'))?.columns.map(c => c.name) ?? [])
  for (const t of legacyTables(settings.prefix)) {
    const old = info.get(t.table)
    const sql = old && legacyCopySql(settings.prefix, t.key, new Set(old.columns.map(c => c.name)), newCols)
    if (!sql) continue
    // affectedRows zählt mit ON DUPLICATE KEY auch gefundene Zeilen (mysql2: FOUND_ROWS), deshalb vorher/nachher zählen
    const count = async () => Number((await armaRows<{ n: number | string }>(pool, `SELECT COUNT(*) AS n FROM ${target} WHERE ${q('Klasse')} = ?`, [t.klasse]))[0]?.n ?? 0)
    const before = await count()
    await armaExec(pool, sql)
    result.copied[t.key] = (await count()) - before
  }
  result.status = await statusOf(pool, settings)
  return result
}

/**
 * „Umstellen“ (Superuser, nach bestätigter Sicherung): neue Tabellen einrichten, alte kopieren, vergleichen und nur bei
 * vollständigem Vergleich auf v2 umstellen. Lässt sich wiederholen: Kopiert wird nur, was in den Waffenklassen fehlt.
 */
export async function migrateArsenal(db: Db, env: ArmaEnv, actor: Actor): Promise<ArsenalMigrationResult> {
  const { settings, pool } = await requirePool(db, env)
  try {
    const result = await copyLegacyTables(db, actor, pool, settings)
    if (result.status.complete && settings.structure !== 'v2') {
      await saveArsenalSettings(db, actor, { structure: 'v2' })
      result.status.structure = 'v2'
      result.switched = true
    }
    await db.insert(s.auditLog).values({
      actorId: actor.id, action: 'arsenal.migrate', entity: 'arma', entityId: settings.connection,
      data: { copied: result.copied, switched: result.switched, failed: result.setup.failed?.error ?? null, missing: Object.fromEntries(result.status.legacy.filter(l => l.missingCount).map(l => [l.key, l.missingCount])) },
    })
    return result
  }
  catch (e) {
    throw armaFailure(e)
  }
}

/** Struktur von Hand wechseln (Superuser): zurück auf v1 nur mit allen alten Tabellen, v2 nur mit den neuen */
export async function setArsenalStructure(db: Db, env: ArmaEnv, actor: Actor, structure: ArsenalStructure): Promise<ArsenalSettings> {
  const { settings, pool } = await requirePool(db, env)
  if (settings.structure === structure) return settings
  let info: Map<string, ArmaTableInfo>
  try {
    info = await inspectArma(pool, settings.prefix)
  }
  catch (e) {
    throw armaFailure(e)
  }
  if (structure === 'v2' && !armaListsReady(info, settings.prefix)) throw new ServiceError('Erst umstellen: Die neuen Tabellen fehlen noch.', 409)
  if (structure === 'v1' && legacyTables(settings.prefix).some(t => !info.has(t.table))) throw new ServiceError('Zurück geht nicht mehr: Die alten Tabellen sind gelöscht.', 409)
  return saveArsenalSettings(db, actor, { structure })
}

/** Kern: alte Tabellen löschen, wenn der Vergleich vollständig ist (ohne Prüfung der Struktur) */
export async function dropLegacyWith(db: Db, actor: Actor, pool: ArmaPool, settings: ArsenalSettings): Promise<{ dropped: string[] }> {
  const status = await statusOf(pool, settings)
  if (!status.complete) throw new ServiceError('In den Waffenklassen fehlen noch Einträge aus den alten Tabellen. Bitte zuerst erneut übernehmen.', 409)
  const dropped: string[] = []
  for (const t of status.legacy.filter(l => l.exists)) {
    await armaExec(pool, `DROP TABLE ${q(t.table)}`)
    dropped.push(t.table)
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'arsenal.legacy.drop', entity: 'arma', entityId: settings.connection, data: { dropped } })
  return { dropped }
}

/**
 * Alte Tabellen löschen (Superuser, nach dem Spieltest): nur in v2, nach bestätigter Sicherung und nur, wenn der
 * Zählvergleich vollständig ist. Spieler-Items und Nutzertabelle bleiben.
 */
export async function dropLegacyTables(db: Db, env: ArmaEnv, actor: Actor): Promise<{ dropped: string[] }> {
  const { settings, pool } = await requirePool(db, env)
  if (settings.structure !== 'v2') throw new ServiceError('Erst auf die neue Struktur umstellen.', 409)
  try {
    return await dropLegacyWith(db, actor, pool, settings)
  }
  catch (e) {
    throw armaFailure(e)
  }
}
