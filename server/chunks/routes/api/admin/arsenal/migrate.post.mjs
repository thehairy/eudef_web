import { d as defineEventHandler, a as readValidatedBody, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { r as requireArsenalLists, m as migrateArsenal } from '../../../../_/arsenal-migrate.mjs';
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

const Body = z.object({ backup: z.literal(true, { error: "Bitte zuerst die Arma-DB in Plesk sichern und das best\xE4tigen." }) });
const migrate_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  await readValidatedBody(event, Body.parse);
  const db = useDb();
  return runService(async () => {
    await requireArsenalLists(db, { id: auth.memberId, isSuperuser: true });
    return migrateArsenal(db, useArmaEnv(), actorOf(auth));
  });
});

export { migrate_post as default };
//# sourceMappingURL=migrate.post.mjs.map
