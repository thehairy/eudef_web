import { d as defineEventHandler, Y as requirePermission, u as useDb, gr as loadRotationSettings, aY as loadMaster } from '../../../nitro/nitro.mjs';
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
  await requirePermission(event, "mission.manage");
  const db = useDb();
  const [settings, master] = await Promise.all([loadRotationSettings(db), loadMaster(db)]);
  return {
    settings,
    roles: master.roleList.filter((r) => !r.disabled).map((r) => ({ id: r.id, name: r.name, areaId: r.areaId, lead: master.leadRoleIds.has(r.id) })),
    areas: master.areas.map((a) => ({ id: a.id, code: a.code, name: a.name }))
  };
});

export { index_get as default };
//# sourceMappingURL=index24.get.mjs.map
