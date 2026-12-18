import { d as defineEventHandler, r as requireMember, G as createError, u as useDb } from '../../../nitro/nitro.mjs';
import { l as loadCalendarSettings } from '../../../_/mission-calendar.mjs';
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
import '../../../_/mission-admin.mjs';
import '../../../_/radio.mjs';

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  if (!auth.card.isSuperuser && !auth.permissions.includes("mission.manage")) throw createError({ statusCode: 403, statusMessage: "Keine Berechtigung" });
  return { settings: await loadCalendarSettings(useDb()) };
});

export { index_get as default };
//# sourceMappingURL=index19.get.mjs.map
