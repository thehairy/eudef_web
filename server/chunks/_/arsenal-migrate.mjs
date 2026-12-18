import { F as ServiceError, aN as saveArsenalSettings, L as auditLog, aw as inspectArma, aW as armaListsReady, aX as legacyTables, ap as exec, ao as q, aj as armaErrorText, aB as loadArsenalSettings, aL as featureEnabled, ax as runArmaSetup, aH as arsenalListTable, aY as legacyCopySql, aF as ARSENAL_LIST_KINDS, aG as ARSENAL_LISTS, av as armaSetupPlan, an as rowsOf, aZ as compareLegacy } from '../nitro/nitro.mjs';
import { r as requirePool } from './arsenal-admin.mjs';

async function arsenalListsAllowed(db, viewer, settings) {
  if ((await loadArsenalSettings(db)).structure === "v2") return true;
  return featureEnabled(db, "arsenal.tables", viewer);
}
async function requireArsenalLists(db, viewer) {
  if (!await arsenalListsAllowed(db, viewer)) throw new ServiceError("Die neue Arsenal-Struktur ist noch nicht freigegeben (Feature-Schalter \u201Earsenal.tables\u201C).", 403);
}
const MISSING_SHOWN = 20;
async function compareAll(pool, prefix, info) {
  const ready = armaListsReady(info, prefix);
  const target = q(arsenalListTable(prefix, "weapons"));
  const out = [];
  for (const t of legacyTables(prefix)) {
    const old = info.get(t.table);
    if (!old || !old.columns.some((c2) => c2.name === "Klassenname")) {
      out.push({ ...t, exists: !!old, rows: 0, distinct: 0, target: 0, missingCount: 0, missing: [] });
      continue;
    }
    const oldNames = (await rowsOf(pool, `SELECT ${q("Klassenname")} AS n FROM ${q(t.table)}`)).map((r) => r.n);
    const newNames = ready ? (await rowsOf(pool, `SELECT ${q("Waffe")} AS n FROM ${target} WHERE ${q("Klasse")} = ?`, [t.klasse])).map((r) => r.n) : [];
    const c = compareLegacy(oldNames, newNames);
    out.push({ ...t, exists: true, rows: c.rows, distinct: c.distinct, target: c.target, missingCount: c.missing.length, missing: c.missing.slice(0, MISSING_SHOWN) });
  }
  return out;
}
async function countRows(pool, table) {
  var _a;
  const [r] = await rowsOf(pool, `SELECT COUNT(*) AS n FROM ${q(table)}`);
  return Number((_a = r == null ? void 0 : r.n) != null ? _a : 0);
}
async function statusOf(pool, settings) {
  const info = await inspectArma(pool, settings.prefix);
  const listsReady = armaListsReady(info, settings.prefix);
  const legacy = await compareAll(pool, settings.prefix, info);
  const tables = [];
  for (const kind of ARSENAL_LIST_KINDS) {
    const table = arsenalListTable(settings.prefix, kind);
    const exists = info.has(table);
    tables.push({ kind, label: ARSENAL_LISTS[kind].label, table, exists, rows: exists ? await countRows(pool, table) : 0 });
  }
  return {
    structure: settings.structure,
    listsReady,
    plan: armaSetupPlan(info, settings.prefix, "v2"),
    tables,
    legacy,
    legacyExists: legacy.some((l) => l.exists),
    complete: listsReady && legacy.every((l) => !l.exists || l.missingCount === 0)
  };
}
const armaFailure = (e) => e instanceof ServiceError ? e : new ServiceError(armaErrorText(e), 502);
async function arsenalMigrationStatus(db, env) {
  const { settings, pool } = await requirePool(db, env);
  try {
    return await statusOf(pool, settings);
  } catch (e) {
    throw armaFailure(e);
  }
}
async function copyLegacyTables(db, actor, pool, settings) {
  var _a, _b;
  const setup = await runArmaSetup(db, actor, pool, { ...settings, structure: "v2" });
  const result = {
    setup: { done: setup.done.length, failed: setup.failed ? { why: setup.failed.why, error: setup.failed.error } : null },
    copied: {},
    switched: settings.structure === "v2",
    status: await statusOf(pool, settings)
  };
  if (setup.failed || !result.status.listsReady) return result;
  const info = await inspectArma(pool, settings.prefix);
  const target = q(arsenalListTable(settings.prefix, "weapons"));
  const newCols = new Set((_b = (_a = info.get(arsenalListTable(settings.prefix, "weapons"))) == null ? void 0 : _a.columns.map((c) => c.name)) != null ? _b : []);
  for (const t of legacyTables(settings.prefix)) {
    const old = info.get(t.table);
    const sql = old && legacyCopySql(settings.prefix, t.key, new Set(old.columns.map((c) => c.name)), newCols);
    if (!sql) continue;
    const count = async () => {
      var _a2, _b2;
      return Number((_b2 = (_a2 = (await rowsOf(pool, `SELECT COUNT(*) AS n FROM ${target} WHERE ${q("Klasse")} = ?`, [t.klasse]))[0]) == null ? void 0 : _a2.n) != null ? _b2 : 0);
    };
    const before = await count();
    await exec(pool, sql);
    result.copied[t.key] = await count() - before;
  }
  result.status = await statusOf(pool, settings);
  return result;
}
async function migrateArsenal(db, env, actor) {
  var _a, _b;
  const { settings, pool } = await requirePool(db, env);
  try {
    const result = await copyLegacyTables(db, actor, pool, settings);
    if (result.status.complete && settings.structure !== "v2") {
      await saveArsenalSettings(db, actor, { structure: "v2" });
      result.status.structure = "v2";
      result.switched = true;
    }
    await db.insert(auditLog).values({
      actorId: actor.id,
      action: "arsenal.migrate",
      entity: "arma",
      entityId: settings.connection,
      data: { copied: result.copied, switched: result.switched, failed: (_b = (_a = result.setup.failed) == null ? void 0 : _a.error) != null ? _b : null, missing: Object.fromEntries(result.status.legacy.filter((l) => l.missingCount).map((l) => [l.key, l.missingCount])) }
    });
    return result;
  } catch (e) {
    throw armaFailure(e);
  }
}
async function setArsenalStructure(db, env, actor, structure) {
  const { settings, pool } = await requirePool(db, env);
  if (settings.structure === structure) return settings;
  let info;
  try {
    info = await inspectArma(pool, settings.prefix);
  } catch (e) {
    throw armaFailure(e);
  }
  if (structure === "v2" && !armaListsReady(info, settings.prefix)) throw new ServiceError("Erst umstellen: Die neuen Tabellen fehlen noch.", 409);
  if (structure === "v1" && legacyTables(settings.prefix).some((t) => !info.has(t.table))) throw new ServiceError("Zur\xFCck geht nicht mehr: Die alten Tabellen sind gel\xF6scht.", 409);
  return saveArsenalSettings(db, actor, { structure });
}
async function dropLegacyWith(db, actor, pool, settings) {
  const status = await statusOf(pool, settings);
  if (!status.complete) throw new ServiceError("In den Waffenklassen fehlen noch Eintr\xE4ge aus den alten Tabellen. Bitte zuerst erneut \xFCbernehmen.", 409);
  const dropped = [];
  for (const t of status.legacy.filter((l) => l.exists)) {
    await exec(pool, `DROP TABLE ${q(t.table)}`);
    dropped.push(t.table);
  }
  await db.insert(auditLog).values({ actorId: actor.id, action: "arsenal.legacy.drop", entity: "arma", entityId: settings.connection, data: { dropped } });
  return { dropped };
}
async function dropLegacyTables(db, env, actor) {
  const { settings, pool } = await requirePool(db, env);
  if (settings.structure !== "v2") throw new ServiceError("Erst auf die neue Struktur umstellen.", 409);
  try {
    return await dropLegacyWith(db, actor, pool, settings);
  } catch (e) {
    throw armaFailure(e);
  }
}

export { arsenalMigrationStatus as a, dropLegacyTables as d, migrateArsenal as m, requireArsenalLists as r, setArsenalStructure as s };
//# sourceMappingURL=arsenal-migrate.mjs.map
