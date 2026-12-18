import { aF as ARSENAL_LIST_KINDS, F as ServiceError, ao as q, d as defineEventHandler, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { o as checkGroup, p as checkName, q as checkStage, r as checkZuordnung, t as arma, v as specOf, w as addLoadoutNames, x as audit, a as listCtx } from '../../../../_/arsenal-lists.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../_/arsenal-admin.mjs';
import '../../../../_/arsenal-migrate.mjs';
import '../../../../_/weapon-classes.mjs';

const SCRIPT_IMPORT_MAX = 2e4;
const CHUNK = 200;
const NOTE_MAX = 2e3;
const lower = (v) => v.toLowerCase();
async function importScriptTables(db, ctx, actor, input) {
  const parts = ARSENAL_LIST_KINDS.filter((k) => input[k] !== void 0);
  if (!parts.length) throw new ServiceError("Bitte mindestens eine Tabelle w\xE4hlen.", 400);
  for (const kind of parts) {
    const rows = input[kind];
    if (rows.length > SCRIPT_IMPORT_MAX) throw new ServiceError(`H\xF6chstens ${SCRIPT_IMPORT_MAX} Zeilen je Tabelle.`, 400);
    for (const r of rows) {
      checkGroup(kind, r.group);
      checkName(r.name);
      if (kind === "weapons") checkStage(r.stufe);
      if (kind === "loadouts") checkZuordnung(r.zuordnung);
    }
  }
  checkZuordnung(input.arsenals);
  const { settings, pool } = ctx;
  return arma(async () => {
    var _a, _b, _c;
    const specs = await Promise.all(parts.map((k) => specOf(pool, settings, k)));
    const result = [];
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const spec of specs) {
        const t = q(spec.table);
        const keyOf = (group, name) => spec.perGroup ? `${lower(group)}\0${lower(name)}` : lower(name);
        const taken = /* @__PURE__ */ new Set();
        let deleted = 0;
        if (input.mode === "replace") {
          const [del] = await conn.query(`DELETE FROM ${t}`);
          deleted = del.affectedRows;
        } else {
          const [have] = await conn.query(`SELECT ${q(spec.group)} AS g, ${q(spec.name)} AS n FROM ${t}`);
          for (const h of have) taken.add(keyOf(String((_a = h.g) != null ? _a : ""), String((_b = h.n) != null ? _b : "")));
        }
        const cols = [spec.group, spec.name];
        if (spec.has("Beschreibung")) cols.push("Beschreibung");
        if (spec.hasStage) cols.push("Stufe");
        if (spec.hasZuordnung) cols.push("Zuordnung");
        if (spec.has("created_by")) cols.push("created_by");
        if (spec.has("updated_by")) cols.push("updated_by");
        const values = [];
        let skipped = 0;
        for (const r of input[spec.kind]) {
          const k = keyOf(r.group, r.name);
          if (taken.has(k)) {
            skipped++;
            continue;
          }
          taken.add(k);
          values.push(cols.map((c) => {
            var _a2, _b2, _c2;
            if (c === spec.group) return r.group;
            if (c === spec.name) return r.name;
            if (c === "Beschreibung") return ((_a2 = r.beschreibung) == null ? void 0 : _a2.trim().slice(0, NOTE_MAX)) || null;
            if (c === "Stufe") return (_b2 = r.stufe) != null ? _b2 : 0;
            if (c === "Zuordnung") return ((_c2 = r.zuordnung) == null ? void 0 : _c2.length) ? [...new Set(r.zuordnung)].join(",") : null;
            return actor.callsign;
          }));
        }
        for (let i = 0; i < values.length; i += CHUNK) {
          await conn.query(`INSERT INTO ${t} (${cols.map(q).join(", ")}) VALUES ?`, [values.slice(i, i + CHUNK)]);
        }
        result.push({ kind: spec.kind, table: spec.table, deleted, inserted: values.length, skipped });
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback().catch(() => {
      });
      throw e;
    } finally {
      conn.release();
    }
    const arsenalsAdded = ((_c = input.arsenals) == null ? void 0 : _c.length) ? await addLoadoutNames(db, actor, input.arsenals, "Aus dem Script importiert") : [];
    await audit(db, actor, "arsenal.list.import", settings.prefix, { mode: input.mode, parts: result, arsenalsAdded });
    return { parts: result, arsenalsAdded };
  });
}

const Name = z.string().trim().min(1).max(64);
const Row = z.object({
  group: Name,
  name: z.string().trim().min(1).max(255),
  beschreibung: z.string().max(2e3).nullable().optional(),
  stufe: z.number().int().min(0).max(7).optional(),
  zuordnung: z.array(Name).max(200).optional()
});
const Rows = z.array(Row).max(SCRIPT_IMPORT_MAX).optional();
const Body = z.object({
  mode: z.enum(["add", "replace"]),
  backup: z.boolean().optional(),
  confirm: z.string().max(20).optional(),
  weapons: Rows,
  items: Rows,
  loadouts: Rows,
  arsenals: z.array(Name).max(200).optional()
}).superRefine((b, ctx) => {
  var _a;
  if (b.mode !== "replace") return;
  if (b.backup !== true) ctx.addIssue({ code: "custom", path: ["backup"], message: "Bitte zuerst die Arma-DB in Plesk sichern und das best\xE4tigen." });
  if (((_a = b.confirm) == null ? void 0 : _a.trim()) !== "IMPORTIEREN") ctx.addIssue({ code: "custom", path: ["confirm"], message: "Zur Best\xE4tigung IMPORTIEREN eintippen." });
});
const scriptImport_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => {
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: true });
    return importScriptTables(useDb(), ctx, actorOf(auth), body);
  });
});

export { scriptImport_post as default };
//# sourceMappingURL=script-import.post.mjs.map
