import { d as defineEventHandler, I as requireAuth, a as readValidatedBody, lU as requestInterview, u as useDb, lV as INTERVIEW_MAX_OPTIONS } from '../../../nitro/nitro.mjs';
import { r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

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
