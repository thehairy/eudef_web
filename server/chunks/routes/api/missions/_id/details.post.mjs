import { d as defineEventHandler, r as readValidatedBody } from '../../../../nitro/nitro.mjs';
import { r as requireMember } from '../../../../_/auth.mjs';
import { D as DetailsSchema } from '../../../../_/mission-schemas.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { u as useDb } from '../../../../_/db.mjs';
import { u as updateDetails } from '../../../../_/mission-create.mjs';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'zod';
import '../../../../_/member-admin.mjs';
import '../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../_/mission-actions.mjs';
import '../../../../_/aar.mjs';
import '../../../../_/rank-times.mjs';
import '../../../../_/records.mjs';
import '../../../../_/unlock.mjs';
import '../../../../_/briefing.mjs';
import '../../../../_/mission-admin.mjs';
import '../../../../_/briefing-attachments.mjs';

const details_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, DetailsSchema.parse);
  await runService(() => updateDetails(useDb(), viewerOf(auth), idParam(event), body));
  return { ok: true };
});

export { details_post as default };
//# sourceMappingURL=details.post.mjs.map
