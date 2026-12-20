import { d as defineEventHandler, r as requireMember, a as readValidatedBody, u as useDb } from '../../../../nitro/nitro.mjs';
import { D as DetailsSchema } from '../../../../_/mission-schemas.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as updateDetails } from '../../../../_/mission-create.mjs';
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
import '../../../../_/mission-admin.mjs';
import '../../../../_/radio.mjs';
import '../../../../_/modset.mjs';
import '../../../../_/workshop.mjs';
import '../../../../_/landing.mjs';
import '../../../../_/public-mission.mjs';
import '../../../../_/briefing-visibility.mjs';

const details_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, DetailsSchema.parse);
  await runService(() => updateDetails(useDb(), viewerOf(auth), idParam(event), body));
  return { ok: true };
});

export { details_post as default };
//# sourceMappingURL=details.post.mjs.map
