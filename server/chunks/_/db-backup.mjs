import { once } from 'node:events';
import { iV as createDb, fg as saveSetting, L as auditLog, V as setting, iW as loadWriterIds, F as ServiceError } from '../nitro/nitro.mjs';
import { eq } from 'drizzle-orm';

const BACKUP_STRUCTURE_ONLY = /* @__PURE__ */ new Set(["session"]);
const LAST_KEY = "dev.lastBackup";
const INSERT_CHARS = 512 * 1024;
const NUMERIC = /* @__PURE__ */ new Set(["tinyint", "smallint", "mediumint", "int", "integer", "bigint", "decimal", "numeric", "float", "double", "real", "year"]);
const BINARY = /* @__PURE__ */ new Set(["binary", "varbinary", "tinyblob", "blob", "mediumblob", "longblob", "bit", "geometry", "point", "linestring", "polygon"]);
function columnKind(dataType) {
  const t = dataType.toLowerCase();
  return NUMERIC.has(t) ? "num" : BINARY.has(t) ? "bin" : "text";
}
function sqlLiteral(raw, kind) {
  if (raw === null) return "NULL";
  if (kind === "bin") return raw.length ? `0x${raw.toString("hex")}` : "''";
  if (kind === "num") {
    const v = raw.toString("latin1");
    if (/^-?[\d.e+-]+$/i.test(v)) return v;
  }
  return quote(raw.toString("utf8"));
}
const ESCAPES = { "\0": "\\0", "\b": "\\b", "	": "\\t", "\n": "\\n", "\r": "\\r", "": "\\Z", '"': '\\"', "'": "\\'", "\\": "\\\\" };
function quote(text) {
  return `'${text.replace(/[\0\b\t\n\r\x1A"'\\]/g, (c) => ESCAPES[c])}'`;
}
const ident = (name) => `\`${name.replace(/`/g, "``")}\``;
async function canBackup(db, actor) {
  const writers = await loadWriterIds(db);
  return writers.length === 0 || writers.includes(actor.id);
}
async function assertCanBackup(db, actor) {
  if (!await canBackup(db, actor)) throw new ServiceError("Sicherungen ziehen nur Personen auf der Schreib-Liste der Datenbank (06 Datenbank \u203A Protokoll/Schreiben).", 403);
}
async function writeBackup(url, out, label, now = /* @__PURE__ */ new Date(), only) {
  var _a, _b;
  const started = Date.now();
  const { pool } = createDb({ url, connectionLimit: 1 });
  let bytes = 0;
  const put = async (text) => {
    bytes += Buffer.byteLength(text);
    if (!out.write(text)) await once(out, "drain");
  };
  let tables = 0;
  let rows = 0;
  try {
    const conn = await pool.getConnection();
    try {
      await conn.query("SET SESSION time_zone = '+00:00'");
      await conn.query("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ");
      await conn.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
      const [[info]] = await conn.query("SELECT DATABASE() AS db, VERSION() AS v");
      const [list] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
      const names = list.map((r) => Object.values(r)[0]).filter((n) => !only || only.includes(n)).sort();
      await put([
        `-- EUDEF-Portal: Sicherung der Datenbank ${(_a = info == null ? void 0 : info.db) != null ? _a : "?"} (${(_b = info == null ? void 0 : info.v) != null ? _b : "?"})`,
        `-- Erstellt ${now.toISOString()} von ${label}, ${names.length} Tabellen, Zeiten in UTC`,
        "-- Einspielen: phpMyAdmin \u203A Importieren, oder: mysql -u BENUTZER -p DATENBANK < datei.sql",
        `-- Anmeldesitzungen (${[...BACKUP_STRUCTURE_ONLY].join(", ")}) nur als Struktur: nach dem Einspielen neu anmelden.`,
        "",
        "SET NAMES utf8mb4;",
        "SET time_zone = '+00:00';",
        "SET FOREIGN_KEY_CHECKS = 0;",
        "SET UNIQUE_CHECKS = 0;",
        "SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';",
        ""
      ].join("\n"));
      for (const name of names) {
        const [[create]] = await conn.query(`SHOW CREATE TABLE ${ident(name)}`);
        const ddl = create == null ? void 0 : create["Create Table"];
        if (!ddl) continue;
        tables++;
        await put(`
-- Tabelle ${name}
DROP TABLE IF EXISTS ${ident(name)};
${ddl};
`);
        if (BACKUP_STRUCTURE_ONLY.has(name)) continue;
        let head = "";
        let chunk = [];
        let size = 0;
        const flush = async () => {
          if (!chunk.length) return;
          await put(`${head}
${chunk.join(",\n")};
`);
          chunk = [];
          size = 0;
        };
        const [cols] = await conn.query(
          "SELECT COLUMN_NAME AS name, DATA_TYPE AS type, EXTRA AS extra FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
          [name]
        );
        const insertable = cols.filter((c) => {
          var _a2;
          return !/\b(?:VIRTUAL|STORED) GENERATED\b/i.test((_a2 = c.extra) != null ? _a2 : "");
        });
        if (!insertable.length) continue;
        const kinds = new Map(insertable.map((c) => [c.name, columnKind(c.type)]));
        const list2 = insertable.map((c) => ident(c.name)).join(", ");
        head = `INSERT INTO ${ident(name)} (${list2}) VALUES`;
        const core = conn.connection;
        const stream = core.query({
          sql: `SELECT ${list2} FROM ${ident(name)}`,
          rowsAsArray: true,
          typeCast: (field) => {
            var _a2;
            return sqlLiteral(field.buffer(), (_a2 = kinds.get(field.name)) != null ? _a2 : "text");
          }
        }).stream({ highWaterMark: 200 });
        for await (const row of stream) {
          const values = `(${row.join(", ")})`;
          chunk.push(values);
          size += values.length;
          rows++;
          if (size >= INSERT_CHARS) await flush();
        }
        await flush();
      }
      await conn.query("COMMIT");
      await put("\nSET FOREIGN_KEY_CHECKS = 1;\nSET UNIQUE_CHECKS = 1;\n-- Ende der Sicherung\n");
    } finally {
      conn.release();
    }
  } finally {
    await pool.end().catch(() => {
    });
  }
  return { tables, rows, bytes, ms: Date.now() - started };
}
async function lastBackup(db) {
  var _a, _b, _c, _d;
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, LAST_KEY));
  const v = row == null ? void 0 : row.value;
  return (v == null ? void 0 : v.at) ? { at: v.at, by: String((_a = v.by) != null ? _a : "?"), tables: Number((_b = v.tables) != null ? _b : 0), rows: Number((_c = v.rows) != null ? _c : 0), bytes: Number((_d = v.bytes) != null ? _d : 0) } : null;
}
async function recordBackup(db, actor, stats, now = /* @__PURE__ */ new Date()) {
  await saveSetting(db, actor.id, LAST_KEY, { at: now.toISOString(), by: actor.callsign, tables: stats.tables, rows: stats.rows, bytes: stats.bytes });
  await db.insert(auditLog).values({ actorId: actor.id, action: "db.backup", entity: "database", entityId: null, data: { ...stats } });
}

export { assertCanBackup as a, canBackup as c, lastBackup as l, recordBackup as r, writeBackup as w };
//# sourceMappingURL=db-backup.mjs.map
