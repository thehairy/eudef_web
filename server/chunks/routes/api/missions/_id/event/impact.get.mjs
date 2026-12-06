import { d as defineEventHandler } from '../../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, i as idParam } from '../../../../../_/service.mjs';
import { u as useDb } from '../../../../../_/db.mjs';
import { e as eventDeletionImpact } from '../../../../../_/event-delete.mjs';
import 'unhead/server';
import '../../../../../_/vue.mjs';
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
import '../../../../../_/auth.mjs';
import 'drizzle-orm';
import '../../../../../_/member-admin.mjs';
import '../../../../../_/people.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../../../_/aar.mjs';
import '../../../../../_/rank-times.mjs';
import '../../../../../_/records.mjs';
import '../../../../../_/unlock.mjs';

const impact_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  return runService(() => eventDeletionImpact(useDb(), { missionId: idParam(event) }));
});

export { impact_get as default };
//# sourceMappingURL=impact.get.mjs.map
