import { aB as loadArsenalSettings, aC as armaPool, F as ServiceError, aD as loadSyncState, aE as pendingArmaActions, K as externalIdentity, am as member, aw as inspectArma, aF as ARSENAL_LIST_KINDS, aG as ARSENAL_LISTS, aH as arsenalListTable, ae as ARSENAL_CLASSES, ay as arsenalTable, aq as arsenalUserTable, aI as armaSyncReady, av as armaSetupPlan, aj as armaErrorText, aJ as rankNumberTable, aK as listConnections, aL as featureEnabled, aM as rank, aN as saveArsenalSettings, ax as runArmaSetup, aO as runArmaSync, L as auditLog } from '../nitro/nitro.mjs';
import { count, eq, inArray } from 'drizzle-orm';

const ACTION_LABEL = { write: "Rang schreiben", reset: "auf 0 setzen", move: "Spieler-Items umziehen", purge: "Zeilen l\xF6schen (Akte gel\xF6scht)" };
async function arsenalOverview(db, env, viewer) {
  var _a;
  const settings = await loadArsenalSettings(db);
  const state = await loadSyncState(db);
  const pending = await pendingArmaActions(db, settings);
  const [linked] = await db.select({ n: count() }).from(externalIdentity).where(eq(externalIdentity.provider, "steam"));
  const ids = [.../* @__PURE__ */ new Set([...pending.map((a) => a.memberId), ...Object.keys(state.memberErrors).map(Number)])];
  const names = new Map(ids.length ? (await db.select({ id: member.id, c: member.callsign }).from(member).where(inArray(member.id, ids))).map((r) => [r.id, r.c]) : []);
  const who = (id) => {
    var _a2;
    return (_a2 = names.get(id)) != null ? _a2 : `gel\xF6schte Akte #${id}`;
  };
  let connection = { state: "missing" };
  const pool = await armaPool(db, env, settings);
  if (pool) {
    try {
      const info = await inspectArma(pool, settings.prefix);
      const lists = settings.structure === "v2" ? ARSENAL_LIST_KINDS.map((k) => ({ table: arsenalListTable(settings.prefix, k), label: ARSENAL_LISTS[k].label })) : ARSENAL_CLASSES.map((c) => ({ table: arsenalTable(settings.prefix, c.key), label: c.label }));
      const tables = [
        ...lists,
        { table: arsenalTable(settings.prefix, "Spieler"), label: "Spieler-Items" },
        { table: arsenalUserTable(settings.prefix), label: "Nutzer" }
      ].map((t) => ({ ...t, exists: info.has(t.table) }));
      connection = { state: "ok", plan: armaSetupPlan(info, settings.prefix, settings.structure), ready: armaSyncReady(info, settings.prefix), tables };
    } catch (e) {
      connection = { state: "error", error: armaErrorText(e) };
    }
  }
  return {
    canEdit: viewer.canEdit,
    isSuperuser: viewer.isSuperuser,
    settings: { connection: settings.connection, prefix: settings.prefix, syncEnabled: settings.syncEnabled, stageNames: settings.stageNames, structure: settings.structure },
    /** Neue Struktur sichtbar: umgestellt (alle) oder Feature-Schalter arsenal.tables (vor der Umstellung) */
    lists: settings.structure === "v2" || await featureEnabled(db, "arsenal.tables", { id: viewer.id, isSuperuser: viewer.isSuperuser }),
    connections: viewer.isSuperuser ? (await listConnections(db)).filter((c) => c.key !== "portal") : [],
    db: connection,
    sync: {
      linked: Number((_a = linked == null ? void 0 : linked.n) != null ? _a : 0),
      lastOkAt: state.lastOkAt,
      lastRunAt: state.lastRunAt,
      lastError: state.lastError,
      lastErrorAt: state.lastErrorAt,
      nextTryAt: state.nextTryAt,
      failures: state.failures,
      lastReconcile: state.lastReconcile,
      pending: pending.slice(0, 50).map((a) => ({ kind: a.kind, label: ACTION_LABEL[a.kind], member: who(a.memberId) })),
      pendingTotal: pending.length,
      errors: Object.entries(state.memberErrors).map(([id, e]) => ({ member: who(Number(id)), error: e.error, at: e.at, nextTryAt: e.nextTryAt }))
    },
    ranks: await rankNumberTable(db, settings)
  };
}
async function requirePool(db, env) {
  const settings = await loadArsenalSettings(db);
  const pool = await armaPool(db, env, settings);
  if (!pool) throw new ServiceError(`Die Verbindung \u201E${settings.connection}\u201C ist nicht eingerichtet (Entwicklerportal \u203A Datenbank \u203A Verbindungen).`, 409);
  return { settings, pool };
}
async function setupArsenalTables(db, env, actor) {
  const { settings, pool } = await requirePool(db, env);
  try {
    return await runArmaSetup(db, actor, pool, settings);
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    throw new ServiceError(armaErrorText(e), 502);
  }
}
async function updateArsenalSettings(db, env, actor, input) {
  const { ranks, ...rest } = input;
  const patch = { ...rest };
  if (ranks == null ? void 0 : ranks.length) {
    const rows = await db.select({ id: rank.id, name: rank.name, abbr: rank.abbr }).from(rank).where(inArray(rank.id, ranks.map((r) => r.id)));
    const byId = new Map(rows.map((r) => [r.id, r]));
    patch.rankNumbers = {};
    for (const r of ranks) {
      const rank = byId.get(r.id);
      if (!rank) throw new ServiceError("Diesen Rang gibt es nicht mehr. Bitte die Seite neu laden.", 400);
      patch.rankNumbers[rank.abbr.trim() || rank.name.trim()] = r.number;
    }
  }
  if (patch.syncEnabled) {
    const settings = { ...await loadArsenalSettings(db), ...patch.connection ? { connection: patch.connection } : {}, ...patch.prefix ? { prefix: patch.prefix } : {} };
    const pool = await armaPool(db, env, settings);
    if (!pool) throw new ServiceError(`Die Verbindung \u201E${settings.connection}\u201C ist nicht eingerichtet.`, 409);
    const ready = await inspectArma(pool, settings.prefix).then(
      (info) => armaSyncReady(info, settings.prefix),
      (e) => {
        throw new ServiceError(armaErrorText(e), 502);
      }
    );
    if (!ready) throw new ServiceError("Erst \u201ETabellen einrichten\u201C: In der Nutzertabelle fehlen Rang_Zahl oder die Spieler-Items.", 409);
  }
  return saveArsenalSettings(db, actor, patch);
}
async function syncArsenalNow(db, env, actor, now = /* @__PURE__ */ new Date()) {
  try {
    const res = await runArmaSync(db, env, now, { force: true });
    await db.insert(auditLog).values({ actorId: actor.id, action: "arsenal.sync", entity: "arma", entityId: null, data: { ...res } });
    return res;
  } catch (e) {
    throw new ServiceError(e instanceof Error ? e.message : String(e), 502);
  }
}

export { arsenalOverview as a, syncArsenalNow as b, requirePool as r, setupArsenalTables as s, updateArsenalSettings as u };
//# sourceMappingURL=arsenal-admin.mjs.map
