import { d as defineEventHandler, u as useDb, iq as setResponseHeaders, bI as useRuntimeConfig, iU as sendStream, G as createError } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, a as actorOf, r as runService } from '../../../../_/service.mjs';
import { PassThrough } from 'node:stream';
import { createGzip } from 'node:zlib';
import { w as writeBackup, r as recordBackup, a as assertCanBackup } from '../../../../_/db-backup.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

let running = false;
const index_get = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const db = useDb();
  const actor = actorOf(auth);
  await runService(() => assertCanBackup(db, actor));
  if (running) throw createError({ statusCode: 409, message: "Es l\xE4uft schon eine Sicherung. Bitte kurz warten.", data: { message: "Es l\xE4uft schon eine Sicherung. Bitte kurz warten." } });
  running = true;
  const now = /* @__PURE__ */ new Date();
  const stamp = now.toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  const sql = new PassThrough();
  const gzip = createGzip({ level: 6 });
  sql.pipe(gzip);
  setResponseHeaders(event, {
    "Content-Type": "application/gzip",
    "Content-Disposition": `attachment; filename="eudef-portal-${stamp}.sql.gz"`,
    "Cache-Control": "no-store"
  });
  void writeBackup(String(useRuntimeConfig(event).databaseUrl), sql, actor.callsign, now).then(async (stats) => {
    sql.end();
    await recordBackup(db, actor, stats, now);
  }).catch((e) => {
    console.error("[db-backup] abgebrochen:", e);
    gzip.destroy(e);
  }).finally(() => {
    running = false;
  });
  return sendStream(event, gzip);
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
