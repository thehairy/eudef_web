import { d as defineEventHandler, u as useDb, c6 as syncSlotHolds, c7 as reconcileCredits, c8 as evaluateMilestones } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService } from '../../../../_/service.mjs';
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

const run_post = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  return runService(async () => {
    const holds = await syncSlotHolds(db);
    const res = await reconcileCredits(db);
    const ms = await evaluateMilestones(db);
    return { ...res, holdsPlaced: holds.placed, holdsReleased: holds.released, milestones: ms.paid, milestoneSum: ms.sum };
  });
});

export { run_post as default };
//# sourceMappingURL=run.post.mjs.map
