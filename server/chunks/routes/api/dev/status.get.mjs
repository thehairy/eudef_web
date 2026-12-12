import { d as defineEventHandler, u as useDb, jK as loadDeploySummary, jL as deployConfig, bk as githubConfig, kx as loadDbSummary, jM as rememberDeployNo, jN as buildInfo, kB as loadErrorSummary } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { a as loadJobsSummary } from '../../../_/dev-jobs.mjs';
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

const status_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  const [deploy, jobs, dbUsage] = await Promise.all([
    loadDeploySummary(db, githubConfig(event), deployConfig(event)).catch(() => null),
    // 04 Jobs: Zahl der scheiternden Jobs und ob der Takt läuft (aus der Datenbank, ohne GitHub)
    loadJobsSummary(db).then((j) => ({ failing: j.failing.length, tick: j.tick }), () => null),
    // 06 Datenbank: Migrationen vollständig? Anteil am Kontingent
    loadDbSummary(db).then((d) => ({ migrationsOk: d.migrations.ok, share: d.share }), () => null)
  ]);
  await rememberDeployNo(db, buildInfo().commit, deploy == null ? void 0 : deploy.liveNumber).catch(() => {
  });
  const errors = await loadErrorSummary(db).then((e) => ({ open: e.open, fresh: e.fresh }), () => null);
  return { deploy, jobs, errors, db: dbUsage };
});

export { status_get as default };
//# sourceMappingURL=status.get.mjs.map
