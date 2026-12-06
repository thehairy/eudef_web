import { d as defineEventHandler, r as readValidatedBody } from '../../../nitro/nitro.mjs';
import { e as requirePermission } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as setDefaultRadio, u as updateMapBiome, r as removeCatalogEntry, a as renameCatalogEntry, b as addCatalogEntry } from '../../../_/mission-admin.mjs';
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
import 'node:url';
import '@iconify/utils';
import 'consola';
import 'drizzle-orm';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';
import '../../../_/briefing-attachments.mjs';
import '../../../_/aar.mjs';
import '../../../_/rank-times.mjs';
import '../../../_/records.mjs';
import '../../../_/unlock.mjs';
import '../../../_/mission-actions.mjs';
import '../../../_/briefing.mjs';

const Kind = z.enum(["map", "loadout", "dlc", "radio"]);
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), kind: Kind, name: z.string().max(128), biome: z.string().max(16).nullable().optional() }),
  z.object({ op: z.literal("remove"), kind: Kind, id: z.number().int().positive() }),
  z.object({ op: z.literal("rename"), kind: Kind, id: z.number().int().positive(), name: z.string().max(128) }),
  z.object({ op: z.literal("biome"), id: z.number().int().positive(), biome: z.string().max(16) }),
  z.object({ op: z.literal("defaultRadio"), id: z.number().int().positive() })
]);
const index_post = defineEventHandler(async (event) => {
  var _a;
  const auth = await requirePermission(event, "catalog.edit");
  const body = await readValidatedBody(event, Body.parse);
  const db = useDb();
  const actor = actorOf(auth);
  return (_a = await runService(async () => {
    switch (body.op) {
      case "add":
        return addCatalogEntry(db, actor, body.kind, body.name, body.biome);
      case "rename":
        return renameCatalogEntry(db, actor, body.kind, body.id, body.name);
      case "remove":
        return removeCatalogEntry(db, actor, body.kind, body.id);
      case "biome":
        return updateMapBiome(db, actor, body.id, body.biome);
      case "defaultRadio":
        return setDefaultRadio(db, actor, body.id);
    }
  })) != null ? _a : { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index2.post.mjs.map
