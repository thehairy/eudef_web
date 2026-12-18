import { d as defineEventHandler, aV as requireAnyPermission, hW as checkMemberSkilltree, u as useDb, v as useSkilltreeEnv } from '../../../../../../nitro/nitro.mjs';
import { r as runService, i as idParam } from '../../../../../../_/service.mjs';
import 'unhead/server';
import '../../../../../../_/vue.mjs';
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

const check_post = defineEventHandler(async (event) => {
  await requireAnyPermission(event, ["skilltree.manage", "training.milestones"]);
  return runService(() => checkMemberSkilltree(useDb(), useSkilltreeEnv(), idParam(event, "memberId")));
});

export { check_post as default };
//# sourceMappingURL=check.post.mjs.map
