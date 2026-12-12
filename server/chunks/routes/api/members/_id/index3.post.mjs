import { d as defineEventHandler, r as requireMember, G as createError, a as readValidatedBody, u as useDb, mR as addRecordEntry } from '../../../../nitro/nitro.mjs';
import { r as runService, v as viewerOf, i as idParam } from '../../../../_/service.mjs';
import { z } from 'zod';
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

const Roles = z.array(z.number().int().positive()).max(100);
const Body = z.object({
  kind: z.enum(["SANKTION", "ENTLASSUNG", "SONSTIGES"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().max(2e3),
  measure: z.string().max(512).default(""),
  effects: z.object({
    wait: z.object({ hours: z.number().positive().max(999), days: z.number().int().positive().max(3650) }).nullable().default(null),
    block: z.object({ roleIds: Roles, days: z.number().int().positive().max(3650) }).nullable().default(null),
    down: z.object({ roleIds: Roles, days: z.number().int().positive().max(3650), mode: z.enum(["step", "revoke"]) }).nullable().default(null)
  }).nullable().default(null)
});
const index_post = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  if (!auth.permissions.includes("person.records") && !auth.permissions.includes("person.sanction")) throw createError({ statusCode: 403, statusMessage: "Fehlende Berechtigung" });
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  return runService(() => db.transaction((tx) => addRecordEntry(tx, viewerOf(auth), idParam(event), body)));
});

export { index_post as default };
//# sourceMappingURL=index3.post.mjs.map
