import { d as defineEventHandler, u as useDb, jK as loadDeploySummary, jL as deployConfig, bk as githubConfig, jM as rememberDeployNo, jN as buildInfo, jO as loadErrorList } from '../../../nitro/nitro.mjs';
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
  await requireSuperuser(event);
  const db = useDb();
  const deploy = await loadDeploySummary(db, githubConfig(event), deployConfig(event)).catch(() => null);
  await rememberDeployNo(db, buildInfo().commit, deploy == null ? void 0 : deploy.liveNumber).catch(() => {
  });
  return runService(() => loadErrorList(db));
});

export { index_get as default };
//# sourceMappingURL=index3.get.mjs.map
