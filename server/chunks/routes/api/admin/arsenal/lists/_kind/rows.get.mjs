import { d as defineEventHandler, aV as requireAnyPermission, B as getValidatedQuery, H as getRouterParam, u as useDb, ad as useArmaEnv } from '../../../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../../../_/service.mjs';
import { z } from 'zod';
import { l as listKindOf, a as listCtx, e as listRows, f as LIST_SORTS } from '../../../../../../_/arsenal-lists.mjs';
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
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../../../../_/arsenal-admin.mjs';
import '../../../../../../_/arsenal-migrate.mjs';
import '../../../../../../_/weapon-classes.mjs';

const Query = z.object({
  /** Klassen kommagetrennt */
  klassen: z.string().max(4e3).default(""),
  q: z.string().max(100).default(""),
  stufe: z.coerce.number().int().min(0).max(7).optional(),
  doppelt: z.enum(["1", "0"]).optional(),
  arsenal: z.string().max(64).optional(),
  sort: z.enum(LIST_SORTS).optional(),
  ab: z.enum(["1", "0"]).optional(),
  page: z.coerce.number().int().min(1).max(1e4).default(1)
});
const rows_get = defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ["arsenal.view", "arsenal.edit"]);
  const query = await getValidatedQuery(event, Query.parse);
  return runService(async () => {
    var _a;
    const kind = listKindOf(getRouterParam(event, "kind"));
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser });
    return listRows(ctx, kind, {
      groups: query.klassen.split(",").map((x) => x.trim()).filter(Boolean),
      q: query.q,
      stage: (_a = query.stufe) != null ? _a : null,
      dup: query.doppelt === "1",
      loadout: query.arsenal || void 0,
      sort: query.sort,
      desc: query.ab === "1",
      page: query.page
    });
  });
});

export { rows_get as default };
//# sourceMappingURL=rows.get.mjs.map
