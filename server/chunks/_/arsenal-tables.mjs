import { ag as isArsenalClassKey, F as ServiceError, ah as planArsenalImport, ai as ARSENAL_MAX_RANK_NUMBER, aj as armaErrorText, ak as ARMA_CLASSNAME, al as ARSENAL_MAX_STAGE, am as member, K as externalIdentity, an as rowsOf, ao as q, ap as exec, aq as arsenalUserTable, ar as armaUserColumns, as as armaPlayer, at as ARSENAL_SP_PLAYER, au as ARSENAL_CUSTOM_RANK_COLUMN, av as armaSetupPlan, aw as inspectArma, ax as runArmaSetup, ae as ARSENAL_CLASSES, L as auditLog, ay as arsenalTable, az as isArmaStampColumn, aA as isNocoDbColumn } from '../nitro/nitro.mjs';
import { w as weaponClassList } from './weapon-classes.mjs';
import { eq } from 'drizzle-orm';

const KNOWN = /* @__PURE__ */ new Set(["id", "Bezeichnung", "Klassenname", "Stufe"]);
const TEXT_TYPES = /* @__PURE__ */ new Set(["char", "varchar", "tinytext", "text", "mediumtext", "longtext"]);
const INT_TYPES = /* @__PURE__ */ new Set(["tinyint", "smallint", "mediumint", "int", "bigint"]);
const NUM_TYPES = /* @__PURE__ */ new Set([...INT_TYPES, "decimal", "float", "double"]);
const ARSENAL_PAGE_SIZE = 100;
async function arma(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    const code = e.code;
    if (code === "ER_DUP_ENTRY") throw new ServiceError("Diesen Klassennamen gibt es in dieser Tabelle schon.", 409);
    throw new ServiceError(armaErrorText(e), 502);
  }
}
const tableOf = (settings, key) => arsenalTable(settings.prefix, key);
const labelOf = (key) => ARSENAL_CLASSES.find((c) => c.key === key).label;
const like = (v) => `%${v.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
const str = (v) => v === null || v === void 0 ? null : String(v);
const when = (v) => v instanceof Date ? v.toISOString() : str(v);
async function audit(db, actor, action, table, data) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "arma", entityId: table.slice(0, 64), data });
}
function extraColumnsOf(info) {
  return info.columns.filter((c) => !KNOWN.has(c.name) && !isArmaStampColumn(c.name) && !isNocoDbColumn(c.name)).map((c) => {
    if (c.dataType === "enum") return { name: c.name, type: "enum", options: [...c.columnType.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replaceAll("''", "'")), nullable: c.nullable };
    return { name: c.name, type: TEXT_TYPES.has(c.dataType) ? "text" : NUM_TYPES.has(c.dataType) ? "number" : "other", nullable: c.nullable };
  });
}
async function classColumns(pool, settings) {
  var _a;
  const names = ARSENAL_CLASSES.map((c) => tableOf(settings, c.key));
  const rows = await rowsOf(
    pool,
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?) ORDER BY TABLE_NAME, ORDINAL_POSITION",
    [names]
  );
  const out = /* @__PURE__ */ new Map();
  for (const r of rows) out.set(r.t, [...(_a = out.get(r.t)) != null ? _a : [], { name: r.c, dataType: String(r.d).toLowerCase(), columnType: String(r.ct), nullable: r.n === "YES" }]);
  return out;
}
async function columnsOfTable(pool, table) {
  const rows = await rowsOf(pool, "SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [table]);
  return rows.length ? rows.map((r) => r.c) : null;
}
async function classInfo(pool, settings, counts = false) {
  const cols = await classColumns(pool, settings);
  return Promise.all(ARSENAL_CLASSES.map(async (c) => {
    var _a, _b;
    const table = tableOf(settings, c.key);
    const t = cols.get(table);
    const has = (n) => !!(t == null ? void 0 : t.some((x) => x.name === n));
    const ready = has("Klassenname") && has("Stufe");
    const count = t && counts ? Number((_b = (_a = (await rowsOf(pool, `SELECT COUNT(*) AS n FROM ${q(table)}`))[0]) == null ? void 0 : _a.n) != null ? _b : 0) : 0;
    return { key: c.key, label: c.label, table, exists: !!t, ready, count, extra: t ? extraColumnsOf({ columns: t }) : [], hasCreatedBy: has("created_by"), hasUpdatedBy: has("updated_by") };
  }));
}
const stampsOf = (c, who) => [...c.hasCreatedBy ? [["created_by", who]] : [], ...c.hasUpdatedBy ? [["updated_by", who]] : []];
async function arsenalClassOverview(db, ctx) {
  const { settings, pool } = ctx;
  return arma(async () => ({ classes: (await classInfo(pool, settings, true)).map(({ key, label, exists, ready, count }) => ({ key, label, exists, ready, count })) }));
}
function rowOf(key, r, extra) {
  var _a, _b;
  return {
    key,
    id: Number(r.id),
    klassenname: str(r.Klassenname),
    bezeichnung: str(r.Bezeichnung),
    stufe: Number((_a = r.Stufe) != null ? _a : 0),
    createdBy: str(r.created_by),
    updatedBy: str(r.updated_by),
    updatedAt: when((_b = r.updated_at) != null ? _b : r.created_at),
    extra: Object.fromEntries(extra.map((c) => [c.name, r[c.name] === null || r[c.name] === void 0 ? null : typeof r[c.name] === "number" ? r[c.name] : r[c.name] instanceof Date ? r[c.name].toISOString() : String(r[c.name])])),
    alsoIn: []
  };
}
async function markAlsoIn(pool, classes, rows) {
  const names = [...new Set(rows.map((r) => r.klassenname).filter((n) => !!n))];
  if (!names.length) return;
  for (const c of classes.filter((x) => x.ready)) {
    const hits = await rowsOf(pool, `SELECT Klassenname AS k FROM ${q(c.table)} WHERE Klassenname IN (?)`, [names]);
    const set = new Set(hits.map((h) => String(h.k).toLowerCase()));
    for (const r of rows) {
      if (r.key !== c.key && r.klassenname && set.has(r.klassenname.toLowerCase())) r.alsoIn.push(c.key);
    }
  }
}
async function listClassRows(db, ctx, key, query) {
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b, _c, _d;
    const classes = await classInfo(pool, settings);
    const term = (_b = (_a = query.q) == null ? void 0 : _a.trim()) != null ? _b : "";
    const stage = (_c = query.stage) != null ? _c : null;
    const conds = [];
    const params = [];
    if (term) {
      conds.push("(Klassenname LIKE ? OR Bezeichnung LIKE ?)");
      params.push(like(term), like(term));
    }
    if (stage !== null) {
      conds.push("Stufe = ?");
      params.push(stage);
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    if (!key) {
      if (!term && stage === null) return { key: null, extra: [], rows: [], total: 0, page: 1, pageSize: 200 };
      const rows2 = [];
      for (const c2 of classes.filter((x) => x.ready)) {
        const found2 = await rowsOf(pool, `SELECT * FROM ${q(c2.table)} ${where} ORDER BY Stufe, Klassenname LIMIT 200`, params);
        rows2.push(...found2.map((r) => rowOf(c2.key, r, [])));
      }
      const page2 = rows2.slice(0, 200);
      await markAlsoIn(pool, classes, page2);
      return { key: null, extra: [], rows: page2, total: rows2.length, page: 1, pageSize: 200 };
    }
    const c = classes.find((x) => x.key === key);
    if (!c.ready) throw new ServiceError(`Die Tabelle ${c.table} ist nicht eingerichtet (Reiter Verbindung & Abgleich).`, 409);
    const page = Math.max(1, Math.floor((_d = query.page) != null ? _d : 1));
    const [{ n } = { n: 0 }] = await rowsOf(pool, `SELECT COUNT(*) AS n FROM ${q(c.table)} ${where}`, params);
    const found = await rowsOf(pool, `SELECT * FROM ${q(c.table)} ${where} ORDER BY Stufe, Klassenname, id LIMIT ? OFFSET ?`, [...params, ARSENAL_PAGE_SIZE, (page - 1) * ARSENAL_PAGE_SIZE]);
    const rows = found.map((r) => rowOf(c.key, r, c.extra));
    await markAlsoIn(pool, classes, rows);
    return { key, extra: c.extra, rows, total: Number(n), page, pageSize: ARSENAL_PAGE_SIZE };
  });
}
function checkRow(r) {
  if (r.klassenname !== void 0 && !ARMA_CLASSNAME.test(r.klassenname)) throw new ServiceError(`\u201E${r.klassenname}\u201C ist kein g\xFCltiger Klassenname (Buchstaben, Ziffern, _ . -).`, 400);
  if (r.stufe !== void 0 && (!Number.isInteger(r.stufe) || r.stufe < 0 || r.stufe > ARSENAL_MAX_STAGE)) throw new ServiceError("Stufe: ganze Zahl von 0 bis 7.", 400);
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
async function classOrFail(pool, settings, key) {
  const c = (await classInfo(pool, settings)).find((x) => x.key === key);
  if (!c.ready) throw new ServiceError(`Die Tabelle ${c.table} ist nicht eingerichtet (Reiter Verbindung & Abgleich).`, 409);
  return c;
}
async function addClassRows(db, ctx, actor, key, rows) {
  for (const r of rows) checkRow(r);
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a;
    const c = await classOrFail(pool, settings, key);
    const names = rows.map((r) => r.klassenname);
    const existing = names.length ? await rowsOf(pool, `SELECT Klassenname AS k FROM ${q(c.table)} WHERE Klassenname IN (?)`, [names]) : [];
    const taken = new Set(existing.map((e) => String(e.k).toLowerCase()));
    const added = [];
    const skipped = [];
    for (const r of rows) {
      if (taken.has(r.klassenname.toLowerCase())) {
        skipped.push(r.klassenname);
        continue;
      }
      const extra = extraValues(c.extra, r.extra);
      const by = stampsOf(c, actor.callsign);
      const cols = ["Klassenname", "Bezeichnung", "Stufe", ...by.map(([n]) => n), ...extra.map(([n]) => n)];
      const vals = [r.klassenname, ((_a = r.bezeichnung) == null ? void 0 : _a.trim()) || null, r.stufe, ...by.map(([, v]) => v), ...extra.map(([, v]) => v)];
      await exec(pool, `INSERT INTO ${q(c.table)} (${cols.map(q).join(", ")}) VALUES (?)`, [vals]);
      taken.add(r.klassenname.toLowerCase());
      added.push(r.klassenname);
    }
    if (added.length) await audit(db, actor, "arsenal.row.add", c.table, { added: added.slice(0, 200), count: added.length });
    return { added: added.length, skipped };
  });
}
async function updateClassRow(db, ctx, actor, key, id, patch) {
  checkRow(patch);
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b, _c, _d, _e, _f, _g;
    const c = await classOrFail(pool, settings, key);
    const [before] = await rowsOf(pool, `SELECT * FROM ${q(c.table)} WHERE id = ?`, [id]);
    if (!before) throw new ServiceError("Diese Zeile gibt es nicht mehr. Bitte neu laden.", 404);
    const name = (_a = patch.klassenname) != null ? _a : str(before.Klassenname);
    if (patch.klassenname !== void 0 && patch.klassenname.toLowerCase() !== String((_b = before.Klassenname) != null ? _b : "").toLowerCase()) {
      const dup = await rowsOf(pool, `SELECT id FROM ${q(c.table)} WHERE Klassenname = ? AND id <> ?`, [patch.klassenname, id]);
      if (dup.length) throw new ServiceError(`\u201E${patch.klassenname}\u201C gibt es in ${labelOf(key)} schon.`, 409);
    }
    if (patch.moveTo && patch.moveTo !== key) {
      const target = await classOrFail(pool, settings, patch.moveTo);
      if (name) {
        const dup = await rowsOf(pool, `SELECT id FROM ${q(target.table)} WHERE Klassenname = ?`, [name]);
        if (dup.length) throw new ServiceError(`\u201E${name}\u201C gibt es in ${labelOf(patch.moveTo)} schon.`, 409);
      }
      const common = target.extra.filter((t) => c.extra.some((x) => x.name === t.name)).map((t) => t.name);
      const by = stampsOf(target, actor.callsign).map(([n, v]) => {
        var _a2;
        return [n, n === "created_by" ? (_a2 = str(before.created_by)) != null ? _a2 : v : v];
      });
      const cols = ["Klassenname", "Bezeichnung", "Stufe", ...by.map(([n]) => n), ...common];
      const vals2 = [name, patch.bezeichnung !== void 0 ? ((_c = patch.bezeichnung) == null ? void 0 : _c.trim()) || null : str(before.Bezeichnung), (_e = patch.stufe) != null ? _e : Number((_d = before.Stufe) != null ? _d : 0), ...by.map(([, v]) => v), ...common.map((n) => {
        var _a2;
        return (_a2 = before[n]) != null ? _a2 : null;
      })];
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [ins] = await conn.query(`INSERT INTO ${q(target.table)} (${cols.map(q).join(", ")}) VALUES (?)`, [vals2]);
        await conn.query(`DELETE FROM ${q(c.table)} WHERE id = ?`, [id]);
        await conn.commit();
        await audit(db, actor, "arsenal.row.move", c.table, { id, klassenname: name, to: target.table, newId: ins.insertId });
        return { moved: true, key: patch.moveTo, id: ins.insertId };
      } catch (e) {
        await conn.rollback().catch(() => {
        });
        throw e;
      } finally {
        conn.release();
      }
    }
    const sets = [];
    const vals = [];
    if (patch.klassenname !== void 0) {
      sets.push("Klassenname = ?");
      vals.push(patch.klassenname);
    }
    if (patch.bezeichnung !== void 0) {
      sets.push("Bezeichnung = ?");
      vals.push(((_f = patch.bezeichnung) == null ? void 0 : _f.trim()) || null);
    }
    if (patch.stufe !== void 0) {
      sets.push("Stufe = ?");
      vals.push(patch.stufe);
    }
    for (const [n, v] of extraValues(c.extra, patch.extra)) {
      sets.push(`${q(n)} = ?`);
      vals.push(v);
    }
    if (!sets.length) return { moved: false, key, id };
    if (c.hasUpdatedBy) {
      sets.push("updated_by = ?");
      vals.push(actor.callsign);
    }
    await exec(pool, `UPDATE ${q(c.table)} SET ${sets.join(", ")} WHERE id = ?`, [...vals, id]);
    const changed = Object.fromEntries(Object.entries({ klassenname: patch.klassenname, bezeichnung: patch.bezeichnung, stufe: patch.stufe, extra: patch.extra }).filter(([, v]) => v !== void 0));
    await audit(db, actor, "arsenal.row.edit", c.table, { id, klassenname: str(before.Klassenname), before: { klassenname: str(before.Klassenname), bezeichnung: str(before.Bezeichnung), stufe: Number((_g = before.Stufe) != null ? _g : 0) }, changed });
    return { moved: false, key, id };
  });
}
async function deleteClassRow(db, ctx, actor, key, id) {
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a;
    const c = await classOrFail(pool, settings, key);
    const [before] = await rowsOf(pool, `SELECT Klassenname, Bezeichnung, Stufe FROM ${q(c.table)} WHERE id = ?`, [id]);
    if (!before) throw new ServiceError("Diese Zeile gibt es nicht mehr. Bitte neu laden.", 404);
    await exec(pool, `DELETE FROM ${q(c.table)} WHERE id = ?`, [id]);
    await audit(db, actor, "arsenal.row.delete", c.table, { id, klassenname: str(before.Klassenname), bezeichnung: str(before.Bezeichnung), stufe: Number((_a = before.Stufe) != null ? _a : 0) });
    return { deleted: true };
  });
}
const listOf = (v) => String(v != null ? v : "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
async function steamMembers(db) {
  const rows = await db.select({ id: member.id, callsign: member.callsign, steamId: externalIdentity.externalId, dischargedOn: member.dischargedOn }).from(externalIdentity).innerJoin(member, eq(member.id, externalIdentity.memberId)).where(eq(externalIdentity.provider, "steam"));
  return rows.sort((a, b) => a.callsign.localeCompare(b.callsign, "de"));
}
async function playerTableInfo(pool, settings) {
  const table = arsenalTable(settings.prefix, "Spieler");
  const cols = await columnsOfTable(pool, table);
  if (!(cols == null ? void 0 : cols.includes("SteamID")) || !cols.includes("Klassenname") || !cols.includes("Herkunft")) {
    throw new ServiceError(`Die Tabelle ${table} ist nicht eingerichtet (Reiter Verbindung & Abgleich).`, 409);
  }
  return { table, hasCreatedBy: cols.includes("created_by"), hasUpdatedBy: cols.includes("updated_by") };
}
async function playerTable(pool, settings) {
  return (await playerTableInfo(pool, settings)).table;
}
async function listPlayerItems(db, ctx, opts, now = /* @__PURE__ */ new Date()) {
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b;
    const table = await playerTable(pool, settings);
    const members = await steamMembers(db);
    const bySteam = new Map(members.map((m) => [m.steamId, m]));
    const raw = await rowsOf(pool, `SELECT * FROM ${q(table)} ORDER BY Spieler, Klassenname, id LIMIT 2000`);
    const term = (_b = (_a = opts.q) == null ? void 0 : _a.trim().toLowerCase()) != null ? _b : "";
    const rows = raw.map((r) => {
      var _a2, _b2, _c, _d, _e;
      const steamId = String((_a2 = r.SteamID) != null ? _a2 : "");
      const m = bySteam.get(steamId);
      const until = r.Gueltig_bis instanceof Date ? r.Gueltig_bis : r.Gueltig_bis ? new Date(String(r.Gueltig_bis)) : null;
      const nur = listOf(r.Nur_Waffenklassen);
      const ausser = listOf(r.Ausser_Waffenklassen);
      const scope = Number((_b2 = r.Alle) != null ? _b2 : 0) === 1 || !nur.length && !ausser.length ? "alle" : nur.length ? "nur" : "ausser";
      return {
        id: Number(r.id),
        steamId,
        spieler: str(r.Spieler),
        member: m ? { id: m.id, callsign: m.callsign } : null,
        klassenname: String((_c = r.Klassenname) != null ? _c : ""),
        bezeichnung: str(r.Bezeichnung),
        scope,
        classes: scope === "nur" ? nur : scope === "ausser" ? ausser : [],
        immerErlaubt: Number((_d = r.Immer_erlaubt) != null ? _d : 0) === 1,
        gueltigBis: until ? until.toISOString() : null,
        expired: !!until && until.getTime() < now.getTime(),
        herkunft: String((_e = r.Herkunft) != null ? _e : ""),
        createdBy: str(r.created_by),
        createdAt: when(r.created_at)
      };
    }).filter((r) => {
      var _a2;
      return (opts.expired || !r.expired) && (!term || [r.steamId, r.spieler, (_a2 = r.member) == null ? void 0 : _a2.callsign, r.klassenname, r.bezeichnung].some((v) => v == null ? void 0 : v.toLowerCase().includes(term)));
    });
    return {
      rows,
      pools: (await weaponClassList(db, null, { pool, settings })).classes,
      members: members.filter((m) => !m.dischargedOn).map((m) => ({ id: m.id, callsign: m.callsign, steamId: m.steamId }))
    };
  });
}
function scopeColumns(scope, classes = [], pools, kept = []) {
  const list = [...new Set(classes)];
  const known = new Set([...pools, ...kept].map((c) => c.toLowerCase()));
  const bad = list.find((c) => !known.has(c.toLowerCase()));
  if (bad) throw new ServiceError(`Unbekannte Waffenklasse \u201E${bad}\u201C. Erlaubt: ${pools.join(", ")}.`, 400);
  if (scope !== "alle" && !list.length) throw new ServiceError("Bitte mindestens eine Waffenklasse w\xE4hlen.", 400);
  return {
    Alle: scope === "alle" ? 1 : 0,
    Nur_Waffenklassen: scope === "nur" ? list.join(",") : null,
    Ausser_Waffenklassen: scope === "ausser" ? list.join(",") : null
  };
}
const untilOf = (v) => {
  if (!v) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T23:59:59` : v);
  if (Number.isNaN(d.getTime())) throw new ServiceError("G\xFCltig bis: kein g\xFCltiges Datum.", 400);
  return d;
};
async function grantPlayerItem(db, ctx, actor, input) {
  var _a, _b;
  checkRow({ klassenname: input.klassenname });
  let steamId = (_b = (_a = input.steamId) == null ? void 0 : _a.trim()) != null ? _b : "";
  let spieler = null;
  if (input.memberId) {
    const m = (await steamMembers(db)).find((x) => x.id === input.memberId);
    if (!m) throw new ServiceError("Dieses Mitglied hat kein Steam-Konto verkn\xFCpft.", 400);
    steamId = m.steamId;
    spieler = m.callsign;
  }
  if (!/^\d{17}$/.test(steamId)) throw new ServiceError("Bitte ein Mitglied mit Steam-Verkn\xFCpfung w\xE4hlen oder eine SteamID64 (17 Ziffern) angeben.", 400);
  const until = untilOf(input.gueltigBis);
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a2, _b2, _c;
    const scope = scopeColumns(input.scope, input.classes, (await weaponClassList(db, null, { pool, settings })).classes);
    const info = await playerTableInfo(pool, settings);
    const { table } = info;
    const dup = await rowsOf(pool, `SELECT id FROM ${q(table)} WHERE SteamID = ? AND Klassenname = ?`, [steamId, input.klassenname]);
    if (dup.length) throw new ServiceError(`\u201E${input.klassenname}\u201C hat diese SteamID schon.`, 409);
    const by = stampsOf(info, actor.callsign);
    const r = await exec(
      pool,
      `INSERT INTO ${q(table)} (SteamID, Spieler, Bezeichnung, Klassenname, Alle, Nur_Waffenklassen, Ausser_Waffenklassen, Immer_erlaubt, Gueltig_bis, Herkunft${by.map(([n]) => `, ${n}`).join("")}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Vergeben'${by.map(() => ", ?").join("")})`,
      [steamId, spieler, ((_a2 = input.bezeichnung) == null ? void 0 : _a2.trim()) || null, input.klassenname, scope.Alle, scope.Nur_Waffenklassen, scope.Ausser_Waffenklassen, input.immerErlaubt ? 1 : 0, until, ...by.map(([, v]) => v)]
    );
    await audit(db, actor, "arsenal.player.grant", table, { id: r.insertId, steamId, memberId: (_b2 = input.memberId) != null ? _b2 : null, klassenname: input.klassenname, ...scope, immerErlaubt: !!input.immerErlaubt, gueltigBis: (_c = until == null ? void 0 : until.toISOString()) != null ? _c : null });
    return { id: r.insertId };
  });
}
async function updatePlayerItem(db, ctx, actor, id, patch) {
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a;
    const info = await playerTableInfo(pool, settings);
    const { table } = info;
    const [before] = await rowsOf(pool, `SELECT * FROM ${q(table)} WHERE id = ?`, [id]);
    if (!before) throw new ServiceError("Diesen Eintrag gibt es nicht mehr. Bitte neu laden.", 404);
    const sets = [];
    const vals = [];
    if (patch.bezeichnung !== void 0) {
      sets.push("Bezeichnung = ?");
      vals.push(((_a = patch.bezeichnung) == null ? void 0 : _a.trim()) || null);
    }
    if (patch.scope !== void 0) {
      const sc = scopeColumns(patch.scope, patch.classes, (await weaponClassList(db, null, { pool, settings })).classes, [...listOf(before.Nur_Waffenklassen), ...listOf(before.Ausser_Waffenklassen)]);
      sets.push("Alle = ?", "Nur_Waffenklassen = ?", "Ausser_Waffenklassen = ?");
      vals.push(sc.Alle, sc.Nur_Waffenklassen, sc.Ausser_Waffenklassen);
    }
    if (patch.immerErlaubt !== void 0) {
      sets.push("Immer_erlaubt = ?");
      vals.push(patch.immerErlaubt ? 1 : 0);
    }
    if (patch.gueltigBis !== void 0) {
      sets.push("Gueltig_bis = ?");
      vals.push(untilOf(patch.gueltigBis));
    }
    if (!sets.length) return { id };
    if (info.hasUpdatedBy) {
      sets.push("updated_by = ?");
      vals.push(actor.callsign);
    }
    await exec(pool, `UPDATE ${q(table)} SET ${sets.join(", ")} WHERE id = ?`, [...vals, id]);
    await audit(db, actor, "arsenal.player.edit", table, { id, steamId: str(before.SteamID), klassenname: str(before.Klassenname), changed: patch });
    return { id };
  });
}
async function revokePlayerItem(db, ctx, actor, id) {
  const { settings, pool } = ctx;
  return arma(async () => {
    const table = await playerTable(pool, settings);
    const [before] = await rowsOf(pool, `SELECT SteamID, Klassenname, Herkunft, Portal_Ref FROM ${q(table)} WHERE id = ?`, [id]);
    if (!before) throw new ServiceError("Diesen Eintrag gibt es nicht mehr. Bitte neu laden.", 404);
    await exec(pool, `DELETE FROM ${q(table)} WHERE id = ?`, [id]);
    await audit(db, actor, "arsenal.player.revoke", table, { id, steamId: str(before.SteamID), klassenname: str(before.Klassenname), herkunft: str(before.Herkunft), portalRef: str(before.Portal_Ref) });
    return { deleted: true };
  });
}
async function listArmaUsers(db, ctx, opts) {
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b;
    const table = arsenalUserTable(settings.prefix);
    const info = await armaUserColumns(pool, table);
    if (!info) throw new ServiceError(`Die Tabelle ${table} gibt es nicht.`, 409);
    const has = (c) => info.names.includes(c);
    const flag = info.customKind === "flag";
    const raw = await rowsOf(pool, `SELECT * FROM ${q(table)} ORDER BY ${has("Name") ? "Name, " : ""}id LIMIT 2000`);
    const members = await steamMembers(db);
    const bySteam = new Map(members.map((m) => [m.steamId, m]));
    const mirrored = new Set((await db.select({ steamId: armaPlayer.steamId }).from(armaPlayer)).map((r) => r.steamId));
    const term = (_b = (_a = opts.q) == null ? void 0 : _a.trim().toLowerCase()) != null ? _b : "";
    const rows = raw.map((r) => {
      var _a2, _b2, _c;
      const steamId = String((_a2 = r.SteamID) != null ? _a2 : "");
      const m = bySteam.get(steamId);
      return {
        id: Number(r.id),
        steamId,
        name: str(r.Name),
        rang: str(r.Rang),
        rangZahl: has("Rang_Zahl") ? Number((_b2 = r.Rang_Zahl) != null ? _b2 : 0) : null,
        /** Haken Rang_Zahl_Custom: Rang_Zahl steht von Hand, der Abgleich lässt sie stehen */
        custom: flag && Number((_c = r[ARSENAL_CUSTOM_RANK_COLUMN]) != null ? _c : 0) !== 0,
        letzterLogin: when(r.Letzter_Login),
        member: m ? { id: m.id, callsign: m.callsign } : null,
        portal: mirrored.has(steamId),
        sp: steamId === ARSENAL_SP_PLAYER
      };
    }).filter((r) => {
      var _a2;
      return !term || [r.steamId, r.name, r.rang, (_a2 = r.member) == null ? void 0 : _a2.callsign].some((v) => v == null ? void 0 : v.toLowerCase().includes(term));
    });
    return { rows, ready: has("Rang_Zahl"), customKind: info.customKind };
  });
}
async function setUserRank(db, ctx, actor, id, patch) {
  var _a;
  const { rangZahl } = patch;
  if (rangZahl !== void 0 && (!Number.isInteger(rangZahl) || rangZahl < 0 || rangZahl > ARSENAL_MAX_RANK_NUMBER)) throw new ServiceError(`Rang_Zahl: ganze Zahl von 0 bis ${ARSENAL_MAX_RANK_NUMBER}.`, 400);
  const custom = (_a = patch.custom) != null ? _a : rangZahl !== void 0 ? true : void 0;
  if (rangZahl === void 0 && custom === void 0) throw new ServiceError("Nichts zu \xE4ndern.", 400);
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a2, _b, _c, _d, _e;
    const table = arsenalUserTable(settings.prefix);
    const info = await armaUserColumns(pool, table);
    if ((info == null ? void 0 : info.customKind) !== "flag") throw new ServiceError(`${ARSENAL_CUSTOM_RANK_COLUMN} ist noch kein Haken (Reiter Verbindung & Abgleich \u203A Tabellen einrichten).`, 409);
    const C = q(ARSENAL_CUSTOM_RANK_COLUMN);
    const [before] = await rowsOf(pool, `SELECT SteamID, Rang_Zahl, ${C} AS c FROM ${q(table)} WHERE id = ?`, [id]);
    if (!before) throw new ServiceError("Diese Zeile gibt es nicht mehr. Bitte neu laden.", 404);
    if (String((_a2 = before.SteamID) != null ? _a2 : "") === ARSENAL_SP_PLAYER) throw new ServiceError(`${ARSENAL_SP_PLAYER} bitte \xFCber das eigene Feld \xE4ndern.`, 400);
    const sets = [];
    const vals = [];
    if (rangZahl !== void 0) {
      sets.push("Rang_Zahl = ?");
      vals.push(rangZahl);
    }
    if (custom !== void 0) {
      sets.push(`${C} = ?`);
      vals.push(custom ? 1 : 0);
    }
    if (info.names.includes("updated_by")) {
      sets.push("updated_by = ?");
      vals.push(actor.callsign);
    }
    await exec(pool, `UPDATE ${q(table)} SET ${sets.join(", ")} WHERE id = ?`, [...vals, id]);
    const wasCustom = Number((_b = before.c) != null ? _b : 0) !== 0;
    const steamId = String((_c = before.SteamID) != null ? _c : "");
    if (custom === false && wasCustom && steamId) await db.update(armaPlayer).set({ rangZahl: -1 }).where(eq(armaPlayer.steamId, steamId));
    const after = { rangZahl: rangZahl != null ? rangZahl : Number((_d = before.Rang_Zahl) != null ? _d : 0), custom: custom != null ? custom : wasCustom };
    await audit(db, actor, "arsenal.user.rank", table, { id, before: { rangZahl: Number((_e = before.Rang_Zahl) != null ? _e : 0), custom: wasCustom }, after });
    return { id, ...after };
  });
}
async function setSpPlayerRank(db, ctx, actor, rangZahl) {
  if (!Number.isInteger(rangZahl) || rangZahl < 0 || rangZahl > ARSENAL_MAX_RANK_NUMBER) throw new ServiceError(`Rang_Zahl: ganze Zahl von 0 bis ${ARSENAL_MAX_RANK_NUMBER}.`, 400);
  const { settings, pool } = ctx;
  return arma(async () => {
    const table = arsenalUserTable(settings.prefix);
    const r = await exec(pool, `UPDATE ${q(table)} SET Rang_Zahl = ? WHERE SteamID = ?`, [rangZahl, ARSENAL_SP_PLAYER]);
    if (!r.affectedRows) await exec(pool, `INSERT INTO ${q(table)} (SteamID, Name, Rang_Zahl) VALUES (?, 'Einzelspieler', ?)`, [ARSENAL_SP_PLAYER, rangZahl]);
    await audit(db, actor, "arsenal.sp", table, { rangZahl });
    return { rangZahl };
  });
}
async function importArsenal(db, ctx, actor, input) {
  for (const e of input.entries) {
    if (!isArsenalClassKey(e.key)) throw new ServiceError("Unbekannte Waffenklasse im Import.", 400);
    checkRow({ klassenname: e.klassenname, stufe: e.stage });
  }
  const keys = [...new Set(input.classes)];
  if (!keys.length) throw new ServiceError("Bitte mindestens eine Waffenklasse w\xE4hlen.", 400);
  const plan = planArsenalImport(input.entries.filter((e) => keys.includes(e.key)));
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b;
    const classes = await classInfo(pool, settings);
    const notReady = classes.filter((c) => keys.includes(c.key) && !c.ready);
    if (notReady.length) throw new ServiceError(`Erst \u201ETabellen einrichten\u201C: ${notReady.map((c) => c.label).join(", ")} fehlt.`, 409);
    const result = [];
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const key of keys) {
        const c = classes.find((x) => x.key === key);
        const rows = plan.find((p) => p.key === key).rows;
        const [del] = await conn.query(`DELETE FROM ${q(c.table)}`);
        for (let i = 0; i < rows.length; i += 200) {
          const by = stampsOf(c, "Import SQF");
          const chunk = rows.slice(i, i + 200).map((r) => [r.klassenname, r.stage, ...by.map(([, v]) => v)]);
          await conn.query(`INSERT INTO ${q(c.table)} (Klassenname, Stufe${by.map(([n]) => `, ${n}`).join("")}) VALUES ?`, [chunk]);
        }
        result.push({ key, deleted: del.affectedRows, inserted: rows.length });
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback().catch(() => {
      });
      throw e;
    } finally {
      conn.release();
    }
    await audit(db, actor, "arsenal.import", settings.prefix, { classes: result });
    const steps = armaSetupPlan(await inspectArma(pool, settings.prefix), settings.prefix).steps;
    const setup = steps.length ? await runArmaSetup(db, actor, pool, settings) : null;
    return { classes: result, setup: setup ? { done: setup.done.length, failed: (_b = (_a = setup.failed) == null ? void 0 : _a.error) != null ? _b : null } : null };
  });
}

export { listClassRows as a, addClassRows as b, updateClassRow as c, deleteClassRow as d, arsenalClassOverview as e, listArmaUsers as f, grantPlayerItem as g, setUserRank as h, importArsenal as i, listPlayerItems as l, revokePlayerItem as r, setSpPlayerRank as s, updatePlayerItem as u };
//# sourceMappingURL=arsenal-tables.mjs.map
