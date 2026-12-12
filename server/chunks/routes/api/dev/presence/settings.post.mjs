import { d as defineEventHandler, a as readValidatedBody, l0 as savePresenceSettings, u as useDb } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../_/service.mjs';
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

const body = z.object({ place: z.boolean(), log: z.boolean() });
const settings_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const value = await readValidatedBody(event, body.parse);
  return { settings: await savePresenceSettings(useDb(), auth.memberId, value) };
});

export { settings_post as default };
//# sourceMappingURL=settings.post.mjs.map
