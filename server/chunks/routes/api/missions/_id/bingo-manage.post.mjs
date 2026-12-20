import { d as defineEventHandler, r as requireMember, G as createError, a as readValidatedBody, pp as bingoManageMark, u as useDb } from '../../../../nitro/nitro.mjs';
import { r as runService, i as idParam, v as viewerOf } from '../../../../_/service.mjs';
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

const Body = z.object({ memberId: z.number().int().positive(), ref: z.string().max(24), on: z.boolean() });
const bingoManage_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  if (auth.viewAs) throw createError({ statusCode: 403, statusMessage: "In \u201EAls Mitglied ansehen\u201C nur lesen" });
  const body = await readValidatedBody(event, Body.parse);
  return runService(() => bingoManageMark(useDb(), idParam(event), viewerOf(auth), body));
});

export { bingoManage_post as default };
//# sourceMappingURL=bingo-manage.post.mjs.map
