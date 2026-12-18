import { d as defineEventHandler, c3 as getQuery, j8 as deployConfigFor, cj as runGithub, lp as loadDeployState, u as useDb, c4 as githubConfig } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../_/service.mjs';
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

const index_get = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const force = getQuery(event).refresh === "1";
  const d = await deployConfigFor(event, auth.memberId);
  return runGithub(() => runService(() => loadDeployState(useDb(), githubConfig(event), d, Date.now(), force)));
});

export { index_get as default };
//# sourceMappingURL=index2.get.mjs.map
