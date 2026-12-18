import { d as defineEventHandler, B as getValidatedQuery, u as useDb, c$ as loadCreditsSettings, d0 as loadRanks, b7 as role, d1 as creditAccounts, d2 as minRankKey } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import { z } from 'zod';
import { asc } from 'drizzle-orm';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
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

const Query = z.object({ q: z.string().max(64).optional() });
const index_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const q = await getValidatedQuery(event, Query.parse);
  const db = useDb();
  const [settings, ranks, roles, accounts] = await Promise.all([
    loadCreditsSettings(db),
    loadRanks(db),
    db.select({ id: role.id, name: role.name }).from(role).orderBy(asc(role.name)),
    creditAccounts(db, q)
  ]);
  const minKey = await minRankKey(db, settings);
  const min = ranks.list.find((r) => r.key === minKey);
  return {
    settings,
    minRank: min ? { id: min.id, name: min.name } : null,
    ranks: ranks.list.map((r) => ({ id: r.id, name: r.name, track: r.trackName, key: r.key })),
    roles,
    accounts
  };
});

export { index_get as default };
//# sourceMappingURL=index12.get.mjs.map
