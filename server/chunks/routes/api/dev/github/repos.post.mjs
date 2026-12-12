import { d as defineEventHandler, a as readValidatedBody, ki as RepoAction, kj as githubRepoAction, u as useDb, bn as useSecretKey, bk as githubConfig } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const repos_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, RepoAction.parse);
  return runService(() => githubRepoAction(useDb(), actorOf(auth), body, { base: githubConfig(event), secretKey: useSecretKey() }));
});

export { repos_post as default };
//# sourceMappingURL=repos.post.mjs.map
