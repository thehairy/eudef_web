import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { z } from 'zod';
import { c as submitFeedback } from '../../../../_/event.mjs';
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
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/aar.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';

const Rating = z.number().int().min(1).max(5).nullable();
const Body = z.object({
  mission: Rating,
  zeus: Rating,
  team: Rating,
  lead: Rating,
  best: z.number().int().positive().nullable().default(null),
  bestWhy: z.string().max(512).default(""),
  worst: z.number().int().positive().nullable().default(null),
  worstWhy: z.string().max(512).default(""),
  good: z.string().max(2e3).default(""),
  change: z.string().max(2e3).default(""),
  other: z.string().max(2e3).default("")
});
const feedback_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => submitFeedback(useDb(), viewerOf(auth), idParam(event), body));
});

export { feedback_post as default };
//# sourceMappingURL=feedback.post.mjs.map
