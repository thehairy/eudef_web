import { D as DraftDataSchema } from '../../../_/draft-schema.mjs';
import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { r as runService, i as idParam } from '../../../_/service.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { z } from 'zod';
import { s as saveDraft } from '../../../_/mission-drafts.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';

const Body = z.object({ data: DraftDataSchema });
const _id__put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveDraft(useDb(), auth.memberId, idParam(event), body.data));
});

export { _id__put as default };
//# sourceMappingURL=_id_.put.mjs.map
