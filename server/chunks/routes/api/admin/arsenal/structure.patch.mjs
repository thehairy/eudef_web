import { d as defineEventHandler, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { r as requireArsenalLists, s as setArsenalStructure } from '../../../../_/arsenal-migrate.mjs';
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
import '../../../../_/arsenal-admin.mjs';

const Body = z.object({ structure: z.enum(["v1", "v2"]) });
const structure_patch = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  return runService(async () => {
    await requireArsenalLists(db, { id: auth.memberId, isSuperuser: true });
    const settings = await setArsenalStructure(db, useArmaEnv(), actorOf(auth), body.structure);
    return { structure: settings.structure };
  });
});

export { structure_patch as default };
//# sourceMappingURL=structure.patch.mjs.map
