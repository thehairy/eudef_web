import { iW as loadWriterIds, aj as member, j4 as DB_WRITE, j5 as dbWriteLog, V as setting, j6 as PORTAL_KEY, F as ServiceError, i$ as logQuery, iY as DbConnectionParam, j7 as checkWriteSql, L as auditLog, j8 as dbWritersKey, j9 as loadSchema, i_ as useReadTarget, ja as isTransactionalEngine, jb as DB_CONSOLE, jc as dbErrorText, jd as q, je as dbWriteNeedsConfirm, jf as checkRawSql, jg as classifySql, jh as dbRawNeedsConfirm, ji as forgetSchema, bI as useRuntimeConfig, jj as connectionUrls, u as useDb, iV as createDb, jk as toCell } from '../nitro/nitro.mjs';
import { z } from 'zod';
import { eq, desc, inArray } from 'drizzle-orm';

const WRITERS_KEY = dbWritersKey;
const modeKey = (memberId) => `dev.dbWriteMode.${memberId}`;
async function settingValue(db, key) {
  var _a;
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, key));
  return (_a = row == null ? void 0 : row.value) != null ? _a : null;
}
async function putSetting(db, actorId, key, value) {
  await db.insert(setting).values({ key, value, updatedById: actorId }).onDuplicateKeyUpdate({ set: { value, updatedById: actorId } });
}
async function loadMode(db, memberId, now) {
  var _a;
  const v = await settingValue(db, modeKey(memberId));
  return (v == null ? void 0 : v.until) && Date.parse(v.until) > now.getTime() ? { until: v.until, reason: String((_a = v.reason) != null ? _a : "") } : null;
}
async function loadWriteAccess(db, actor, now = /* @__PURE__ */ new Date()) {
  const ids = await loadWriterIds(db);
  const supers = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(eq(member.isSuperuser, true)).orderBy(member.callsign);
  const writer = ids.includes(actor.id);
  return {
    writer,
    mode: writer ? await loadMode(db, actor.id, now) : null,
    writers: supers.filter((m) => ids.includes(m.id)),
    /** Liste ändern: wer drauf steht; ist sie leer, jeder Superuser (der Erste trägt sich ein) */
    canManage: writer || ids.length === 0,
    candidates: supers,
    limits: { maxRows: DB_WRITE.maxRows, confirmFrom: DB_WRITE.confirmFrom, modeMinutes: DB_WRITE.modeMinutes }
  };
}
const DbWritersInput = z.object({ ids: z.array(z.number().int().positive()).max(50) });
async function saveWriters(db, actor, input) {
  const current = await loadWriterIds(db);
  if (current.length && !current.includes(actor.id)) throw new ServiceError("Die Liste \xE4ndern nur Personen, die selbst schreiben d\xFCrfen.", 403);
  const ids = [...new Set(input.ids)];
  if (ids.length) {
    const supers = await db.select({ id: member.id }).from(member).where(inArray(member.id, ids));
    const superIds = new Set((await db.select({ id: member.id }).from(member).where(eq(member.isSuperuser, true))).map((m) => m.id));
    if (supers.length !== ids.length || ids.some((i) => !superIds.has(i))) throw new ServiceError("Schreiben d\xFCrfen nur Superuser.", 400);
  }
  await putSetting(db, actor.id, WRITERS_KEY, { ids });
  for (const gone of current.filter((i) => !ids.includes(i))) await db.delete(setting).where(eq(setting.key, modeKey(gone)));
  await db.insert(auditLog).values({ actorId: actor.id, action: "db.writers", entity: "setting", entityId: WRITERS_KEY, data: { before: current, after: ids } });
  return { ids };
}
const DbWriteModeInput = z.object({ reason: z.string().trim().min(DB_WRITE.reasonMin, "Bitte kurz sagen, wozu.").max(DB_WRITE.reasonMax) });
async function startWriteMode(db, actor, input, now = /* @__PURE__ */ new Date()) {
  if (!(await loadWriterIds(db)).includes(actor.id)) throw new ServiceError("Du stehst nicht auf der Liste derer, die schreiben d\xFCrfen.", 403);
  const mode = { until: new Date(now.getTime() + DB_WRITE.modeMinutes * 6e4).toISOString(), reason: input.reason };
  await putSetting(db, actor.id, modeKey(actor.id), mode);
  await logQuery(db, actor, { kind: "write", statement: `Schreibmodus an (${DB_WRITE.modeMinutes} min)`, note: input.reason });
  return mode;
}
async function endWriteMode(db, actor) {
  await db.delete(setting).where(eq(setting.key, modeKey(actor.id)));
}
async function requireWriteMode(db, actor, now) {
  if (!(await loadWriterIds(db)).includes(actor.id)) throw new ServiceError("Du stehst nicht auf der Liste derer, die schreiben d\xFCrfen.", 403);
  const mode = await loadMode(db, actor.id, now);
  if (!mode) throw new ServiceError("Der Schreibmodus ist aus oder abgelaufen. Bitte neu starten.", 409);
  return mode;
}
const writePools = /* @__PURE__ */ new Map();
async function useWritePool(connection) {
  var _a, _b;
  const cfg = useRuntimeConfig();
  const urls = await connectionUrls(useDb(), connection, { url: String(cfg.databaseUrl), roUrl: String((_a = cfg.databaseRoUrl) != null ? _a : "") }, String((_b = cfg.secretKey) != null ? _b : ""));
  if (!urls) throw new ServiceError(`Die Verbindung \u201E${connection}\u201C ist nicht eingerichtet oder wurde entfernt (Reiter \u201EVerbindungen\u201C).`, 400);
  const known = writePools.get(connection);
  if ((known == null ? void 0 : known.url) === urls.writeUrl) return known;
  if (known) void known.pool.end().catch(() => {
  });
  const { pool } = createDb({ url: urls.writeUrl, connectionLimit: 2 });
  const next = { url: urls.writeUrl, pool };
  writePools.set(connection, next);
  return next;
}
async function identityOf(connection) {
  var _a;
  const wp = await useWritePool(connection);
  (_a = wp.identity) != null ? _a : wp.identity = (async () => {
    var _a2, _b, _c, _d, _e, _f;
    const [rows] = await wp.pool.query("SELECT DATABASE() AS db, @@hostname AS host, @@port AS port");
    return { database: String((_b = (_a2 = rows[0]) == null ? void 0 : _a2.db) != null ? _b : ""), host: String((_d = (_c = rows[0]) == null ? void 0 : _c.host) != null ? _d : ""), port: Number((_f = (_e = rows[0]) == null ? void 0 : _e.port) != null ? _f : 0) };
  })();
  wp.identity.catch(() => {
    wp.identity = void 0;
  });
  try {
    return await wp.identity;
  } catch (e) {
    throw new ServiceError(dbErrorText(e), 502);
  }
}
async function writeScope(connection) {
  const portal = await identityOf(PORTAL_KEY);
  if (connection === PORTAL_KEY) return { portal: true, database: portal.database, foreignSchemas: [] };
  const own = await identityOf(connection);
  const sameDb = own.database.toLowerCase() === portal.database.toLowerCase();
  const same = sameDb && own.host === portal.host && own.port === portal.port;
  return { portal: same, database: own.database, foreignSchemas: sameDb ? [] : [portal.database] };
}
async function onOwnConnection(connection, timeoutMs, fn) {
  const wp = await useWritePool(connection);
  const { pool } = createDb({ url: wp.url, connectionLimit: 1 });
  let conn;
  let timer;
  let killed = false;
  try {
    conn = await pool.getConnection();
    const id = Number(conn.threadId);
    timer = setTimeout(() => {
      killed = true;
      wp.pool.query(`KILL QUERY ${id}`).catch(() => {
      });
    }, timeoutMs);
    return await fn(conn);
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    if (killed) throw new ServiceError(`Zeitlimit von ${timeoutMs / 1e3} s \xFCberschritten und abgebrochen. Die Datenbank hat die Anweisung zur\xFCckgerollt.`, 400);
    throw new ServiceError(dbErrorText(e), 400);
  } finally {
    clearTimeout(timer);
    conn == null ? void 0 : conn.release();
    await pool.end().catch(() => {
    });
  }
}
async function warningsOf(conn, res) {
  var _a;
  if (!Number((_a = res == null ? void 0 : res.warningStatus) != null ? _a : 0)) return [];
  const rows = await rowsOf(conn, "SHOW WARNINGS LIMIT 5");
  return rows.map((r) => {
    var _a2, _b;
    return `${String((_a2 = r.Level) != null ? _a2 : "")}: ${String((_b = r.Message) != null ? _b : "")}`.slice(0, 300);
  });
}
function forgetWritePool(connection) {
  const known = writePools.get(connection);
  writePools.delete(connection);
  if (known) void known.pool.end().catch(() => {
  });
}
async function inTransaction(connection, fn) {
  const wp = await useWritePool(connection);
  const conn = await wp.pool.getConnection();
  let timer;
  let killed = false;
  let done = false;
  try {
    await conn.query("START TRANSACTION");
    timer = setTimeout(() => {
      killed = true;
      wp.pool.query(`KILL QUERY ${Number(conn.threadId)}`).catch(() => {
      });
    }, DB_CONSOLE.timeoutMs);
    const { commit, value } = await fn(conn);
    await conn.query(commit ? "COMMIT" : "ROLLBACK");
    done = true;
    return value;
  } catch (e) {
    if (e instanceof ServiceError) throw e;
    if (killed) throw new ServiceError(`Zeitlimit von ${DB_CONSOLE.timeoutMs / 1e3} s \xFCberschritten, nichts ge\xE4ndert.`, 400);
    throw new ServiceError(dbErrorText(e), 400);
  } finally {
    clearTimeout(timer);
    if (!done) await conn.query("ROLLBACK").catch(() => {
    });
    conn.release();
  }
}
async function rowsOf(conn, statement, values = []) {
  const [rows] = await conn.query({ sql: statement, values, dateStrings: true });
  return Array.isArray(rows) ? rows : [];
}
function snap(v) {
  if (Buffer.isBuffer(v)) return { $b64: v.toString("base64") };
  if (typeof v === "bigint") return v.toString();
  return v;
}
function snapRow(r) {
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, snap(v)]));
}
function unsnap(v, col) {
  if (v && typeof v === "object" && "$b64" in v) return Buffer.from(String(v.$b64), "base64");
  if ((col == null ? void 0 : col.dataType) === "json" && v !== null && typeof v === "object") return JSON.stringify(v);
  return v;
}
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  return JSON.stringify(v != null ? v : null);
}
const sameRow = (a, b) => stable(a) === stable(b);
function viewRow(cols, r) {
  return cols.map((c) => {
    if (c.protected) return null;
    const v = r[c.name];
    if (v && typeof v === "object" && "$b64" in v) return `\u2039bin\xE4r ${Buffer.from(String(v.$b64), "base64").length} B\u203A`;
    if (v !== null && typeof v === "object" && !Buffer.isBuffer(v)) return JSON.stringify(v);
    return toCell(Buffer.isBuffer(v) ? v : v);
  });
}
async function tableMeta(connection, name) {
  var _a, _b, _c, _d;
  const schema = await loadSchema(await useReadTarget(connection));
  const real = (_a = schema.tables.find((t) => t.name === name)) != null ? _a : schema.tables.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (!real) throw new ServiceError(`Die Tabelle ${name} gibt es nicht.`, 404);
  const columns = (_b = schema.columns.get(real.name)) != null ? _b : [];
  const key = columns.filter((c) => c.key === "PRI").map((c) => c.name);
  if (!key.length) throw new ServiceError(`${real.name} hat keinen Prim\xE4rschl\xFCssel; \xC4nderungen lie\xDFen sich nicht r\xFCckg\xE4ngig machen.`, 400);
  return { name: real.name, columns, key, autoKey: key.length === 1 && /auto_increment/i.test((_d = (_c = columns.find((c) => c.name === key[0])) == null ? void 0 : _c.extra) != null ? _d : ""), transactional: isTransactionalEngine(real.engine) };
}
function keyWhere(meta, rows) {
  if (meta.key.length === 1) return { where: `${q(meta.key[0])} IN (?)`, values: [rows.map((r) => unsnap(r[meta.key[0]], void 0))] };
  return {
    where: `(${meta.key.map(q).join(", ")}) IN (${rows.map(() => `(${meta.key.map(() => "?").join(", ")})`).join(", ")})`,
    values: rows.flatMap((r) => meta.key.map((k) => unsnap(r[k], void 0)))
  };
}
const keyOf = (meta, r) => JSON.stringify(meta.key.map((k) => r[k]));
async function insertWriteLog(exec, e) {
  var _a;
  const [res] = await exec.query(
    "INSERT INTO `db_write_log` (`at`, `member_id`, `connection`, `table_name`, `kind`, `statement`, `reason`, `rows`, `key_columns`, `before`, `after`, `undo_of`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [e.at, e.memberId, e.connection, e.table, e.kind, e.statement, e.reason.slice(0, 300), e.rows, JSON.stringify(e.key), JSON.stringify(e.before), JSON.stringify(e.after), (_a = e.undoOf) != null ? _a : null]
  );
  return Number(res.insertId);
}
async function writeLogInTx(conn, e) {
  return e.connection === PORTAL_KEY ? insertWriteLog(conn, e) : null;
}
async function writeLogAfter(e, id) {
  if (id !== null) return id;
  return insertWriteLog((await useWritePool(PORTAL_KEY)).pool, e);
}
const DbWriteInput = z.object({
  sql: z.string().min(1).max(DB_CONSOLE.sqlMaxChars),
  dryRun: z.boolean().default(true),
  /** Zeilenzahl aus dem Probelauf: weicht sie ab, wird nichts geändert */
  expect: z.number().int().min(0).optional(),
  /** Eingetippter Tabellenname, wenn verlangt */
  confirm: z.string().max(64).optional()
});
class TooManyRows extends ServiceError {
}
function preview(meta, before, after) {
  const afterByKey = new Map(after.map((r) => [keyOf(meta, r), r]));
  const beforeKeys = new Set(before.map((r) => keyOf(meta, r)));
  const pairs = [
    ...before.map((b) => {
      var _a;
      return { b, a: (_a = afterByKey.get(keyOf(meta, b))) != null ? _a : null };
    }),
    ...after.filter((a) => !beforeKeys.has(keyOf(meta, a))).map((a) => ({ b: null, a }))
  ];
  const changed = meta.columns.filter((c) => !c.protected && pairs.some((p) => !p.a || !p.b || JSON.stringify(p.a[c.name]) !== JSON.stringify(p.b[c.name]))).map((c) => c.name);
  return {
    columns: meta.columns.map((c) => ({ name: c.name, protected: c.protected })),
    rows: pairs.slice(0, 50).map((p) => ({ before: p.b ? viewRow(meta.columns, p.b) : null, after: p.a ? viewRow(meta.columns, p.a) : null })),
    changed
  };
}
async function runWrite(db, actor, input, now = /* @__PURE__ */ new Date(), connection = PORTAL_KEY) {
  const mode = await requireWriteMode(db, actor, now);
  const scope = await writeScope(connection);
  const simple = checkWriteSql(input.sql);
  if (simple.ok) {
    const meta = await tableMeta(connection, simple.table).catch(() => null);
    if ((meta == null ? void 0 : meta.transactional) && !(simple.kind === "insert" && !meta.autoKey)) {
      const res = await runSimple(db, actor, input, now, connection, mode, simple, meta, scope);
      if (res !== "overflow") return res;
    }
  }
  return runRaw(db, actor, input, now, connection, mode, scope);
}
async function runSimple(db, actor, input, now, connection, mode, check, meta, scope) {
  const t0 = performance.now();
  try {
    const out = await inTransaction(connection, async (conn) => {
      var _a, _b, _c, _d;
      let before = [];
      if (check.kind !== "insert") {
        const hasLimit = /\bLIMIT\b/i.test(check.tail);
        before = (await rowsOf(conn, `SELECT * FROM ${q(meta.name)}${check.tail ? ` ${check.tail}` : ""}${hasLimit ? "" : ` LIMIT ${DB_WRITE.maxRows + 1}`} FOR UPDATE`)).map(snapRow);
        if (before.length > DB_WRITE.maxRows) throw new TooManyRows(`Mehr als ${DB_WRITE.maxRows} Zeilen auf einmal gehen nur per Migration.`, 400);
      }
      const [res] = await conn.query(check.sql);
      let after = [];
      let rows = before.length;
      if (check.kind === "update" && before.length) {
        const kw = keyWhere(meta, before);
        after = (await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${kw.where}`, kw.values)).map(snapRow);
      }
      if (check.kind === "insert") {
        rows = Number((_a = res.affectedRows) != null ? _a : 0);
        if (rows > DB_WRITE.maxRows) throw new TooManyRows(`Mehr als ${DB_WRITE.maxRows} Zeilen auf einmal gehen nur per Migration.`, 400);
        const first = Number((_b = res.insertId) != null ? _b : 0);
        after = rows ? (await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${q(meta.key[0])} BETWEEN ? AND ? ORDER BY ${q(meta.key[0])}`, [first, first + rows - 1])).map(snapRow) : [];
      }
      const needsConfirm = dbWriteNeedsConfirm(check, rows);
      if (input.dryRun) return { commit: false, value: { rows, before, after, needsConfirm, log: null, writeId: null } };
      if (input.expect === void 0 || input.expect !== rows) {
        throw new ServiceError(`Seit dem Probelauf hat sich etwas ge\xE4ndert (jetzt ${rows} statt ${(_c = input.expect) != null ? _c : "?"} Zeilen). Bitte erneut pr\xFCfen.`, 409);
      }
      if (needsConfirm && ((_d = input.confirm) == null ? void 0 : _d.trim()) !== meta.name) throw new ServiceError(`Zum Best\xE4tigen bitte \u201E${meta.name}\u201C eintippen.`, 400);
      const log = { at: now, memberId: actor.id, connection, table: meta.name, kind: check.kind, statement: check.sql, reason: mode.reason, rows, key: meta.key, before, after };
      return { commit: true, value: { rows, before, after, needsConfirm, log, writeId: await writeLogInTx(conn, log) } };
    });
    if (out.log) out.writeId = await writeLogAfter(out.log, out.writeId);
    const ms = Math.round(performance.now() - t0);
    await logQuery(db, actor, { kind: input.dryRun ? "dryrun" : "write", statement: check.sql, tableName: meta.name, rows: out.rows, durationMs: ms, note: input.dryRun ? void 0 : `\xC4nderung #${out.writeId} \xB7 ${mode.reason}`, connection });
    return {
      ok: true,
      dryRun: input.dryRun,
      kind: check.kind,
      verb: check.kind.toUpperCase(),
      table: meta.name,
      rows: out.rows,
      tested: true,
      needsConfirm: out.needsConfirm,
      confirmWord: meta.name,
      canUndo: !input.dryRun && !!out.writeId,
      preview: preview(meta, out.before, out.after),
      warnings: [],
      note: null,
      writeId: out.writeId,
      ms
    };
  } catch (e) {
    if (e instanceof TooManyRows && !scope.portal) return "overflow";
    const reason = e instanceof ServiceError ? e.message : dbErrorText(e);
    await logQuery(db, actor, { kind: "error", statement: check.sql, tableName: meta.name, note: reason, connection });
    if (e instanceof ServiceError && e.status === 409) throw e;
    return { ok: false, verdict: "error", reason };
  }
}
const affected = (res) => {
  var _a;
  return Number((_a = res == null ? void 0 : res.affectedRows) != null ? _a : 0);
};
async function runRaw(db, actor, input, now, connection, mode, scope) {
  var _a, _b, _c, _d, _e, _f;
  const check = checkRawSql(input.sql, { structure: !scope.portal, foreignSchemas: scope.foreignSchemas });
  if (!check.ok) {
    const reason = connection !== PORTAL_KEY && scope.portal && classifySql(input.sql).cls === "structure" ? `${check.reason} Diese Verbindung zeigt auf die Portal-Datenbank.` : check.reason;
    await logQuery(db, actor, { kind: check.verdict, statement: input.sql, note: reason, connection });
    return { ok: false, verdict: check.verdict, reason };
  }
  const t0 = performance.now();
  try {
    let tested = check.kind === "raw";
    let note = check.kind === "ddl" ? "Struktur, Prozeduren und Wartung schreibt die Datenbank sofort fest: kein Probelauf, kein R\xFCckg\xE4ngig." : null;
    if (tested) {
      const schema = await loadSchema(await useReadTarget(connection));
      const names = new Set(check.names);
      const plain = schema.tables.find((t) => names.has(t.name.toLowerCase()) && !isTransactionalEngine(t.engine));
      if (plain) {
        tested = false;
        note = `${plain.name} nutzt ${plain.engine || "eine Speicher-Engine"} ohne Transaktionen: kein Probelauf m\xF6glich, die Anweisung wirkt sofort.`;
      }
    }
    const timeout = check.kind === "ddl" ? DB_WRITE.structureTimeoutMs : DB_CONSOLE.timeoutMs;
    const base = { ok: true, kind: check.kind, verb: check.verb, table: check.target, tested, confirmWord: scope.database, canUndo: false, preview: null, note };
    const tooMany = (rows) => scope.portal && rows > DB_WRITE.maxRows;
    const tooManyText = `Mehr als ${DB_WRITE.maxRows} Zeilen auf einmal gehen in der Portal-Datenbank nur per Migration.`;
    if (input.dryRun) {
      const out2 = tested ? await onOwnConnection(connection, timeout, async (conn) => {
        await conn.query("START TRANSACTION");
        const [res] = await conn.query(check.sql);
        const warnings = await warningsOf(conn, res);
        await conn.query("ROLLBACK");
        return { rows: affected(res), warnings };
      }) : { rows: 0, warnings: [] };
      if (tooMany(out2.rows)) throw new ServiceError(tooManyText, 400);
      const ms2 = Math.round(performance.now() - t0);
      await logQuery(db, actor, { kind: "dryrun", statement: check.sql, tableName: (_a = check.target) != null ? _a : void 0, rows: tested ? out2.rows : void 0, durationMs: ms2, note: tested ? "freie Anweisung, ohne R\xFCckg\xE4ngig" : "nur gepr\xFCft, nicht ausgef\xFChrt", connection });
      return { ...base, dryRun: true, rows: out2.rows, needsConfirm: !tested || dbRawNeedsConfirm(check, out2.rows), warnings: out2.warnings, writeId: null, ms: ms2 };
    }
    if (tested && input.expect === void 0) throw new ServiceError("Bitte erst den Probelauf.", 409);
    const needsConfirm = !tested || dbRawNeedsConfirm(check, (_b = input.expect) != null ? _b : 0);
    if (needsConfirm && ((_c = input.confirm) == null ? void 0 : _c.trim()) !== scope.database) throw new ServiceError(`Zum Best\xE4tigen bitte den Datenbanknamen \u201E${scope.database}\u201C eintippen.`, 400);
    const out = await onOwnConnection(connection, timeout, async (conn) => {
      if (!tested) {
        const [res2] = await conn.query(check.sql);
        return { rows: affected(res2), warnings: await warningsOf(conn, res2) };
      }
      await conn.query("START TRANSACTION");
      const [res] = await conn.query(check.sql);
      const rows = affected(res);
      const warnings = await warningsOf(conn, res);
      if (rows !== input.expect || tooMany(rows)) {
        await conn.query("ROLLBACK");
        if (tooMany(rows)) throw new ServiceError(tooManyText, 400);
        throw new ServiceError(`Seit dem Probelauf hat sich etwas ge\xE4ndert (jetzt ${rows} statt ${input.expect} Zeilen). Bitte erneut pr\xFCfen.`, 409);
      }
      await conn.query("COMMIT");
      return { rows, warnings };
    });
    if (check.kind === "ddl") forgetSchema(connection);
    const writeId = await insertWriteLog((await useWritePool(PORTAL_KEY)).pool, {
      at: now,
      memberId: actor.id,
      connection,
      table: ((_d = check.target) != null ? _d : check.verb).slice(0, 64),
      kind: check.kind,
      statement: check.sql,
      reason: mode.reason,
      rows: out.rows,
      key: [],
      before: [],
      after: []
    });
    const ms = Math.round(performance.now() - t0);
    await logQuery(db, actor, { kind: check.kind === "ddl" ? "ddl" : "write", statement: check.sql, tableName: (_e = check.target) != null ? _e : void 0, rows: out.rows, durationMs: ms, note: `\xC4nderung #${writeId} (ohne R\xFCckg\xE4ngig) \xB7 ${mode.reason}`, connection });
    return { ...base, dryRun: false, rows: out.rows, needsConfirm, warnings: out.warnings, writeId, ms };
  } catch (e) {
    const reason = e instanceof ServiceError ? e.message : dbErrorText(e);
    await logQuery(db, actor, { kind: "error", statement: check.sql, tableName: (_f = check.target) != null ? _f : void 0, note: reason, connection });
    if (e instanceof ServiceError && e.status === 409) throw e;
    return { ok: false, verdict: "error", reason };
  }
}
const CellValue = z.union([z.string().max(65535), z.number(), z.boolean(), z.null()]);
const DbEditInput = z.object({
  table: z.string().min(1).max(64),
  changes: z.array(z.object({
    /** Primärschlüssel der Zeile */
    key: z.record(z.string(), CellValue),
    /** neue Werte */
    set: z.record(z.string(), CellValue),
    /** Werte, wie sie im Grid standen (Prüfung: hat sie seither jemand geändert?) */
    old: z.record(z.string(), CellValue)
  })).min(1).max(50)
});
function dbValue(v, col) {
  if (typeof v === "string" && /^(datetime|timestamp)$/.test(col.dataType) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v)) {
    return v.replace("T", " ").replace("Z", "");
  }
  return v;
}
async function editRows(db, actor, input, now = /* @__PURE__ */ new Date(), connection = "portal") {
  const mode = await requireWriteMode(db, actor, now);
  const meta = await tableMeta(connection, input.table);
  const colOf = new Map(meta.columns.map((c) => [c.name, c]));
  for (const ch of input.changes) {
    for (const k of meta.key) if (!(k in ch.key)) throw new ServiceError(`Schl\xFCssel ${k} fehlt.`, 400);
    for (const name of [...Object.keys(ch.set), ...Object.keys(ch.old)]) {
      const c = colOf.get(name);
      if (!c) throw new ServiceError(`Spalte ${name} gibt es nicht.`, 400);
      if (c.protected) throw new ServiceError(`Die Spalte \u201E${name}\u201C ist gesch\xFCtzt.`, 400);
      if (/blob|binary/i.test(c.dataType)) throw new ServiceError(`Bin\xE4rdaten (${name}) lassen sich hier nicht \xE4ndern.`, 400);
    }
    if (!Object.keys(ch.set).length) throw new ServiceError("Nichts ge\xE4ndert.", 400);
  }
  const statements = [];
  const t0 = performance.now();
  const out = await inTransaction(connection, async (conn) => {
    const before = [];
    const after = [];
    for (const ch of input.changes) {
      const keyCond = meta.key.map((k) => `${q(k)} = ?`).join(" AND ");
      const keyVals = meta.key.map((k) => dbValue(ch.key[k], colOf.get(k)));
      const oldCond = Object.keys(ch.old).map((c) => `${q(c)} <=> ?`).join(" AND ");
      const oldVals = Object.entries(ch.old).map(([c, v]) => dbValue(v, colOf.get(c)));
      const [row] = await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${keyCond} FOR UPDATE`, keyVals);
      if (!row) throw new ServiceError("Die Zeile gibt es nicht mehr.", 409);
      const still = oldCond ? await rowsOf(conn, `SELECT 1 FROM ${q(meta.name)} WHERE ${keyCond} AND ${oldCond}`, [...keyVals, ...oldVals]) : [{}];
      if (!still.length) throw new ServiceError("Jemand hat die Zeile inzwischen ge\xE4ndert. Bitte neu laden.", 409);
      const setSql = Object.keys(ch.set).map((c) => `${q(c)} = ?`).join(", ");
      const setVals = Object.entries(ch.set).map(([c, v]) => dbValue(v, colOf.get(c)));
      statements.push(formatStatement(`UPDATE ${q(meta.name)} SET ${setSql} WHERE ${keyCond}`, [...setVals, ...keyVals]));
      await conn.query(`UPDATE ${q(meta.name)} SET ${setSql} WHERE ${keyCond}`, [...setVals, ...keyVals]);
      const [now2] = await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${keyCond}`, keyVals);
      before.push(snapRow(row));
      after.push(snapRow(now2));
    }
    const log = { at: now, memberId: actor.id, connection, table: meta.name, kind: "edit", statement: statements.join(";\n"), reason: mode.reason, rows: before.length, key: meta.key, before, after };
    return { commit: true, value: { log, writeId: await writeLogInTx(conn, log), before, after } };
  });
  const writeId = await writeLogAfter(out.log, out.writeId);
  const ms = Math.round(performance.now() - t0);
  await logQuery(db, actor, { kind: "write", statement: statements.join(";\n"), tableName: meta.name, rows: out.before.length, durationMs: ms, note: `\xC4nderung #${writeId} (Datagrid) \xB7 ${mode.reason}`, connection });
  return { writeId, rows: out.before.length, preview: preview(meta, out.before, out.after) };
}
function formatStatement(statement, values) {
  let i = 0;
  return statement.replace(/\?/g, () => {
    const v = values[i++];
    return v === null || v === void 0 ? "NULL" : typeof v === "number" || typeof v === "boolean" ? String(v) : `'${String(v).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
  });
}
async function undoWrite(db, actor, id, now = /* @__PURE__ */ new Date()) {
  const mode = await requireWriteMode(db, actor, now);
  const [w] = await db.select().from(dbWriteLog).where(eq(dbWriteLog.id, id));
  if (!w) throw new ServiceError("Diese \xC4nderung gibt es nicht.", 404);
  if (w.undoneAt) throw new ServiceError("Diese \xC4nderung ist schon zur\xFCckgenommen.", 409);
  if (w.kind === "undo") throw new ServiceError("Eine R\xFCcknahme l\xE4sst sich nicht zur\xFCcknehmen; bitte neu \xE4ndern.", 400);
  if (w.kind === "raw" || w.kind === "ddl") throw new ServiceError("Freie Anweisungen und Struktur\xE4nderungen haben keinen Vorher-Stand und lassen sich nicht zur\xFCcknehmen.", 400);
  const connection = DbConnectionParam.parse(w.connection);
  const meta = await tableMeta(connection, w.tableName);
  if (JSON.stringify(meta.key) !== JSON.stringify(w.keyColumns)) throw new ServiceError("Der Schl\xFCssel der Tabelle hat sich seither ge\xE4ndert.", 409);
  const colOf = new Map(meta.columns.map((c) => [c.name, c]));
  const before = w.before;
  const after = w.after;
  const t0 = performance.now();
  const result = await inTransaction(connection, async (conn) => {
    const expected = w.kind === "delete" ? [] : after;
    const keys = w.kind === "delete" ? before : after;
    if (keys.length) {
      const kw = keyWhere(meta, keys);
      const current = (await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${kw.where} FOR UPDATE`, kw.values)).map(snapRow);
      const byKey = new Map(current.map((r) => [keyOf(meta, r), r]));
      if (w.kind === "delete") {
        if (current.length) throw new ServiceError(`${current.length} der gel\xF6schten Zeilen gibt es inzwischen wieder (gleicher Schl\xFCssel). Nichts ge\xE4ndert.`, 409);
      } else {
        const moved = expected.filter((r) => !byKey.has(keyOf(meta, r)) || !sameRow(byKey.get(keyOf(meta, r)), r)).length;
        if (moved) throw new ServiceError(`${moved} ${moved === 1 ? "Zeile wurde" : "Zeilen wurden"} seither ge\xE4ndert oder gel\xF6scht. Nichts zur\xFCckgenommen.`, 409);
      }
    }
    if (w.kind === "insert" && after.length) {
      const kw = keyWhere(meta, after);
      await conn.query(`DELETE FROM ${q(meta.name)} WHERE ${kw.where}`, kw.values);
    }
    if (w.kind === "delete") {
      for (const r of before) {
        const cols = meta.columns.filter((c) => c.name in r);
        await conn.query(`INSERT INTO ${q(meta.name)} (${cols.map((c) => q(c.name)).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map((c) => unsnap(r[c.name], c)));
      }
    }
    if (w.kind === "update" || w.kind === "edit") {
      for (const r of before) {
        const cols = meta.columns.filter((c) => c.name in r && !meta.key.includes(c.name));
        const keyCond = meta.key.map((k) => `${q(k)} = ?`).join(" AND ");
        await conn.query(`UPDATE ${q(meta.name)} SET ${cols.map((c) => `${q(c.name)} = ?`).join(", ")} WHERE ${keyCond}`, [...cols.map((c) => unsnap(r[c.name], colOf.get(c.name))), ...meta.key.map((k) => unsnap(r[k], void 0))]);
      }
    }
    const log = { at: now, memberId: actor.id, connection, table: meta.name, kind: "undo", statement: `R\xFCckg\xE4ngig: \xC4nderung #${w.id}`, reason: mode.reason, rows: w.rows, key: meta.key, before: after, after: before, undoOf: w.id };
    const undoId2 = await writeLogInTx(conn, log);
    if (undoId2 !== null) await conn.query("UPDATE `db_write_log` SET `undone_at` = ?, `undone_by_id` = ? WHERE `id` = ?", [now, actor.id, w.id]);
    return { commit: true, value: { log, undoId: undoId2 } };
  });
  let undoId = result.undoId;
  if (undoId === null) {
    undoId = await writeLogAfter(result.log, null);
    await db.update(dbWriteLog).set({ undoneAt: now, undoneById: actor.id }).where(eq(dbWriteLog.id, w.id));
  }
  await logQuery(db, actor, { kind: "undo", statement: `R\xFCckg\xE4ngig: \xC4nderung #${w.id} (${w.kind} ${meta.name})`, tableName: meta.name, rows: w.rows, durationMs: Math.round(performance.now() - t0), note: mode.reason, connection });
  return { undoId, rows: w.rows };
}
const NO_UNDO = /* @__PURE__ */ new Set(["undo", "raw", "ddl"]);
async function loadWrites(db, actor, now = /* @__PURE__ */ new Date()) {
  const rows = await db.select({
    id: dbWriteLog.id,
    at: dbWriteLog.at,
    memberId: dbWriteLog.memberId,
    connection: dbWriteLog.connection,
    table: dbWriteLog.tableName,
    kind: dbWriteLog.kind,
    statement: dbWriteLog.statement,
    reason: dbWriteLog.reason,
    rows: dbWriteLog.rows,
    undoOf: dbWriteLog.undoOf,
    undoneAt: dbWriteLog.undoneAt,
    undoneById: dbWriteLog.undoneById
  }).from(dbWriteLog).orderBy(desc(dbWriteLog.id)).limit(50);
  const ids = [...new Set(rows.flatMap((r) => [r.memberId, r.undoneById]).filter((n) => !!n))];
  const names = new Map(ids.length ? (await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, ids))).map((m) => [m.id, m.callsign]) : []);
  const access = await loadWriteAccess(db, actor, now);
  return rows.map((r) => {
    var _a, _b, _c, _d;
    return {
      ...r,
      at: r.at.toISOString(),
      undoneAt: (_b = (_a = r.undoneAt) == null ? void 0 : _a.toISOString()) != null ? _b : null,
      callsign: r.memberId ? (_c = names.get(r.memberId)) != null ? _c : null : null,
      undoneBy: r.undoneById ? (_d = names.get(r.undoneById)) != null ? _d : null : null,
      canUndo: !!access.mode && !r.undoneAt && !NO_UNDO.has(r.kind)
    };
  });
}

export { DbEditInput as D, loadWrites as a, endWriteMode as b, DbWriteModeInput as c, DbWriteInput as d, editRows as e, forgetWritePool as f, saveWriters as g, DbWritersInput as h, loadWriteAccess as l, runWrite as r, startWriteMode as s, undoWrite as u };
//# sourceMappingURL=db-write.mjs.map
