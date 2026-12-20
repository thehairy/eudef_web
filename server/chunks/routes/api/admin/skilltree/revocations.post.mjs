import { d as defineEventHandler, aV as requireAnyPermission, ch as readBody, i7 as applySkilltreeRevocations, v as useSkilltreeEnv, u as useDb } from '../../../../nitro/nitro.mjs';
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

const Pick = z.object({ memberId: z.number().int().positive(), projectId: z.string().min(1).max(128), kind: z.enum(["badge", "skill"]), ref: z.string().min(1).max(128) });
const Body = z.object({ apply: z.array(Pick).min(1).max(2e3) });
const revocations_post = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["skilltree.manage", "training.milestones"]);
  const { apply } = Body.parse(await readBody(event));
  return applySkilltreeRevocations(useDb(), useSkilltreeEnv(), auth.memberId, apply);
});

export { revocations_post as default };
//# sourceMappingURL=revocations.post.mjs.map
