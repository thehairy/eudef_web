import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, gU as saveTsChannels, u as useDb } from '../../../../nitro/nitro.mjs';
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

const Body = z.object({ ingameChannelIds: z.array(z.number().int().nonnegative()).max(200), includeSubchannels: z.boolean() });
const channels_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "teamspeak.manage");
  const body = await readValidatedBody(event, Body.parse);
  await saveTsChannels(useDb(), { id: auth.memberId }, body);
  return { ok: true };
});

export { channels_post as default };
//# sourceMappingURL=channels.post.mjs.map
