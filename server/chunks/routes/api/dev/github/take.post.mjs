import { d as defineEventHandler, a as readValidatedBody, u as useDb, bs as findDevChange, bn as useSecretKey, bk as githubConfig, G as createError, bt as ensureExtraChange, bB as changelogInboxAction, F as ServiceError, bv as ensureInboxPull } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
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
const take_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const found = await findDevChange(db, githubConfig(event), useSecretKey(), body.repo, body.ref);
  if ("error" in found) throw createError({ statusCode: 404, message: found.error, data: { message: found.error } });
  const { change, extra, portal } = found;
  return runService(async () => {
    if (extra) {
      const id = await ensureExtraChange(db, extra, change);
      return changelogInboxAction(db, actorOf(auth), { op: "take", change: id });
    }
    const pull = portal == null ? void 0 : portal.entries.find((p) => p.number === change.number);
    if (!pull) throw new ServiceError(`PR ${change.label} ist nicht gemergt.`, 404);
    await ensureInboxPull(db, pull);
    return changelogInboxAction(db, actorOf(auth), { op: "take", number: pull.number });
  });
});

export { take_post as default };
//# sourceMappingURL=take.post.mjs.map
