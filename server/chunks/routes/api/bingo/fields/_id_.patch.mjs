import { d as defineEventHandler, r as requireMember, a as readValidatedBody, ii as updateBingoField, u as useDb, ij as BINGO_TEXT_MAX } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const Body = z.object({ text: z.string().max(BINGO_TEXT_MAX + 20), subjectId: z.number().int().positive().nullable() });
const _id__patch = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => updateBingoField(useDb(), viewerOf(auth), idParam(event), body));
});

export { _id__patch as default };
//# sourceMappingURL=_id_.patch.mjs.map
