import { D as DraftDataSchema } from '../../../_/draft-schema.mjs';
import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as saveDraft } from '../../../_/mission-drafts.mjs';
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

const Body = z.object({ data: DraftDataSchema });
const _id__put = defineEventHandler(async (event) => {
  const auth = await requirePermission(event, "mission.create");
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => saveDraft(useDb(), auth.memberId, idParam(event), body.data));
});

export { _id__put as default };
//# sourceMappingURL=_id_.put.mjs.map
