import { F as ServiceError, aH as arsenalListTable, aQ as isArsenalName, a_ as ARSENAL_NAME_MAX, V as setting, aj as armaErrorText, L as auditLog, a$ as armaUpdatedBySet, ap as exec, ao as q, an as rowsOf, aG as ARSENAL_LISTS, b0 as ARSENAL_ROLE_NOTE_MAX, b1 as effectiveRoleArsenal, aB as loadArsenalSettings, aM as rank, am as member, K as externalIdentity, b2 as loadMaster, b3 as rankNumberOf, al as ARSENAL_MAX_STAGE, b4 as loadUnlockCodes, b5 as arsenalStageFor, b6 as ARSENAL_ROLES_KEY, b7 as role, b8 as cleanClassList, b9 as arsenalRolesValue, ba as arsenalRolesFrom, bb as area, aC as armaPool, aq as arsenalUserTable, ar as armaUserColumns, au as ARSENAL_CUSTOM_RANK_COLUMN, bc as renameArsenalRoleClass, bd as arsenalSameProblem, be as isArsenalListKind, ak as ARMA_CLASSNAME, az as isArmaStampColumn, aA as isNocoDbColumn } from '../nitro/nitro.mjs';
import { r as requirePool } from './arsenal-admin.mjs';
import { r as requireArsenalLists } from './arsenal-migrate.mjs';
import { r as renameWeaponClassRefs, f as forgetWeaponClasses } from './weapon-classes.mjs';
import { eq, and } from 'drizzle-orm';

const LOADOUTS_SETTING_KEY = "arsenal.loadouts";
const NOTE_MAX = 200;
const lower$1 = (v) => v.toLowerCase();
async function arma$1(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    throw new ServiceError(armaErrorText(e), 502);
  }
}
function checkName$1(n) {
  if (!isArsenalName(n)) throw new ServiceError(`\u201E${n}\u201C ist kein g\xFCltiger Arsenal-Name (Buchstaben, Ziffern, _; h\xF6chstens ${ARSENAL_NAME_MAX}).`, 400);
}
async function loadLoadoutList(db) {
  var _a;
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, LOADOUTS_SETTING_KEY));
  const list = (_a = row == null ? void 0 : row.value) == null ? void 0 : _a.list;
  if (!Array.isArray(list)) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const e of list) {
    if (!isArsenalName(e == null ? void 0 : e.name) || seen.has(lower$1(e.name))) continue;
    seen.add(lower$1(e.name));
    out.push({ name: e.name, note: typeof e.note === "string" ? e.note.slice(0, NOTE_MAX) : "" });
  }
  return out;
}
async function saveLoadoutList(db, actor, list) {
  const value = { list: [...list].sort((a, b) => a.name.localeCompare(b.name)) };
  await db.insert(setting).values({ key: LOADOUTS_SETTING_KEY, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } });
}
async function audit$2(db, actor, action, table, data) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "arma", entityId: table.slice(0, 64), data });
}
async function arsenalRows(ctx, where = "", params = []) {
  const t = q(arsenalListTable(ctx.settings.prefix, "loadouts"));
  const rows = await rowsOf(ctx.pool, `SELECT id, Typ, Zuordnung FROM ${t} ${where}`, params);
  return rows.map((r) => {
    var _a;
    return { id: Number(r.id), typ: String((_a = r.Typ) != null ? _a : ""), zuordnung: splitZuordnung(r.Zuordnung), raw: r.Zuordnung };
  });
}
async function loadoutOverview(db, ctx) {
  const list = await loadLoadoutList(db);
  return arma$1(async () => {
    var _a, _b, _c;
    const rows = await arsenalRows(ctx);
    const names = /* @__PURE__ */ new Map();
    for (const e of list) names.set(lower$1(e.name), { ...e, listed: true, count: 0 });
    const types = /* @__PURE__ */ new Map();
    let unassigned = 0;
    for (const r of rows) {
      const ty = (_a = types.get(r.typ)) != null ? _a : { name: r.typ, total: 0, counts: {} };
      ty.total++;
      if (!r.zuordnung.length) unassigned++;
      for (const z2 of r.zuordnung) {
        const e = (_b = names.get(lower$1(z2))) != null ? _b : { name: z2, note: "", listed: false, count: 0 };
        e.count++;
        names.set(lower$1(z2), e);
        ty.counts[e.name] = ((_c = ty.counts[e.name]) != null ? _c : 0) + 1;
      }
      types.set(r.typ, ty);
    }
    return {
      loadouts: [...names.values()].sort((a, b) => a.name.localeCompare(b.name)),
      types: [...types.values()].sort((a, b) => a.name.localeCompare(b.name)),
      unassigned,
      total: rows.length
    };
  });
}
async function saveLoadout(db, actor, name, note) {
  checkName$1(name);
  const list = await loadLoadoutList(db);
  const hit = list.find((e) => lower$1(e.name) === lower$1(name));
  if (hit) hit.note = note.trim().slice(0, NOTE_MAX);
  else list.push({ name, note: note.trim().slice(0, NOTE_MAX) });
  await saveLoadoutList(db, actor, list);
  await audit$2(db, actor, hit ? "arsenal.loadout.note" : "arsenal.loadout.add", LOADOUTS_SETTING_KEY, { name, note });
  return { name };
}
async function addLoadoutNames(db, actor, names, note) {
  for (const n of names) checkName$1(n);
  const list = await loadLoadoutList(db);
  const known = new Set(list.map((e) => lower$1(e.name)));
  const added = [];
  for (const n of names) {
    if (known.has(lower$1(n))) continue;
    known.add(lower$1(n));
    list.push({ name: n, note: note.trim().slice(0, NOTE_MAX) });
    added.push(n);
  }
  if (added.length) {
    await saveLoadoutList(db, actor, list);
    await audit$2(db, actor, "arsenal.loadout.add", LOADOUTS_SETTING_KEY, { names: added, note });
  }
  return added;
}
async function changeLoadout(db, ctx, actor, name, op) {
  var _a;
  checkName$1(name);
  if (op.action !== "delete") {
    checkName$1(op.to);
    if (lower$1(op.to) === lower$1(name) && op.action === "copy") throw new ServiceError("Die Kopie braucht einen anderen Namen.", 400);
  }
  const list = await loadLoadoutList(db);
  const table = arsenalListTable(ctx.settings.prefix, "loadouts");
  const changed = await arma$1(async () => {
    const rows = (await arsenalRows(ctx)).filter((r) => r.zuordnung.some((z2) => lower$1(z2) === lower$1(name)));
    if (op.action !== "delete" && lower$1(op.to) !== lower$1(name) && (list.some((e) => lower$1(e.name) === lower$1(op.to)) || (await arsenalRows(ctx)).some((r) => r.zuordnung.some((z2) => lower$1(z2) === lower$1(op.to))))) {
      throw new ServiceError(`${op.to} gibt es schon.`, 409);
    }
    const by = await armaUpdatedBySet(ctx.pool, table, actor.callsign);
    let n = 0;
    for (const r of rows) {
      const next2 = op.action === "delete" ? r.zuordnung.filter((z2) => lower$1(z2) !== lower$1(name)) : op.action === "rename" ? r.zuordnung.map((z2) => lower$1(z2) === lower$1(name) ? op.to : z2) : [...r.zuordnung, op.to];
      await exec(ctx.pool, `UPDATE ${q(table)} SET Zuordnung = ?${by} WHERE id = ?`, [next2.length ? next2.join(",") : null, r.id]);
      n++;
    }
    return n;
  });
  const hit = list.find((e) => lower$1(e.name) === lower$1(name));
  const next = list.filter((e) => op.action === "copy" || lower$1(e.name) !== lower$1(name));
  if (op.action !== "delete") next.push({ name: op.to, note: (_a = hit == null ? void 0 : hit.note) != null ? _a : "" });
  await saveLoadoutList(db, actor, next);
  if (op.action === "rename") await renameArsenalRoleRefs(db, actor, "arsenals", name, op.to);
  await audit$2(db, actor, `arsenal.loadout.${op.action}`, table, { name, ...op, rows: changed });
  return { changed };
}
async function setTypeLoadout(db, ctx, actor, typ, loadout, on) {
  checkName$1(loadout);
  const table = arsenalListTable(ctx.settings.prefix, "loadouts");
  const changed = await arma$1(async () => {
    const rows = await arsenalRows(ctx, "WHERE Typ = ?", [typ]);
    const by = await armaUpdatedBySet(ctx.pool, table, actor.callsign);
    let n = 0;
    for (const r of rows) {
      const has = r.zuordnung.some((z2) => lower$1(z2) === lower$1(loadout));
      if (has === on) continue;
      const next = on ? [...r.zuordnung, loadout] : r.zuordnung.filter((z2) => lower$1(z2) !== lower$1(loadout));
      await exec(ctx.pool, `UPDATE ${q(table)} SET Zuordnung = ?${by} WHERE id = ?`, [next.length ? next.join(",") : null, r.id]);
      n++;
    }
    return n;
  });
  await audit$2(db, actor, on ? "arsenal.loadout.type.add" : "arsenal.loadout.type.remove", table, { typ, loadout, rows: changed });
  return { changed };
}
const like$1 = (v) => `%${v.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
async function whereIs(ctx, term) {
  const t = term.trim();
  if (t.length < 2) return { hits: [], more: false };
  return arma$1(async () => {
    var _a, _b, _c;
    const hits = [];
    let more = false;
    for (const kind of ["weapons", "items", "loadouts"]) {
      const def = ARSENAL_LISTS[kind];
      const table = q(arsenalListTable(ctx.settings.prefix, kind));
      const extra = kind === "weapons" ? ", Stufe" : kind === "loadouts" ? ", Zuordnung" : "";
      const rows = await rowsOf(
        ctx.pool,
        `SELECT id, ${q(def.group)} AS g, ${q(def.name)} AS n, Beschreibung${extra} FROM ${table} WHERE ${q(def.name)} LIKE ? OR Beschreibung LIKE ? ORDER BY ${q(def.name)} = ? DESC, ${q(def.name)}, ${q(def.group)} LIMIT 51`,
        [like$1(t), like$1(t), t]
      );
      if (rows.length > 50) more = true;
      for (const r of rows.slice(0, 50)) {
        hits.push({
          kind,
          id: Number(r.id),
          name: String((_a = r.n) != null ? _a : ""),
          group: String((_b = r.g) != null ? _b : ""),
          stufe: kind === "weapons" ? Number((_c = r.Stufe) != null ? _c : 0) : null,
          zuordnung: kind === "loadouts" ? splitZuordnung(r.Zuordnung) : null,
          beschreibung: r.Beschreibung === null || r.Beschreibung === void 0 ? null : String(r.Beschreibung)
        });
      }
    }
    return { hits, more };
  });
}

async function loadArsenalRoles(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, ARSENAL_ROLES_KEY));
  return arsenalRolesFrom(row == null ? void 0 : row.value);
}
async function updateRoles(db, actor, fn) {
  return db.transaction(async (tx) => {
    await tx.insert(setting).values({ key: ARSENAL_ROLES_KEY, value: arsenalRolesValue(arsenalRolesFrom(null)), updatedById: actor.id }).onDuplicateKeyUpdate({ set: { key: ARSENAL_ROLES_KEY } });
    const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, ARSENAL_ROLES_KEY)).for("update");
    const { setting: setting$1, result } = fn(arsenalRolesFrom(row == null ? void 0 : row.value));
    await tx.update(setting).set({ value: arsenalRolesValue(setting$1), updatedById: actor.id }).where(eq(setting.key, ARSENAL_ROLES_KEY));
    return result;
  });
}
async function audit$1(db, actor, action, data) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "arma", entityId: ARSENAL_ROLES_KEY, data });
}
function checkList(label, v) {
  const bad = v.find((n) => !isArsenalName(n));
  if (bad !== void 0) throw new ServiceError(`${label}: \u201E${bad}\u201C ist kein g\xFCltiger Name (Buchstaben, Ziffern, _).`, 400);
  return cleanClassList(v);
}
async function roleRows(db) {
  return db.select({ id: role.id, name: role.name, hint: role.hint, areaId: role.areaId, disabled: role.disabled, sort: role.sort }).from(role).orderBy(role.sort, role.name);
}
async function areaRows(db) {
  return db.select({ id: area.id, code: area.code, name: area.name, color: area.color }).from(area).orderBy(area.sort);
}
const TTL_MS = 6e4;
let contentCache = null;
function forgetArsenalContent() {
  contentCache = null;
}
async function classContent(pool, settings, now = Date.now()) {
  var _a, _b, _c, _d, _e, _f;
  if (contentCache && contentCache.prefix === settings.prefix && now - contentCache.at < TTL_MS) return contentCache.data;
  const w = await rowsOf(
    pool,
    `SELECT ${q("Klasse")} AS k, ${q("Waffe")} AS n, ${q("Beschreibung")} AS b, ${q("Stufe")} AS st FROM ${q(arsenalListTable(settings.prefix, "weapons"))} ORDER BY ${q("Klasse")}, ${q("Stufe")}, ${q("Waffe")}`
  );
  const i = await rowsOf(
    pool,
    `SELECT ${q("Klasse")} AS k, ${q("Item")} AS n, ${q("Beschreibung")} AS b FROM ${q(arsenalListTable(settings.prefix, "items"))} ORDER BY ${q("Klasse")}, ${q("Item")}`
  );
  const data = { weapons: {}, items: {} };
  for (const r of w) ((_c = (_a = data.weapons)[_b = String(r.k)]) != null ? _c : _a[_b] = []).push({ name: String(r.n), label: r.b ? String(r.b) : null, stage: arsenalStageFor(Number(r.st)) });
  for (const r of i) ((_f = (_d = data.items)[_e = String(r.k)]) != null ? _f : _d[_e] = []).push({ name: String(r.n), label: r.b ? String(r.b) : null });
  contentCache = { prefix: settings.prefix, at: now, data };
  return data;
}
async function contentOrReason(db, env, settings, given) {
  if (settings.structure !== "v2") return { content: null, reason: "Die Arma-DB ist noch nicht auf die neue Struktur umgestellt.", pool: null };
  const pool = given !== void 0 ? given : env ? await armaPool(db, env, settings) : null;
  if (!pool) return { content: null, reason: "Die Verbindung zur Arma-DB ist nicht eingerichtet.", pool: null };
  try {
    return { content: await classContent(pool, settings), reason: null, pool };
  } catch (e) {
    return { content: null, reason: armaErrorText(e), pool };
  }
}
async function arsenalRolesAdmin(db, env, opts = {}) {
  var _a, _b, _c;
  const settings = (_b = (_a = opts.ctx) == null ? void 0 : _a.settings) != null ? _b : await loadArsenalSettings(db);
  const [roles, areas, setting, loadouts, { content, reason }] = await Promise.all([
    roleRows(db),
    areaRows(db),
    loadArsenalRoles(db),
    loadLoadoutList(db),
    contentOrReason(db, env, settings, (_c = opts.ctx) == null ? void 0 : _c.pool)
  ]);
  const ids = new Set(roles.map((r) => r.id));
  return {
    roles: roles.map((r) => ({ id: r.id, name: r.name, hint: r.hint, areaId: r.areaId, disabled: r.disabled })),
    areas,
    all: setting.all,
    map: Object.fromEntries(Object.entries(setting.roles).filter(([k]) => ids.has(Number(k)))),
    classes: content ? {
      weapons: Object.entries(content.weapons).map(([name, list]) => ({ name, count: list.length })),
      items: Object.entries(content.items).map(([name, list]) => ({ name, count: list.length }))
    } : null,
    arsenals: loadouts.map((l) => l.name),
    reason
  };
}
async function saveArsenalRole(db, actor, roleId, input) {
  var _a;
  const roles = await roleRows(db);
  const role = roles.find((r) => r.id === roleId);
  if (!role) throw new ServiceError("Diese Rolle gibt es nicht.", 404);
  const name = (id) => {
    var _a2, _b;
    return (_b = (_a2 = roles.find((r) => r.id === id)) == null ? void 0 : _a2.name) != null ? _b : `Rolle #${id}`;
  };
  if (input.same !== null && !roles.some((r) => r.id === input.same)) throw new ServiceError("Die Rolle bei \u201EGleich wie\u201C gibt es nicht.", 400);
  const note = input.note.trim();
  if (note.length > ARSENAL_ROLE_NOTE_MAX) throw new ServiceError(`Der Hinweis darf h\xF6chstens ${ARSENAL_ROLE_NOTE_MAX} Zeichen haben.`, 400);
  const entry = { weapons: checkList("Waffenklassen", input.weapons), items: checkList("Itemklassen", input.items), same: input.same, note };
  const before = await updateRoles(db, actor, (st) => {
    var _a2, _b, _c;
    const problem = arsenalSameProblem(st, roleId, entry.same);
    if ((problem == null ? void 0 : problem.kind) === "self") throw new ServiceError("Eine Rolle kann nicht \u201Egleich wie\u201C sie selbst sein.", 400);
    if ((problem == null ? void 0 : problem.kind) === "chain") throw new ServiceError(`${name(entry.same)} \xFCbernimmt selbst von ${name(problem.via)}. \u201EGleich wie\u201C geht nur eine Ebene tief.`, 409);
    if ((problem == null ? void 0 : problem.kind) === "heirs") throw new ServiceError(`${problem.heirs.map(name).join(", ")} ${problem.heirs.length === 1 ? "\xFCbernimmt" : "\xFCbernehmen"} von ${role.name}. \u201EGleich wie\u201C geht nur eine Ebene tief.`, 409);
    const old = (_a2 = st.roles[roleId]) != null ? _a2 : null;
    const next = entry.same !== null ? { ...entry, weapons: (_b = old == null ? void 0 : old.weapons) != null ? _b : [], items: (_c = old == null ? void 0 : old.items) != null ? _c : [] } : entry;
    return { setting: { ...st, roles: { ...st.roles, [roleId]: next } }, result: old };
  });
  await audit$1(db, actor, "arsenal.role.save", { roleId, role: role.name, before, after: entry });
  const after = await loadArsenalRoles(db);
  return { roleId, entry: (_a = after.roles[roleId]) != null ? _a : { weapons: [], items: [], same: null, note: "" }, effective: effectiveRoleArsenal(after, roleId) };
}
async function saveArsenalRolesAll(db, actor, input) {
  const all = { weapons: checkList("Waffenklassen", input.weapons), items: checkList("Itemklassen", input.items), arsenals: checkList("Arsenale", input.arsenals) };
  const before = await updateRoles(db, actor, (st) => ({ setting: { ...st, all }, result: st.all }));
  await audit$1(db, actor, "arsenal.role.all", { before, after: all });
  return { all };
}
async function renameArsenalRoleRefs(db, actor, kind, from, to) {
  forgetArsenalContent();
  const [row] = await db.select({ key: setting.key }).from(setting).where(eq(setting.key, ARSENAL_ROLES_KEY));
  if (!row) return 0;
  const changed = await updateRoles(db, actor, (st) => {
    const r = renameArsenalRoleClass(st, kind, from, to);
    return { setting: r.setting, result: r.changed };
  });
  if (changed) await audit$1(db, actor, "arsenal.role.rename", { kind, from, to, lists: changed });
  return changed;
}
async function armaCustomRank(pool, settings, steamId) {
  const table = arsenalUserTable(settings.prefix);
  const info = await armaUserColumns(pool, table);
  if (!(info == null ? void 0 : info.names.includes("SteamID")) || !info.names.includes("Rang_Zahl")) return null;
  const C = q(ARSENAL_CUSTOM_RANK_COLUMN);
  if (info.customKind === "flag") {
    const [r] = await rowsOf(pool, `SELECT ${q("Rang_Zahl")} AS z FROM ${q(table)} WHERE ${q("SteamID")} = ? AND ${C} <> 0 LIMIT 1`, [steamId]);
    return (r == null ? void 0 : r.z) == null ? null : Number(r.z);
  }
  if (info.customKind === "number") {
    const [r] = await rowsOf(pool, `SELECT ${C} AS c FROM ${q(table)} WHERE ${q("SteamID")} = ? LIMIT 1`, [steamId]);
    return (r == null ? void 0 : r.c) == null ? null : Number(r.c);
  }
  return null;
}
async function memberArsenal(db, env, memberId, now = /* @__PURE__ */ new Date(), opts = {}) {
  var _a, _b, _c, _d, _e, _f, _g;
  const settings = (_b = (_a = opts.ctx) == null ? void 0 : _a.settings) != null ? _b : await loadArsenalSettings(db);
  const [person] = await db.select({ rankId: member.rankId, rankName: rank.name, rankAbbr: rank.abbr }).from(member).leftJoin(rank, eq(rank.id, member.rankId)).where(eq(member.id, memberId));
  if (!person) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const [steam] = await db.select({ id: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "steam")));
  const [roles, areas, setting, master, { content, reason, pool }] = await Promise.all([
    roleRows(db),
    areaRows(db),
    loadArsenalRoles(db),
    loadMaster(db),
    contentOrReason(db, env, settings, (_c = opts.ctx) == null ? void 0 : _c.pool)
  ]);
  const rank$1 = person.rankName ? { name: person.rankName, abbr: (_d = person.rankAbbr) != null ? _d : "" } : null;
  const portalNumber = (_e = rankNumberOf(rank$1, settings.rankNumbers)) != null ? _e : 0;
  let custom = null;
  if (pool && steam && settings.structure === "v2") {
    try {
      custom = await armaCustomRank(pool, settings, steam.id);
    } catch {
    }
  }
  if (custom === portalNumber) custom = null;
  const effective = custom != null ? custom : portalNumber;
  const top = (await db.select({ name: rank.name, abbr: rank.abbr, sort: rank.sort }).from(rank)).map((r) => ({ name: r.name, sort: r.sort, n: rankNumberOf(r, settings.rankNumbers) })).filter((r) => r.n !== null && r.n >= ARSENAL_MAX_STAGE).sort((a, b) => a.n - b.n || a.sort - b.sort)[0];
  const unlock = await loadUnlockCodes(db, master, [memberId], { at: now });
  const active = roles.filter((r) => !r.disabled);
  const mine = active.map((r) => ({ id: r.id, level: unlock(memberId, r.id) })).filter((r) => r.level === "X" || r.level === "1" || r.level === "2");
  const exists = (id) => active.some((r) => r.id === id);
  return {
    rank: (_f = rank$1 == null ? void 0 : rank$1.name) != null ? _f : null,
    rangZahl: portalNumber,
    custom,
    stage: arsenalStageFor(effective),
    freeFrom: (_g = top == null ? void 0 : top.name) != null ? _g : null,
    stageNames: settings.stageNames,
    steamLinked: !!steam,
    mine,
    areas,
    roles: active.map((r) => {
      const e = effectiveRoleArsenal(setting, r.id, exists);
      return { id: r.id, name: r.name, hint: r.hint, areaId: r.areaId, weapons: e.weapons, items: e.items, from: e.from, note: e.note };
    }),
    all: setting.all,
    content,
    reason
  };
}

const LIST_PAGE_SIZE = 100;
const LIST_BULK_MAX = 2e3;
const TEXT_TYPES = /* @__PURE__ */ new Set(["char", "varchar", "tinytext", "text", "mediumtext", "longtext"]);
const NUM_TYPES = /* @__PURE__ */ new Set(["tinyint", "smallint", "mediumint", "int", "bigint", "decimal", "float", "double"]);
const str = (v) => v === null || v === void 0 ? null : String(v);
const when = (v) => v instanceof Date ? v.toISOString() : str(v);
const like = (v) => `%${v.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
const lower = (v) => v.toLowerCase();
async function arma(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    if (e.code === "ER_DUP_ENTRY") throw new ServiceError("Diesen Eintrag gibt es schon.", 409);
    throw new ServiceError(armaErrorText(e), 502);
  }
}
async function audit(db, actor, action, table, data) {
  forgetWeaponClasses();
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "arma", entityId: table.slice(0, 64), data });
}
function extraOf(columns, known) {
  return columns.filter((c) => !known.has(c.name) && !isArmaStampColumn(c.name) && !isNocoDbColumn(c.name)).map((c) => {
    if (c.dataType === "enum") return { name: c.name, type: "enum", options: [...c.columnType.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replaceAll("''", "'")), nullable: c.nullable };
    return { name: c.name, type: TEXT_TYPES.has(c.dataType) ? "text" : NUM_TYPES.has(c.dataType) ? "number" : "other", nullable: c.nullable };
  });
}
async function specOf(pool, settings, kind) {
  const def = ARSENAL_LISTS[kind];
  const table = arsenalListTable(settings.prefix, kind);
  const rows = await rowsOf(
    pool,
    "SELECT COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
    [table]
  );
  const columns = rows.map((r) => ({ name: r.c, dataType: String(r.d).toLowerCase(), columnType: String(r.ct), nullable: r.n === "YES" }));
  const has = (c) => columns.some((x) => x.name === c);
  if (!has(def.group) || !has(def.name)) throw new ServiceError(`Die Tabelle ${table} ist nicht eingerichtet (Reiter Verbindung & Abgleich \u203A Neue Struktur).`, 409);
  const known = /* @__PURE__ */ new Set(["id", def.group, def.name, "Beschreibung", "Stufe", "Zuordnung"]);
  return {
    kind,
    table,
    group: def.group,
    name: def.name,
    hasStage: kind === "weapons" && has("Stufe"),
    hasZuordnung: kind === "loadouts" && has("Zuordnung"),
    perGroup: kind !== "loadouts",
    columns,
    extra: extraOf(columns, known),
    has
  };
}
const copyColumns = (spec) => spec.columns.map((c) => c.name).filter((c) => c !== "id" && !isArmaStampColumn(c) && !isNocoDbColumn(c));
const byColumns = (spec) => ["created_by", "updated_by"].filter((c) => spec.has(c));
function splitZuordnung(raw) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const part of (raw != null ? raw : "").split(",")) {
    const n = part.trim();
    if (!n || seen.has(lower(n))) continue;
    seen.add(lower(n));
    out.push(n);
  }
  return out;
}
function rowOf(spec, r) {
  var _a, _b, _c, _d;
  return {
    id: Number(r.id),
    group: String((_a = r[spec.group]) != null ? _a : ""),
    name: String((_b = r[spec.name]) != null ? _b : ""),
    beschreibung: str(r.Beschreibung),
    stufe: spec.hasStage ? Number((_c = r.Stufe) != null ? _c : 0) : null,
    zuordnung: spec.hasZuordnung ? splitZuordnung(str(r.Zuordnung)) : null,
    createdBy: str(r.created_by),
    updatedBy: str(r.updated_by),
    updatedAt: when((_d = r.updated_at) != null ? _d : r.created_at),
    extra: Object.fromEntries(spec.extra.map((c) => [c.name, r[c.name] === null || r[c.name] === void 0 ? null : typeof r[c.name] === "number" ? r[c.name] : r[c.name] instanceof Date ? r[c.name].toISOString() : String(r[c.name])])),
    alsoIn: []
  };
}
async function listOverview(ctx, kind) {
  const { settings, pool } = ctx;
  return arma(async () => {
    const spec = await specOf(pool, settings, kind);
    const groups = (await rowsOf(pool, `SELECT ${q(spec.group)} AS g, COUNT(*) AS n FROM ${q(spec.table)} GROUP BY ${q(spec.group)} ORDER BY ${q(spec.group)}`)).map((r) => {
      var _a;
      return { name: String((_a = r.g) != null ? _a : ""), count: Number(r.n) };
    });
    return { kind, table: spec.table, groups, total: groups.reduce((n, g) => n + g.count, 0), hasStage: spec.hasStage, hasZuordnung: spec.hasZuordnung, extra: spec.extra };
  });
}
const LIST_SORTS = ["name", "group", "stage", "updated"];
async function listRows(ctx, kind, query) {
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b, _c, _d, _e;
    const spec = await specOf(pool, settings, kind);
    const t = q(spec.table);
    const conds = [];
    const params = [];
    if ((_a = query.groups) == null ? void 0 : _a.length) {
      conds.push(`${q(spec.group)} IN (?)`);
      params.push(query.groups);
    }
    const term = (_b = query.q) == null ? void 0 : _b.trim();
    if (term) {
      conds.push(`(${q(spec.name)} LIKE ? OR Beschreibung LIKE ?${spec.hasZuordnung ? " OR Zuordnung LIKE ?" : ""})`);
      params.push(like(term), like(term), ...spec.hasZuordnung ? [like(term)] : []);
    }
    if (spec.hasStage && query.stage !== void 0 && query.stage !== null) {
      conds.push("Stufe = ?");
      params.push(query.stage);
    }
    if (query.dup && spec.perGroup) conds.push(`${q(spec.name)} IN (SELECT x.n FROM (SELECT ${q(spec.name)} AS n FROM ${t} GROUP BY ${q(spec.name)} HAVING COUNT(*) > 1) x)`);
    if (spec.hasZuordnung && query.loadout) {
      if (query.loadout === "-") conds.push("(Zuordnung IS NULL OR TRIM(Zuordnung) = '')");
      else {
        conds.push("FIND_IN_SET(?, REPLACE(REPLACE(COALESCE(Zuordnung, ''), ' ', ''), '\\t', '')) > 0");
        params.push(query.loadout);
      }
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const dir = query.desc ? "DESC" : "ASC";
    const by = {
      name: `${q(spec.name)} ${dir}, ${q(spec.group)}`,
      group: `${q(spec.group)} ${dir}, ${spec.hasStage ? "Stufe, " : ""}${q(spec.name)}`,
      stage: spec.hasStage ? `Stufe ${dir}, ${q(spec.group)}, ${q(spec.name)}` : `${q(spec.group)}, ${q(spec.name)}`,
      updated: `COALESCE(updated_at, created_at) ${dir}, ${q(spec.name)}`
    };
    const order = (_d = by[(_c = query.sort) != null ? _c : "group"]) != null ? _d : by.group;
    const page = Math.max(1, Math.floor((_e = query.page) != null ? _e : 1));
    const [{ n } = { n: 0 }] = await rowsOf(pool, `SELECT COUNT(*) AS n FROM ${t} ${where}`, params);
    const found = await rowsOf(pool, `SELECT * FROM ${t} ${where} ORDER BY ${order}, id LIMIT ? OFFSET ?`, [...params, LIST_PAGE_SIZE, (page - 1) * LIST_PAGE_SIZE]);
    const rows = found.map((r) => rowOf(spec, r));
    if (spec.perGroup && rows.length) {
      const hits = await rowsOf(pool, `SELECT ${q(spec.name)} AS n, ${q(spec.group)} AS g FROM ${t} WHERE ${q(spec.name)} IN (?)`, [[...new Set(rows.map((r) => r.name))]]);
      for (const r of rows) r.alsoIn = hits.filter((h) => lower(String(h.n)) === lower(r.name) && String(h.g) !== r.group).map((h) => String(h.g));
    }
    return { kind, rows, total: Number(n), page, pageSize: LIST_PAGE_SIZE, extra: spec.extra, hasStage: spec.hasStage, hasZuordnung: spec.hasZuordnung };
  });
}
function checkGroup(kind, g) {
  if (!isArsenalName(g)) throw new ServiceError(`\u201E${g}\u201C ist kein g\xFCltiger Name f\xFCr ${kind === "loadouts" ? "einen Typ" : "eine Klasse"} (Buchstaben, Ziffern, _; h\xF6chstens 64).`, 400);
}
function checkName(n) {
  if (!ARMA_CLASSNAME.test(n)) throw new ServiceError(`\u201E${n}\u201C ist kein g\xFCltiger Klassenname (Buchstaben, Ziffern, _ . -).`, 400);
}
function checkStage(v) {
  if (v !== void 0 && (!Number.isInteger(v) || v < 0 || v > ARSENAL_MAX_STAGE)) throw new ServiceError("Stufe: ganze Zahl von 0 bis 7.", 400);
}
function checkZuordnung(list) {
  for (const n of list != null ? list : []) if (!isArsenalName(n)) throw new ServiceError(`\u201E${n}\u201C ist kein g\xFCltiger Arsenal-Name (Buchstaben, Ziffern, _; h\xF6chstens 64).`, 400);
}
function extraValues(cols, extra) {
  if (!extra) return [];
  return Object.entries(extra).map(([name, v]) => {
    const col = cols.find((c) => c.name === name);
    if (!col || col.type === "other") throw new ServiceError(`Die Spalte \u201E${name}\u201C l\xE4sst sich hier nicht bearbeiten.`, 400);
    if (v === null || v === "") {
      if (!col.nullable) throw new ServiceError(`Die Spalte \u201E${name}\u201C darf nicht leer sein.`, 400);
      return [name, null];
    }
    if (col.type === "number" && !Number.isFinite(Number(v))) throw new ServiceError(`Die Spalte \u201E${name}\u201C braucht eine Zahl.`, 400);
    if (col.type === "enum" && !col.options.includes(String(v))) throw new ServiceError(`Die Spalte \u201E${name}\u201C erlaubt nur: ${col.options.join(", ")}.`, 400);
    return [name, col.type === "number" ? Number(v) : String(v)];
  });
}
async function takenNames(pool, spec, group, names) {
  if (!names.length) return /* @__PURE__ */ new Set();
  const scope = spec.perGroup ? ` AND ${q(spec.group)} = ?` : "";
  const hits = await rowsOf(pool, `SELECT ${q(spec.name)} AS n FROM ${q(spec.table)} WHERE ${q(spec.name)} IN (?)${scope}`, spec.perGroup ? [names, group] : [names]);
  return new Set(hits.map((h) => lower(String(h.n))));
}
async function addListRows(db, ctx, actor, kind, group, rows) {
  checkGroup(kind, group);
  if (rows.length > LIST_BULK_MAX) throw new ServiceError(`H\xF6chstens ${LIST_BULK_MAX} Zeilen auf einmal.`, 400);
  for (const r of rows) {
    checkName(r.name);
    checkStage(r.stufe);
    checkZuordnung(r.zuordnung);
  }
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b, _c;
    const spec = await specOf(pool, settings, kind);
    const taken = await takenNames(pool, spec, group, rows.map((r) => r.name));
    const added = [];
    const skipped = [];
    for (const r of rows) {
      if (taken.has(lower(r.name))) {
        skipped.push(r.name);
        continue;
      }
      const extra = extraValues(spec.extra, r.extra);
      const cols = [[spec.group, group], [spec.name, r.name]];
      if (spec.has("Beschreibung")) cols.push(["Beschreibung", ((_a = r.beschreibung) == null ? void 0 : _a.trim()) || null]);
      if (spec.hasStage) cols.push(["Stufe", (_b = r.stufe) != null ? _b : 0]);
      if (spec.hasZuordnung) cols.push(["Zuordnung", ((_c = r.zuordnung) == null ? void 0 : _c.length) ? r.zuordnung.join(",") : null]);
      if (spec.has("created_by")) cols.push(["created_by", actor.callsign]);
      if (spec.has("updated_by")) cols.push(["updated_by", actor.callsign]);
      cols.push(...extra);
      await exec(pool, `INSERT INTO ${q(spec.table)} (${cols.map((c) => q(c[0])).join(", ")}) VALUES (?)`, [cols.map((c) => c[1])]);
      taken.add(lower(r.name));
      added.push(r.name);
    }
    if (added.length) await audit(db, actor, "arsenal.list.add", spec.table, { group, added: added.slice(0, 200), count: added.length });
    return { added: added.length, skipped };
  });
}
async function updateListRow(db, ctx, actor, kind, id, patch) {
  if (patch.name !== void 0) checkName(patch.name);
  if (patch.group !== void 0) checkGroup(kind, patch.group);
  checkStage(patch.stufe);
  checkZuordnung(patch.zuordnung);
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    const spec = await specOf(pool, settings, kind);
    const [before] = await rowsOf(pool, `SELECT * FROM ${q(spec.table)} WHERE id = ?`, [id]);
    if (!before) throw new ServiceError("Diese Zeile gibt es nicht mehr. Bitte neu laden.", 404);
    const name = (_b = patch.name) != null ? _b : String((_a = before[spec.name]) != null ? _a : "");
    const group = (_d = patch.group) != null ? _d : String((_c = before[spec.group]) != null ? _c : "");
    const nameChanged = patch.name !== void 0 && lower(patch.name) !== lower(String((_e = before[spec.name]) != null ? _e : ""));
    const groupChanged = patch.group !== void 0 && patch.group !== String((_f = before[spec.group]) != null ? _f : "");
    if (nameChanged || groupChanged && spec.perGroup) {
      const scope = spec.perGroup ? ` AND ${q(spec.group)} = ?` : "";
      const dup = await rowsOf(pool, `SELECT id FROM ${q(spec.table)} WHERE ${q(spec.name)} = ? AND id <> ?${scope}`, spec.perGroup ? [name, id, group] : [name, id]);
      if (dup.length) throw new ServiceError(spec.perGroup ? `\u201E${name}\u201C gibt es in ${group} schon.` : `\u201E${name}\u201C steht schon im Arsenal.`, 409);
    }
    const sets = [];
    if (patch.name !== void 0) sets.push([spec.name, patch.name]);
    if (patch.group !== void 0) sets.push([spec.group, patch.group]);
    if (patch.beschreibung !== void 0 && spec.has("Beschreibung")) sets.push(["Beschreibung", ((_g = patch.beschreibung) == null ? void 0 : _g.trim()) || null]);
    if (patch.stufe !== void 0 && spec.hasStage) sets.push(["Stufe", patch.stufe]);
    if (patch.zuordnung !== void 0 && spec.hasZuordnung) sets.push(["Zuordnung", patch.zuordnung.length ? patch.zuordnung.join(",") : null]);
    sets.push(...extraValues(spec.extra, patch.extra));
    if (!sets.length) return { id };
    if (spec.has("updated_by")) sets.push(["updated_by", actor.callsign]);
    await exec(pool, `UPDATE ${q(spec.table)} SET ${sets.map((x) => `${q(x[0])} = ?`).join(", ")} WHERE id = ?`, [...sets.map((x) => x[1]), id]);
    const changed = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== void 0));
    await audit(db, actor, "arsenal.list.edit", spec.table, { id, name: String((_h = before[spec.name]) != null ? _h : ""), group: String((_i = before[spec.group]) != null ? _i : ""), before: { beschreibung: str(before.Beschreibung), stufe: (_j = before.Stufe) != null ? _j : null, zuordnung: str(before.Zuordnung) }, changed });
    return { id };
  });
}
async function bulkListRows(db, ctx, actor, kind, ids, op) {
  if (!ids.length) return { changed: 0, skipped: [] };
  if (ids.length > LIST_BULK_MAX) throw new ServiceError(`H\xF6chstens ${LIST_BULK_MAX} Zeilen auf einmal.`, 400);
  if (op.action === "stage") checkStage(op.stufe);
  if (op.action === "move" || op.action === "copy") checkGroup(kind, op.group);
  if (op.action === "loadout-add" || op.action === "loadout-remove") checkZuordnung([op.loadout]);
  const { settings, pool } = ctx;
  return arma(async () => {
    const spec = await specOf(pool, settings, kind);
    const t = q(spec.table);
    const rows = await rowsOf(pool, `SELECT * FROM ${t} WHERE id IN (?)`, [ids]);
    const by = spec.has("updated_by") ? `, updated_by = ${pool.escape(actor.callsign)}` : "";
    let changed = 0;
    const skipped = [];
    switch (op.action) {
      case "delete":
        changed = (await exec(pool, `DELETE FROM ${t} WHERE id IN (?)`, [ids])).affectedRows;
        break;
      case "stage":
        if (!spec.hasStage) throw new ServiceError("Diese Tabelle hat keine Stufe.", 400);
        changed = (await exec(pool, `UPDATE ${t} SET Stufe = ?${by} WHERE id IN (?)`, [op.stufe, ids])).affectedRows;
        break;
      case "move":
      case "copy": {
        if (op.action === "copy" && !spec.perGroup) throw new ServiceError("Im Arsenal steht jedes Item nur einmal; kopieren geht hier nicht.", 400);
        const candidates = rows.filter((r) => {
          var _a;
          return String((_a = r[spec.group]) != null ? _a : "") !== op.group;
        });
        const taken = spec.perGroup ? await takenNames(pool, spec, op.group, candidates.map((r) => {
          var _a;
          return String((_a = r[spec.name]) != null ? _a : "");
        })) : /* @__PURE__ */ new Set();
        const ok = candidates.filter((r) => {
          var _a;
          const n = String((_a = r[spec.name]) != null ? _a : "");
          if (taken.has(lower(n))) {
            skipped.push(n);
            return false;
          }
          taken.add(lower(n));
          return true;
        });
        if (!ok.length) break;
        if (op.action === "move") {
          changed = (await exec(pool, `UPDATE ${t} SET ${q(spec.group)} = ?${by} WHERE id IN (?)`, [op.group, ok.map((r) => Number(r.id))])).affectedRows;
          break;
        }
        const copy = copyColumns(spec);
        const stamps = byColumns(spec);
        const cols = [...copy, ...stamps];
        const values = ok.map((r) => [...copy.map((c) => {
          var _a;
          return c === spec.group ? op.group : (_a = r[c]) != null ? _a : null;
        }), ...stamps.map(() => actor.callsign)]);
        changed = (await exec(pool, `INSERT INTO ${t} (${cols.map(q).join(", ")}) VALUES ?`, [values])).affectedRows;
        break;
      }
      case "loadout-add":
      case "loadout-remove": {
        if (!spec.hasZuordnung) throw new ServiceError("Nur im Arsenal gibt es eine Zuordnung.", 400);
        for (const r of rows) {
          const list = splitZuordnung(str(r.Zuordnung));
          const has = list.some((n) => lower(n) === lower(op.loadout));
          if (op.action === "loadout-add" ? has : !has) continue;
          const next = op.action === "loadout-add" ? [...list, op.loadout] : list.filter((n) => lower(n) !== lower(op.loadout));
          await exec(pool, `UPDATE ${t} SET Zuordnung = ?${by} WHERE id = ?`, [next.length ? next.join(",") : null, Number(r.id)]);
          changed++;
        }
        break;
      }
    }
    await audit(db, actor, `arsenal.list.bulk.${op.action}`, spec.table, {
      ...op,
      count: changed,
      skipped: skipped.slice(0, 100),
      rows: rows.slice(0, 200).map((r) => {
        var _a, _b, _c;
        return { id: Number(r.id), group: String((_a = r[spec.group]) != null ? _a : ""), name: String((_b = r[spec.name]) != null ? _b : ""), ...spec.hasStage ? { stufe: Number((_c = r.Stufe) != null ? _c : 0) } : {} };
      })
    });
    return { changed, skipped };
  });
}
async function changeListGroup(db, ctx, actor, kind, group, op) {
  checkGroup(kind, group);
  if (op.action !== "delete") checkGroup(kind, op.to);
  const { settings, pool } = ctx;
  return arma(async () => {
    const spec = await specOf(pool, settings, kind);
    const t = q(spec.table);
    const [{ n } = { n: 0 }] = await rowsOf(pool, `SELECT COUNT(*) AS n FROM ${t} WHERE ${q(spec.group)} = ?`, [group]);
    if (!Number(n)) throw new ServiceError(`${group} hat keine Zeilen.`, 404);
    let changed;
    let refs = null;
    let roles = 0;
    if (op.action === "delete") {
      changed = (await exec(pool, `DELETE FROM ${t} WHERE ${q(spec.group)} = ?`, [group])).affectedRows;
    } else {
      if (op.to === group) throw new ServiceError("Der neue Name ist derselbe.", 400);
      const [{ m } = { m: 0 }] = await rowsOf(pool, `SELECT COUNT(*) AS m FROM ${t} WHERE ${q(spec.group)} = ?`, [op.to]);
      if (op.action === "rename") {
        if (Number(m)) throw new ServiceError(`${op.to} gibt es schon. Zum Zusammenlegen die Zeilen markieren und verschieben.`, 409);
        changed = (await exec(pool, `UPDATE ${t} SET ${q(spec.group)} = ?${spec.has("updated_by") ? `, updated_by = ${pool.escape(actor.callsign)}` : ""} WHERE ${q(spec.group)} = ?`, [op.to, group])).affectedRows;
        if (kind === "weapons") refs = await renameWeaponClassRefs(db, pool, settings, group, op.to, actor.callsign);
        if (kind !== "loadouts") roles = await renameArsenalRoleRefs(db, actor, kind, group, op.to);
      } else {
        if (!spec.perGroup) throw new ServiceError("Im Arsenal steht jedes Item nur einmal; kopieren geht hier nicht.", 400);
        const copy = copyColumns(spec);
        const extra = byColumns(spec);
        const select = copy.map((c) => c === spec.group ? "?" : `src.${q(c)}`);
        const before = Number(m);
        const sql = `INSERT INTO ${t} (${[...copy, ...extra].map(q).join(", ")}) SELECT ${[...select, ...extra.map(() => "?")].join(", ")} FROM ${t} src WHERE src.${q(spec.group)} = ? ORDER BY src.id ON DUPLICATE KEY UPDATE ${t}.${q(spec.group)} = ${t}.${q(spec.group)}`;
        await exec(pool, sql, [op.to, ...extra.map(() => actor.callsign), group]);
        const [{ k } = { k: 0 }] = await rowsOf(pool, `SELECT COUNT(*) AS k FROM ${t} WHERE ${q(spec.group)} = ?`, [op.to]);
        changed = Number(k) - before;
      }
    }
    await audit(db, actor, `arsenal.list.group.${op.action}`, spec.table, { group, ...op, count: changed, ...refs ? { refs } : {}, ...roles ? { roles } : {} });
    return { changed, ...refs ? { refs } : {}, ...roles ? { roles } : {} };
  });
}
function listKindOf(v) {
  if (!isArsenalListKind(v)) throw new ServiceError("Unbekannte Tabelle.", 404);
  return v;
}
async function listCtx(db, env, viewer) {
  await requireArsenalLists(db, viewer);
  return requirePool(db, env);
}

export { LIST_BULK_MAX as L, listCtx as a, bulkListRows as b, changeListGroup as c, listOverview as d, listRows as e, LIST_SORTS as f, addListRows as g, changeLoadout as h, loadoutOverview as i, setTypeLoadout as j, saveArsenalRole as k, listKindOf as l, saveArsenalRolesAll as m, arsenalRolesAdmin as n, checkGroup as o, checkName as p, checkStage as q, checkZuordnung as r, saveLoadout as s, arma as t, updateListRow as u, specOf as v, addLoadoutNames as w, audit as x, whereIs as y, memberArsenal as z };
//# sourceMappingURL=arsenal-lists.mjs.map
