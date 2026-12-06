import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../../_/auth.mjs';
import { r as runService, a as actorOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { f as setOnboardingStep } from '../../../../_/member-admin.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/people.mjs';

const Body = z.object({ stepId: z.number().int().positive(), done: z.boolean() });
const onboarding_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "member.onboard");
  const { stepId, done } = await readValidatedBody(event, Body.parse);
  await runService(() => setOnboardingStep(useDb(), actorOf(auth), idParam(event), stepId, done));
  return { ok: true };
});

export { onboarding_post as default };
//# sourceMappingURL=onboarding.post.mjs.map
