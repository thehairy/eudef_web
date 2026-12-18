import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, bo as saveCandidateRule, u as useDb, bp as CANDIDATE_REVIEWERS } from '../../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../../_/service.mjs';
import { z } from 'zod';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const Kind = z.enum(CANDIDATE_REVIEWERS);
const Body = z.object({
  form: z.enum(["none", "full", "simple"]),
  optional: z.boolean().default(false),
  reviewers: z.array(Kind).max(CANDIDATE_REVIEWERS.length).default([]),
  required: z.array(Kind).max(CANDIDATE_REVIEWERS.length).default([]),
  events: z.number().int().min(0).max(100).nullable().default(null),
  roles: z.array(z.number().int().positive()).max(200).default([]),
  areas: z.array(z.number().int().positive()).max(100).default([])
});
const _id__post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "ranks.edit");
  const body = await readValidatedBody(event, Body.parse);
  await runService(() => saveCandidateRule(useDb(), viewerOf(auth), idParam(event), body));
  return { ok: true };
});

export { _id__post as default };
//# sourceMappingURL=_id_.post.mjs.map
