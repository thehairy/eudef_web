/**
 * Waffenklassen für Shop-Limitierungen („nur“/„alle außer“) und Spieler-Items. Alte Struktur: die festen zehn
 * (WEAPON_POOLS). Neue Struktur: die Klassen aus <Präfix>Waffenklassen (DISTINCT Klasse), eine Minute zwischengespeichert;
 * ist die Arma-DB nicht erreichbar, gilt der letzte bekannte Stand, sonst die festen zehn.
 * Umbenennen einer Waffenklasse im Reiter Waffenklassen zieht Shop (Produkte, gekaufte Items, Anfragen, Geschenke) und
 * Spieler-Items (Nur_/Ausser_Waffenklassen) mit; `weaponClassUsage` zeigt vor dem Löschen, wer die Klasse noch nennt.
 */
import { eq, schema as s, sql } from '@eudef/db'
import { arsenalListTable, type ArsenalSettings, arsenalTable, isArsenalName, WEAPON_POOLS } from '@eudef/domain'
import { type ArmaEnv, armaExec, armaId as q, armaPool, type ArmaPool, armaRows, loadArsenalSettings } from './arma-sync.ts'
import type { Db } from './people.ts'

export interface WeaponClassList {
  classes: string[]
  /** fixed: alte Struktur; db: aus der Tabelle; cache: letzter Stand (Arma-DB gerade nicht erreichbar); fallback: feste zehn */
  source: 'fixed' | 'db' | 'cache' | 'fallback'
}

const TTL_MS = 60_000
let cache: { prefix: string, at: number, classes: string[] } | null = null

/** Nach Änderungen an den Waffenklassen: beim nächsten Mal frisch lesen */
export function forgetWeaponClasses() {
  cache = null
}

export async function weaponClassList(db: Db, env: ArmaEnv | null, opts: { pool?: ArmaPool | null, settings?: ArsenalSettings, now?: number } = {}): Promise<WeaponClassList> {
  const settings = opts.settings ?? await loadArsenalSettings(db)
  if (settings.structure !== 'v2') return { classes: [...WEAPON_POOLS], source: 'fixed' }
  const now = opts.now ?? Date.now()
  if (cache && cache.prefix === settings.prefix && now - cache.at < TTL_MS) return { classes: cache.classes, source: 'db' }
  try {
    const pool = opts.pool ?? (env ? await armaPool(db, env, settings) : null)
    if (!pool) throw new Error('Keine Verbindung zur Arma-DB')
    const rows = await armaRows<{ k: string }>(pool, `SELECT DISTINCT ${q('Klasse')} AS k FROM ${q(arsenalListTable(settings.prefix, 'weapons'))} WHERE ${q('Klasse')} <> ''`)
    const classes = rows.map(r => String(r.k)).filter(isArsenalName).sort((a, b) => a.localeCompare(b, 'de'))
    cache = { prefix: settings.prefix, at: now, classes }
    return { classes, source: 'db' }
  }
  catch {
    if (cache && cache.prefix === settings.prefix) return { classes: cache.classes, source: 'cache' }
    return { classes: [...WEAPON_POOLS], source: 'fallback' }
  }
}

/** Nur die Namen (für die Prüfung beim Speichern) */
export async function weaponClassNames(db: Db, env: ArmaEnv | null): Promise<string[]> {
  return (await weaponClassList(db, env)).classes
}

/* ------------------------------------------------------------------ Wer nennt eine Klasse */

const lower = (v: string) => v.toLowerCase()
const splitList = (v: unknown) => String(v ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(Boolean)
const hasClass = (v: unknown, klasse: string) => splitList(v).some(x => lower(x) === lower(klasse))
/** Klasse in einer Liste ersetzen, Doppelte (Groß/Klein egal) einmal */
export function renameInList(v: unknown, from: string, to: string): string {
  const seen = new Set<string>()
  const out: string[] = []
  for (const x of splitList(v).map(x => (lower(x) === lower(from) ? to : x))) {
    if (seen.has(lower(x))) continue
    seen.add(lower(x))
    out.push(x)
  }
  return out.join(',')
}

const SHOP_TABLES = [
  { key: 'products', table: s.shopProduct },
  { key: 'items', table: s.shopPurchaseItem },
  { key: 'requests', table: s.shopRequest },
  { key: 'gifts', table: s.shopGift },
] as const

export interface WeaponClassUsage {
  /** Shop-Produkte, gekaufte Items, Anfragen, Geschenke mit Limitierung auf diese Klasse */
  products: number
  items: number
  requests: number
  gifts: number
  /** Zeilen in Arsenal_Spieler (Nur_/Ausser_Waffenklassen); null = Tabelle nicht lesbar */
  players: number | null
}

async function shopRefs(db: Db, klasse: string) {
  const out: { key: typeof SHOP_TABLES[number]['key'], ids: { id: number, scopeClasses: string }[] }[] = []
  for (const t of SHOP_TABLES) {
    const rows = await db.select({ id: t.table.id, scopeClasses: t.table.scopeClasses }).from(t.table)
      .where(sql`FIND_IN_SET(${klasse}, REPLACE(${t.table.scopeClasses}, ' ', '')) > 0`)
    out.push({ key: t.key, ids: rows.filter(r => hasClass(r.scopeClasses, klasse)) })
  }
  return out
}

async function playerRefs(pool: ArmaPool, settings: ArsenalSettings, klasse: string) {
  const table = arsenalTable(settings.prefix, 'Spieler')
  const cols = new Set((await armaRows<{ c: string }>(pool, 'SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table])).map(r => r.c))
  if (!cols.has('Nur_Waffenklassen') || !cols.has('Ausser_Waffenklassen')) return null
  const pattern = `%${klasse.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`
  const rows = await armaRows<{ id: number, nur: string | null, ausser: string | null }>(pool,
    `SELECT id, ${q('Nur_Waffenklassen')} AS nur, ${q('Ausser_Waffenklassen')} AS ausser FROM ${q(table)} WHERE ${q('Nur_Waffenklassen')} LIKE ? OR ${q('Ausser_Waffenklassen')} LIKE ?`, [pattern, pattern])
  return { table, hasUpdatedBy: cols.has('updated_by'), rows: rows.filter(r => hasClass(r.nur, klasse) || hasClass(r.ausser, klasse)) }
}

export async function weaponClassUsage(db: Db, pool: ArmaPool, settings: ArsenalSettings, klasse: string): Promise<WeaponClassUsage> {
  const shop = await shopRefs(db, klasse)
  const count = (k: typeof SHOP_TABLES[number]['key']) => shop.find(x => x.key === k)!.ids.length
  const players = await playerRefs(pool, settings, klasse).catch(() => null)
  return { products: count('products'), items: count('items'), requests: count('requests'), gifts: count('gifts'), players: players ? players.rows.length : null }
}

/** Nach dem Umbenennen einer Waffenklasse: Shop und Spieler-Items auf den neuen Namen umstellen */
export async function renameWeaponClassRefs(db: Db, pool: ArmaPool, settings: ArsenalSettings, from: string, to: string, by: string): Promise<WeaponClassUsage> {
  const shop = await shopRefs(db, from)
  for (const t of shop) {
    const table = SHOP_TABLES.find(x => x.key === t.key)!.table
    for (const r of t.ids) await db.update(table).set({ scopeClasses: renameInList(r.scopeClasses, from, to) }).where(eq(table.id, r.id))
  }
  const players = await playerRefs(pool, settings, from)
  for (const r of players?.rows ?? []) {
    await armaExec(pool, `UPDATE ${q(players!.table)} SET ${q('Nur_Waffenklassen')} = ?, ${q('Ausser_Waffenklassen')} = ?${players!.hasUpdatedBy ? `, ${q('updated_by')} = ${pool.escape(by)}` : ''} WHERE id = ?`, [
      hasClass(r.nur, from) ? renameInList(r.nur, from, to) : r.nur,
      hasClass(r.ausser, from) ? renameInList(r.ausser, from, to) : r.ausser,
      r.id,
    ])
  }
  forgetWeaponClasses()
  const n = (k: typeof SHOP_TABLES[number]['key']) => shop.find(x => x.key === k)!.ids.length
  return { products: n('products'), items: n('items'), requests: n('requests'), gifts: n('gifts'), players: players ? players.rows.length : null }
}
