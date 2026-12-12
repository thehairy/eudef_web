import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, u as useDb } from '../../../nitro/nitro.mjs';
import { a as actorOf, r as runService } from '../../../_/service.mjs';
import { z } from 'zod';
import { s as setDefaultRadio, u as updateMapBiome, r as removeCatalogEntry, a as renameCatalogEntry, b as addCatalogEntry } from '../../../_/mission-admin.mjs';
import { u as updateRadioDevice } from '../../../_/radio.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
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

const Kind = z.enum(["map", "loadout", "dlc", "radio"]);
const MHz = z.number().min(0).max(99999).nullable();
const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), kind: Kind, name: z.string().max(128), biome: z.string().max(16).nullable().optional() }),
  z.object({ op: z.literal("remove"), kind: Kind, id: z.number().int().positive() }),
  z.object({ op: z.literal("rename"), kind: Kind, id: z.number().int().positive(), name: z.string().max(128) }),
  z.object({ op: z.literal("biome"), id: z.number().int().positive(), biome: z.string().max(16) }),
  z.object({ op: z.literal("defaultRadio"), id: z.number().int().positive() }),
  z.object({
    op: z.literal("radioDevice"),
    id: z.number().int().positive(),
    reach: z.enum(["kurz", "lang"]),
    tuning: z.enum(["mhz", "kanal", "preset"]),
    bandMin: MHz,
    bandMax: MHz,
    recMin: MHz,
    recMax: MHz,
    blocks: z.number().int().min(1).max(999).nullable(),
    channels: z.number().int().min(1).max(999).nullable(),
    // Fehlen Raster und Bezeichnungen (ältere Clients), bleiben die gespeicherten Werte
    stepKhz: z.number().int().min(1).max(1e3).nullable().optional(),
    channelLabel: z.string().max(16).nullable().optional(),
    freeLabel: z.string().max(16).nullable().optional()
  })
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
      case "radioDevice":
        return updateRadioDevice(db, actor, body.id, body);
    }
  })) != null ? _a : { ok: true };
});

export { index_post as default };
//# sourceMappingURL=index4.post.mjs.map
