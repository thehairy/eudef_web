import { d as defineEventHandler, a as readValidatedBody, u as useDb, gj as NAV_VISIBILITIES, gk as NAV_LABEL_MAX } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as savePortalNavSettings } from '../../../_/portal-nav.mjs';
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
  order: z.array(z.string().max(200)).max(200),
  items: z.record(z.string().max(200), z.object({
    label: z.string().max(NAV_LABEL_MAX).optional(),
    visibility: z.enum(NAV_VISIBILITIES).optional()
  }))
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  const settings = await runService(() => savePortalNavSettings(useDb(), { id: auth.memberId, callsign: auth.card.callsign }, body));
  return { settings };
});

export { index_post as default };
//# sourceMappingURL=index14.post.mjs.map
