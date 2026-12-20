import { d as defineEventHandler, aV as requireAnyPermission, u as useDb, ad as useArmaEnv } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { r as requireArsenalLists, a as arsenalMigrationStatus } from '../../../../_/arsenal-migrate.mjs';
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
import '../../../../_/arsenal-admin.mjs';

const migration_get = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  const db = useDb();
  return runService(async () => {
    await requireArsenalLists(db, { id: auth.memberId, isSuperuser: auth.card.isSuperuser });
    return arsenalMigrationStatus(db, useArmaEnv());
  });
});

export { migration_get as default };
//# sourceMappingURL=migration.get.mjs.map
