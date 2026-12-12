import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, p1 as setMissionSkillPass, u as useDb, v as useSkilltreeEnv } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.object({
  skillId: z.number().int().positive(),
  memberIds: z.array(z.number().int().positive()).min(1).max(200),
  passed: z.boolean()
});
const skills_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "training.milestones");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => setMissionSkillPass(useDb(), useSkilltreeEnv(), viewerOf(auth), idParam(event), body));
});

export { skills_post as default };
//# sourceMappingURL=skills.post.mjs.map
