import { d as defineEventHandler, a as readValidatedBody, hn as deployConfigFor, bz as runGithub, jA as deployAction, u as useDb, bk as githubConfig, jB as DeployAction } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../_/service.mjs';
import { s as siteOrigin } from '../../../_/site-origin.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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

const index_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, (b) => DeployAction.parse(b));
  const d = await deployConfigFor(event, auth.memberId);
  return runGithub(() => runService(() => deployAction(useDb(), actorOf(auth), githubConfig(event), d, body, /* @__PURE__ */ new Date(), siteOrigin(event))));
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
