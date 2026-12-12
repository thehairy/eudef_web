import { d as defineEventHandler, r as requireMember, a as readValidatedBody, pz as SubscriptionInput, pA as subscribe, i2 as describeDevice, i3 as getHeader, u as useDb } from '../../../nitro/nitro.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const subscribe_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, SubscriptionInput.parse);
  return subscribe(useDb(), auth.memberId, { ...body, label: describeDevice(getHeader(event, "user-agent")).slice(0, 80) });
});

export { subscribe_post as default };
//# sourceMappingURL=subscribe.post.mjs.map
