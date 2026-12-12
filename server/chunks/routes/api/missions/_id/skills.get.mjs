import { d as defineEventHandler, r as requireMember, p0 as missionSkillData, u as useDb, v as useSkilltreeEnv } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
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

const skills_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  return runService(() => missionSkillData(useDb(), useSkilltreeEnv(), viewerOf(auth), idParam(event)));
});

export { skills_get as default };
//# sourceMappingURL=skills.get.mjs.map
