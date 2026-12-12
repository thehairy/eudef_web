import { d as defineEventHandler, Y as requirePermission, gj as runDueJobs, gi as JOBS, gk as useJobContext, G as createError } from '../../../../nitro/nitro.mjs';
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

const sync_post = defineEventHandler(async (event) => {
  await requirePermission(event, "teamspeak.manage");
  const [out] = await runDueJobs(await useJobContext(), /* @__PURE__ */ new Date(), JOBS.filter((j) => j.name === "teamspeak:sync"));
  if (!out) throw createError({ statusCode: 500 });
  if (out.status === "locked") return { status: "locked" };
  if (out.status === "error") return { status: "error", error: out.error };
  return { status: "ok", result: out.status === "ok" ? out.result : null };
});

export { sync_post as default };
//# sourceMappingURL=sync.post.mjs.map
