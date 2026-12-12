import { d as defineEventHandler, a as readValidatedBody, l6 as startViewAs, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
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

const Body = z.object({ memberId: z.number().int().positive() });
const start_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  const info = await runService(() => startViewAs(useDb(), { ...actorOf(auth), isSuperuser: auth.card.isSuperuser }, auth.session, body.memberId));
  return { callsign: info.callsign, until: info.until.toISOString() };
});

export { start_post as default };
//# sourceMappingURL=start.post.mjs.map
