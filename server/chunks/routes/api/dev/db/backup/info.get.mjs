import { d as defineEventHandler, u as useDb } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, a as actorOf } from '../../../../../_/service.mjs';
import { l as lastBackup, c as canBackup } from '../../../../../_/db-backup.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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

const info_get = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const db = useDb();
  return { allowed: await canBackup(db, actorOf(auth)), last: await lastBackup(db) };
});

export { info_get as default };
//# sourceMappingURL=info.get.mjs.map
