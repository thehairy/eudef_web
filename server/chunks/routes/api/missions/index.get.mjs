import { d as defineEventHandler, r as requireMember, u as useDb, G as createError } from '../../../nitro/nitro.mjs';
import { i as idParam } from '../../../_/service.mjs';
import { m as missionPage } from '../../../_/mission-view.mjs';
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
import '../../../_/radio.mjs';
import '../../../_/briefing-visibility.mjs';
import '../../../_/landing.mjs';
import '../../../_/public-mission.mjs';

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const page = await missionPage(useDb(), idParam(event), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser });
  if (!page) throw createError({ statusCode: 404, statusMessage: "Mission nicht gefunden" });
  return page;
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
