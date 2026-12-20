import { d as defineEventHandler, r as requireMember, c3 as getQuery, qU as normalizeMapPhase, k7 as setResponseHeaders, u as useDb, cs as useRuntimeConfig } from '../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../_/service.mjs';
import { p as planopsPreview, m as missionMapRef } from '../../../../_/tacmap-preview.mjs';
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
import '../../../../_/briefing-visibility.mjs';

const mapPreview_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const q = getQuery(event);
  const phase = normalizeMapPhase(q.phase);
  const refresh = q.refresh === "1" && (auth.permissions.includes("mission.manage") || auth.permissions.includes("mission.create"));
  const img = await runService(async () => planopsPreview(await missionMapRef(useDb(), idParam(event), { member: auth }), phase, { refresh, base: useRuntimeConfig().planops.base }));
  setResponseHeaders(event, {
    "Content-Type": img.mime,
    "Cache-Control": "private, max-age=300",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff"
  });
  return img.data;
});

export { mapPreview_get as default };
//# sourceMappingURL=map-preview.get.mjs.map
