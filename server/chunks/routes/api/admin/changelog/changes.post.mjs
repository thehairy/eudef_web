import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb, bs as findDevChange, bn as useSecretKey, bk as githubConfig, G as createError, bt as ensureExtraChange, bu as loadChangeRefs, bv as ensureInboxPull } from '../../../../nitro/nitro.mjs';
import { z } from 'zod';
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

const Body = z.object({ repo: z.string().min(1).max(20), ref: z.string().min(1).max(40) });
const changes_post = defineEventHandler(async (event) => {
  var _a;
  await requirePermission(event, "changelog.edit");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const found = await findDevChange(db, githubConfig(event), useSecretKey(), body.repo, body.ref);
  if ("error" in found) throw createError({ statusCode: 404, message: found.error, data: { message: found.error } });
  const { change, extra, portal } = found;
  if (extra) {
    const id = await ensureExtraChange(db, extra, change);
    return { change: id, ref: (_a = (await loadChangeRefs(db, [id]))[id]) != null ? _a : null };
  }
  const pull = portal == null ? void 0 : portal.entries.find((p) => p.number === change.number);
  if (!pull) throw createError({ statusCode: 404, message: `PR ${change.label} ist nicht gemergt.`, data: { message: `PR ${change.label} ist nicht gemergt.` } });
  await ensureInboxPull(db, pull);
  return { number: pull.number };
});

export { changes_post as default };
//# sourceMappingURL=changes.post.mjs.map
