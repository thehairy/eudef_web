import { d as defineEventHandler, H as getRouterParam, G as createError, bx as readBody, hn as deployConfigFor, bz as runGithub, u as useDb, bk as githubConfig } from '../../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../../../_/service.mjs';
import { M as MergeBody, f as mergePull } from '../../../../../../_/github-pull-reviews.mjs';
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

const merge_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const n = Number(getRouterParam(event, "n"));
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: "Ung\xFCltige PR-Nummer." });
  const parsed = MergeBody.safeParse(await readBody(event));
  if (!parsed.success) throw createError({ statusCode: 400, message: "Ung\xFCltige Anfrage: Stand des PRs fehlt. Bitte neu laden." });
  const body = parsed.data;
  const d = await deployConfigFor(event, auth.memberId);
  return runGithub(() => runService(() => mergePull(useDb(), actorOf(auth), githubConfig(event), d, n, body)));
});

export { merge_post as default };
//# sourceMappingURL=merge.post.mjs.map
