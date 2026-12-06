import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { o as requireAuth } from '../../../_/auth.mjs';
import { r as runService } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { r as requestInterview, f as INTERVIEW_MAX_OPTIONS } from '../../../_/interviews.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

const Body = z.object({
  options: z.array(z.iso.datetime()).min(1, "Bitte w\xE4hle mindestens einen Termin.").max(INTERVIEW_MAX_OPTIONS),
  note: z.string().max(500).optional().default("")
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["guest", "claim_pending", "locked"]);
  const body = await readValidatedBody(event, Body.parse);
  const id = await runService(() => {
    var _a, _b;
    return requestInterview(useDb(), { discordId: auth.discordId, discordName: (_b = (_a = auth.discord) == null ? void 0 : _a.name) != null ? _b : "" }, body);
  });
  return { id };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
