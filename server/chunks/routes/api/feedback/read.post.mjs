import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { m as markFeedbackRead } from '../../../_/feedback-admin.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';

const Body = z.object({ ids: z.array(z.number().int().positive()).max(200).default([]) });
const read_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return markFeedbackRead(useDb(), auth.memberId, body.ids);
});

export { read_post as default };
//# sourceMappingURL=read.post.mjs.map
