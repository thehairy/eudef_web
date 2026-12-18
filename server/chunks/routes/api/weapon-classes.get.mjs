import { d as defineEventHandler, r as requireMember, u as useDb, ad as useArmaEnv } from '../../nitro/nitro.mjs';
import { r as runService } from '../../_/service.mjs';
import { w as weaponClassList } from '../../_/weapon-classes.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const weaponClasses_get = defineEventHandler(async (event) => {
  await requireMember(event);
  return runService(() => weaponClassList(useDb(), useArmaEnv()));
});

export { weaponClasses_get as default };
//# sourceMappingURL=weapon-classes.get.mjs.map
