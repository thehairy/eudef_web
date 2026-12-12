import { d as defineEventHandler, H as getRouterParam, G as createError, u as useDb } from '../../../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../../../../_/service.mjs';
import { h as deletePullReview } from '../../../../../../../_/github-pull-reviews.mjs';
import 'unhead/server';
import '../../../../../../../_/vue.mjs';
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

const _id__delete = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const n = Number(getRouterParam(event, "n"));
  const id = Number(getRouterParam(event, "id"));
  if (!Number.isInteger(n) || n < 1 || !Number.isInteger(id) || id < 1) throw createError({ statusCode: 400, message: "Ung\xFCltige Anfrage." });
  return runService(() => deletePullReview(useDb(), actorOf(auth), n, id));
});

export { _id__delete as default };
//# sourceMappingURL=_id_.delete.mjs.map
