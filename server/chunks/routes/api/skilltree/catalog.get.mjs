import { d as defineEventHandler, r as requireMember, gh as skilltreeCatalog, u as useDb, v as useSkilltreeEnv } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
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

const catalog_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const res = await runService(() => skilltreeCatalog(useDb(), useSkilltreeEnv(), auth.memberId));
  return { projects: res.projects.map((p) => ({ projectId: p.projectId, name: p.name, areaId: p.areaId, skills: p.skills, error: p.error })) };
});

export { catalog_get as default };
//# sourceMappingURL=catalog.get.mjs.map
