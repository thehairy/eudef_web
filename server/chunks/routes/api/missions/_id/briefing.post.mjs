import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb, aL as featureEnabled, pt as saveBriefing } from '../../../../nitro/nitro.mjs';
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

const Body = z.object({ data: z.record(z.string(), z.unknown()), reason: z.string().max(2e3).optional() });
const briefing_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const builder = await featureEnabled(db, "briefing.builder", { id: auth.memberId, isSuperuser: auth.card.isSuperuser });
  await runService(() => saveBriefing(db, viewerOf(auth), idParam(event), body.data, /* @__PURE__ */ new Date(), { builder, reason: body.reason }));
  return { ok: true };
});

export { briefing_post as default };
//# sourceMappingURL=briefing.post.mjs.map
