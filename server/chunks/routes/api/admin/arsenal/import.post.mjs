import { d as defineEventHandler, a as readValidatedBody, u as useDb, ad as useArmaEnv, ae as ARSENAL_CLASSES, af as ARSENAL_CLASS_KEYS } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser, r as runService, a as actorOf } from '../../../../_/service.mjs';
import { z } from 'zod';
import { i as importArsenal } from '../../../../_/arsenal-tables.mjs';
import { r as requirePool } from '../../../../_/arsenal-admin.mjs';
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
import '../../../../_/weapon-classes.mjs';

const Key = z.enum(ARSENAL_CLASS_KEYS);
const Body = z.object({
  backup: z.literal(true, { error: "Bitte zuerst die Arma-DB in Plesk sichern und das best\xE4tigen." }),
  confirm: z.literal("IMPORTIEREN", { error: "Zur Best\xE4tigung IMPORTIEREN eintippen." }),
  classes: z.array(Key).min(1).max(ARSENAL_CLASSES.length),
  entries: z.array(z.object({ key: Key, stage: z.number().int().min(0).max(7), klassenname: z.string().trim().min(1).max(255) })).max(2e4)
});
const import_post = defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event);
  const body = await readValidatedBody(event, Body.parse);
  return runService(async () => importArsenal(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), body));
});

export { import_post as default };
//# sourceMappingURL=import.post.mjs.map
