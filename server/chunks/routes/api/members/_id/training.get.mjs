import { d as defineEventHandler, r as requireMember, ma as dossierAccess, n0 as memberTraining, u as useDb, G as createError } from '../../../../nitro/nitro.mjs';
import { i as idParam } from '../../../../_/service.mjs';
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

const training_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const id = idParam(event);
  const access = dossierAccess(auth.permissions, auth.memberId === id, auth.card.isSuperuser);
  const data = await memberTraining(useDb(), id, access.can.milestones);
  if (!data) throw createError({ statusCode: 404, statusMessage: "Diese Person gibt es nicht." });
  return data;
});

export { training_get as default };
//# sourceMappingURL=training.get.mjs.map
