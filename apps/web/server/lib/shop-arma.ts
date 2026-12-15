/**
 * Punkteshop, Paket 3: gekaufte Items in die Spieler-Items der Arma-DB. Wie beim Rang-Abgleich (arma-sync.ts) mit
 * Spiegel statt Warteschlange: Soll = aktive Items (nicht abgelaufen) von Mitgliedern mit Steam-Verknüpfung, je
 * Klassenname eine Zeile; Spiegel `shop_arma_item` = zuletzt geschrieben. Nur Unterschiede gehen in die Arma-DB
 * (Herkunft „Shop“, Portal_Ref `shop:<Item>`). Fällt die Arma-DB aus, bleibt der Unterschied stehen und wird mit
 * wachsendem Abstand erneut versucht (Zustand im Setting `shop.arma`). Läuft im Job arma:sync mit.
 */
import { and, eq, gt, inArray, isNull, or, schema as s } from '@eudef/db'
import { armaRetryDelayMs, type ArsenalSettings, arsenalTable, isArsenalName } from '@eudef/domain'
import { ARMA_PORTAL_ACTOR, armaErrorText, armaExec, armaId as q, armaPool, type ArmaEnv, type ArmaPool, armaRows, loadArsenalSettings } from './arma-sync.ts'
import type { Db } from './people.ts'

const STATE_KEY = 'shop.arma'
export const shopArmaRef = (itemId: number) => `shop:${itemId}`

export interface ShopArmaState { failures: number, nextTryAt: string | null, lastError: string | null, lastOkAt: string | null }
const EMPTY: ShopArmaState = { failures: 0, nextTryAt: null, lastError: null, lastOkAt: null }

export async function loadShopArmaState(db: Db): Promise<ShopArmaState> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, STATE_KEY)).limit(1)
  return { ...EMPTY, ...(row?.value as Partial<ShopArmaState> | undefined) }
}
async function saveState(db: Db, st: ShopArmaState) {
  await db.insert(s.setting).values({ key: STATE_KEY, value: st, updatedById: null }).onDuplicateKeyUpdate({ set: { value: st } })
}

interface Want {
  itemId: number
  className: string
  steamId: string
  until: Date | null
  spieler: string
  name: string
  scope: 'alle' | 'nur' | 'ausser'
  scopeClasses: string
  alwaysAllowed: boolean
}

const key = (itemId: number, className: string) => `${itemId}|${className.toLowerCase()}`
const sameUntil = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null)

/** Soll-Stand: aktive, nicht abgelaufene, nicht deaktivierte Items mit Steam-Verknüpfung (Entlassene verlieren die Zeilen) */
export async function shopArmaWants(db: Db, now = new Date(), scope?: readonly number[]): Promise<Want[]> {
  const rows = await db.select({
    item: s.shopPurchaseItem, steamId: s.externalIdentity.externalId, callsign: s.member.callsign,
  }).from(s.shopPurchaseItem)
    .innerJoin(s.member, eq(s.member.id, s.shopPurchaseItem.memberId))
    .innerJoin(s.externalIdentity, and(eq(s.externalIdentity.memberId, s.shopPurchaseItem.memberId), eq(s.externalIdentity.provider, 'steam')))
    .where(and(
      eq(s.shopPurchaseItem.status, 'active'),
      // WUN-36: vom Prüfer deaktiviert = raus aus dem Arsenal, bis es wieder aktiv ist
      isNull(s.shopPurchaseItem.disabledAt),
      or(isNull(s.shopPurchaseItem.expiresAt), gt(s.shopPurchaseItem.expiresAt, now)),
      isNull(s.member.dischargedOn),
      scope ? inArray(s.shopPurchaseItem.memberId, scope.length ? [...scope] : [0]) : undefined,
    ))
  return rows.flatMap(({ item: i, steamId, callsign }) => i.classNames.map(className => ({
    itemId: i.id, className, steamId, until: i.expiresAt, spieler: callsign, name: i.name, scope: i.scope, scopeClasses: i.scopeClasses, alwaysAllowed: i.alwaysAllowed,
  })))
}

export interface ShopArmaPlan {
  insert: Want[]
  update: Want[]
  remove: { itemId: number, className: string }[]
}

/** Unterschiede zwischen Soll und Spiegel */
export async function planShopArma(db: Db, now = new Date(), scope?: readonly number[]): Promise<ShopArmaPlan> {
  const [want, have] = await Promise.all([
    shopArmaWants(db, now, scope),
    db.select().from(s.shopArmaItem).where(scope ? inArray(s.shopArmaItem.itemId, db.select({ id: s.shopPurchaseItem.id }).from(s.shopPurchaseItem).where(inArray(s.shopPurchaseItem.memberId, scope.length ? [...scope] : [0]))) : undefined),
  ])
  const haveOf = new Map(have.map(h => [key(h.itemId, h.className), h]))
  const wantKeys = new Set(want.map(w => key(w.itemId, w.className)))
  return {
    insert: want.filter(w => !haveOf.has(key(w.itemId, w.className))),
    update: want.filter((w) => {
      const h = haveOf.get(key(w.itemId, w.className))
      return !!h && (h.steamId !== w.steamId || !sameUntil(h.until, w.until))
    }),
    remove: have.filter(h => !wantKeys.has(key(h.itemId, h.className))).map(h => ({ itemId: h.itemId, className: h.className })),
  }
}

export interface ShopArmaResult {
  skipped?: 'off' | 'wait' | 'no-connection' | 'not-ready'
  inserted: number
  updated: number
  removed: number
}

/** Ein Abgleich; ohne Unterschiede keine Verbindung. Verbindungsfehler: Wartezeit wächst, Fehler wird geworfen. */
export async function runShopArma(db: Db, env: ArmaEnv | null, now = new Date(), opts: { pool?: ArmaPool, settings?: ArsenalSettings, scope?: readonly number[], force?: boolean } = {}): Promise<ShopArmaResult> {
  const res: ShopArmaResult = { inserted: 0, updated: 0, removed: 0 }
  const settings = opts.settings ?? await loadArsenalSettings(db)
  if (!settings.syncEnabled) return { ...res, skipped: 'off' }
  const state = await loadShopArmaState(db)
  if (!opts.force && state.nextTryAt && new Date(state.nextTryAt) > now) return { ...res, skipped: 'wait' }
  const plan = await planShopArma(db, now, opts.scope)
  if (!plan.insert.length && !plan.update.length && !plan.remove.length) return res
  const pool = opts.pool ?? (env ? await armaPool(db, env, settings) : null)
  if (!pool) return { ...res, skipped: 'no-connection' }
  const table = q(arsenalTable(settings.prefix, 'Spieler'))
  try {
    const cols = new Set((await armaRows<{ c: string }>(pool, 'SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [arsenalTable(settings.prefix, 'Spieler')])).map(r => r.c))
    if (!cols.has('Portal_Ref') || !cols.has('Klassenname') || !cols.has('SteamID')) return { ...res, skipped: 'not-ready' }
    for (const r of plan.remove) {
      await armaExec(pool, `DELETE FROM ${table} WHERE ${q('Portal_Ref')} = ? AND ${q('Klassenname')} = ?`, [shopArmaRef(r.itemId), r.className])
      await db.delete(s.shopArmaItem).where(and(eq(s.shopArmaItem.itemId, r.itemId), eq(s.shopArmaItem.className, r.className)))
      res.removed++
    }
    for (const w of plan.update) {
      await armaExec(pool, `UPDATE ${table} SET ${q('SteamID')} = ?, ${q('Gueltig_bis')} = ?${cols.has('updated_by') ? `, ${q('updated_by')} = ${pool.escape(ARMA_PORTAL_ACTOR)}` : ''} WHERE ${q('Portal_Ref')} = ? AND ${q('Klassenname')} = ?`,
        [w.steamId, w.until, shopArmaRef(w.itemId), w.className])
      await db.update(s.shopArmaItem).set({ steamId: w.steamId, until: w.until, syncedAt: now }).where(and(eq(s.shopArmaItem.itemId, w.itemId), eq(s.shopArmaItem.className, w.className)))
      res.updated++
    }
    for (const w of plan.insert) {
      const pools = w.scopeClasses.split(',').map(x => x.trim()).filter(isArsenalName)
      const scope = w.scope === 'alle' || !pools.length ? 'alle' : w.scope
      // Gibt es die Zeile schon (Spiegel verloren), nicht doppelt anlegen
      await armaExec(pool, `DELETE FROM ${table} WHERE ${q('Portal_Ref')} = ? AND ${q('Klassenname')} = ?`, [shopArmaRef(w.itemId), w.className])
      const by = ['created_by', 'updated_by'].filter(c => cols.has(c))
      await armaExec(pool, `INSERT INTO ${table} (SteamID, Spieler, Bezeichnung, Klassenname, Alle, Nur_Waffenklassen, Ausser_Waffenklassen, Immer_erlaubt, Gueltig_bis, Herkunft, Portal_Ref${by.map(c => `, ${c}`).join('')}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Shop', ?${by.map(() => ', ?').join('')})`,
        [w.steamId, w.spieler, w.name, w.className, scope === 'alle' ? 1 : 0, scope === 'nur' ? pools.join(',') : null, scope === 'ausser' ? pools.join(',') : null, w.alwaysAllowed ? 1 : 0, w.until, shopArmaRef(w.itemId), ...by.map(() => ARMA_PORTAL_ACTOR)])
      await db.insert(s.shopArmaItem).values({ itemId: w.itemId, className: w.className, steamId: w.steamId, until: w.until, syncedAt: now })
        .onDuplicateKeyUpdate({ set: { steamId: w.steamId, until: w.until, syncedAt: now } })
      res.inserted++
    }
  }
  catch (e) {
    const failures = state.failures + 1
    await saveState(db, { ...state, failures, nextTryAt: new Date(now.getTime() + armaRetryDelayMs(failures)).toISOString(), lastError: armaErrorText(e) })
    throw new Error(armaErrorText(e), { cause: e })
  }
  await saveState(db, { failures: 0, nextTryAt: null, lastError: null, lastOkAt: now.toISOString() })
  return res
}
