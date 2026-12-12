import { d as defineEventHandler, H as getRouterParam, G as createError, bj as getQuery, hn as deployConfigFor, bz as runGithub, bk as githubConfig } from '../../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../../../../_/service.mjs';
import { e as mergeRunStatus } from '../../../../../../_/github-pull-reviews.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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

const merge_get = defineEventHandler(async (event) => {
  var _a;
  const auth = await requireSuperuser(event);
  const n = Number(getRouterParam(event, "n"));
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: "Ung\xFCltige PR-Nummer." });
  const uuid = String((_a = getQuery(event).uuid) != null ? _a : "");
  const d = await deployConfigFor(event, auth.memberId);
  return runGithub(() => runService(() => mergeRunStatus(githubConfig(event), d, n, uuid)));
});

export { merge_get as default };
//# sourceMappingURL=merge.get.mjs.map
