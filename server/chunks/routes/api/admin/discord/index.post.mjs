import { d as defineEventHandler, Y as requirePermission, ch as readBody, d_ as saveMessageConfigs, u as useDb, d$ as parseMessageInput, e0 as MessagesInput } from '../../../../nitro/nitro.mjs';
import { r as runService, a as actorOf } from '../../../../_/service.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const index_post = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "discord.manage");
  const raw = await readBody(event);
  return { configs: await runService(() => saveMessageConfigs(useDb(), actorOf(auth), parseMessageInput(MessagesInput, raw))) };
});

export { index_post as default };
//# sourceMappingURL=index.post.mjs.map
