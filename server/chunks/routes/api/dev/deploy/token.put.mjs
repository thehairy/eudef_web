import { d as defineEventHandler, a as readValidatedBody, cj as runGithub, lv as saveOwnDeployToken, u as useDb, c4 as githubConfig, c7 as useSecretKey, lw as DeployTokenInput } from '../../../../nitro/nitro.mjs';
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

const token_put = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, (b) => DeployTokenInput.parse(b));
  return runGithub(() => runService(() => saveOwnDeployToken(useDb(), actorOf(auth), githubConfig(event), useSecretKey(), body)));
});

export { token_put as default };
//# sourceMappingURL=token.put.mjs.map
