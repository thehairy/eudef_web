import { aB as loadArsenalSettings, aP as WEAPON_POOLS, aC as armaPool, an as rowsOf, ao as q, aH as arsenalListTable, aQ as isArsenalName, aR as shopProduct, aS as shopPurchaseItem, aT as shopRequest, aU as shopGift, ay as arsenalTable, ap as exec } from '../nitro/nitro.mjs';
import { sql, eq } from 'drizzle-orm';

const TTL_MS = 6e4;
let cache = null;
function forgetWeaponClasses() {
  cache = null;
}
async function weaponClassList(db, env, opts = {}) {
  var _a, _b, _c;
  const settings = (_a = opts.settings) != null ? _a : await loadArsenalSettings(db);
  if (settings.structure !== "v2") return { classes: [...WEAPON_POOLS], source: "fixed" };
  const now = (_b = opts.now) != null ? _b : Date.now();
  if (cache && cache.prefix === settings.prefix && now - cache.at < TTL_MS) return { classes: cache.classes, source: "db" };
  try {
    const pool = (_c = opts.pool) != null ? _c : env ? await armaPool(db, env, settings) : null;
    if (!pool) throw new Error("Keine Verbindung zur Arma-DB");
    const rows = await rowsOf(pool, `SELECT DISTINCT ${q("Klasse")} AS k FROM ${q(arsenalListTable(settings.prefix, "weapons"))} WHERE ${q("Klasse")} <> ''`);
    const classes = rows.map((r) => String(r.k)).filter(isArsenalName).sort((a, b) => a.localeCompare(b, "de"));
    cache = { prefix: settings.prefix, at: now, classes };
    return { classes, source: "db" };
  } catch {
    if (cache && cache.prefix === settings.prefix) return { classes: cache.classes, source: "cache" };
    return { classes: [...WEAPON_POOLS], source: "fallback" };
  }
}
async function weaponClassNames(db, env) {
  return (await weaponClassList(db, env)).classes;
}
const lower = (v) => v.toLowerCase();
const splitList = (v) => String(v != null ? v : "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
const hasClass = (v, klasse) => splitList(v).some((x) => lower(x) === lower(klasse));
function renameInList(v, from, to) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const x of splitList(v).map((x2) => lower(x2) === lower(from) ? to : x2)) {
    if (seen.has(lower(x))) continue;
    seen.add(lower(x));
    out.push(x);
  }
  return out.join(",");
}
const SHOP_TABLES = [
  { key: "products", table: shopProduct },
  { key: "items", table: shopPurchaseItem },
  { key: "requests", table: shopRequest },
  { key: "gifts", table: shopGift }
];
async function shopRefs(db, klasse) {
  const out = [];
  for (const t of SHOP_TABLES) {
    const rows = await db.select({ id: t.table.id, scopeClasses: t.table.scopeClasses }).from(t.table).where(sql`FIND_IN_SET(${klasse}, REPLACE(${t.table.scopeClasses}, ' ', '')) > 0`);
    out.push({ key: t.key, ids: rows.filter((r) => hasClass(r.scopeClasses, klasse)) });
  }
  return out;
}
async function playerRefs(pool, settings, klasse) {
  const table = arsenalTable(settings.prefix, "Spieler");
  const cols = new Set((await rowsOf(pool, "SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [table])).map((r) => r.c));
  if (!cols.has("Nur_Waffenklassen") || !cols.has("Ausser_Waffenklassen")) return null;
  const pattern = `%${klasse.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
  const rows = await rowsOf(
    pool,
    `SELECT id, ${q("Nur_Waffenklassen")} AS nur, ${q("Ausser_Waffenklassen")} AS ausser FROM ${q(table)} WHERE ${q("Nur_Waffenklassen")} LIKE ? OR ${q("Ausser_Waffenklassen")} LIKE ?`,
    [pattern, pattern]
  );
  return { table, hasUpdatedBy: cols.has("updated_by"), rows: rows.filter((r) => hasClass(r.nur, klasse) || hasClass(r.ausser, klasse)) };
}
async function weaponClassUsage(db, pool, settings, klasse) {
  const shop = await shopRefs(db, klasse);
  const count = (k) => shop.find((x) => x.key === k).ids.length;
  const players = await playerRefs(pool, settings, klasse).catch(() => null);
  return { products: count("products"), items: count("items"), requests: count("requests"), gifts: count("gifts"), players: players ? players.rows.length : null };
}
async function renameWeaponClassRefs(db, pool, settings, from, to, by) {
  var _a;
  const shop = await shopRefs(db, from);
  for (const t of shop) {
    const table = SHOP_TABLES.find((x) => x.key === t.key).table;
    for (const r of t.ids) await db.update(table).set({ scopeClasses: renameInList(r.scopeClasses, from, to) }).where(eq(table.id, r.id));
  }
  const players = await playerRefs(pool, settings, from);
  for (const r of (_a = players == null ? void 0 : players.rows) != null ? _a : []) {
    await exec(pool, `UPDATE ${q(players.table)} SET ${q("Nur_Waffenklassen")} = ?, ${q("Ausser_Waffenklassen")} = ?${players.hasUpdatedBy ? `, ${q("updated_by")} = ${pool.escape(by)}` : ""} WHERE id = ?`, [
      hasClass(r.nur, from) ? renameInList(r.nur, from, to) : r.nur,
      hasClass(r.ausser, from) ? renameInList(r.ausser, from, to) : r.ausser,
      r.id
    ]);
  }
  forgetWeaponClasses();
  const n = (k) => shop.find((x) => x.key === k).ids.length;
  return { products: n("products"), items: n("items"), requests: n("requests"), gifts: n("gifts"), players: players ? players.rows.length : null };
}

export { weaponClassUsage as a, weaponClassNames as b, forgetWeaponClasses as f, renameWeaponClassRefs as r, weaponClassList as w };
//# sourceMappingURL=weapon-classes.mjs.map
