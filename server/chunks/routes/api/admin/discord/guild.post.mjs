import { d as defineEventHandler, Y as requirePermission, a as readValidatedBody, dy as useDiscordRuntime, dz as invalidateDiscordCache } from '../../../../nitro/nitro.mjs';
import { r as runService } from '../../../../_/service.mjs';
import { z } from 'zod';
import { i as inspectGuild } from '../../../../_/discord-admin.mjs';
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

const Body = z.object({
  /** Server-ID aus dem Formular, auch ungespeichert; leer = gespeicherter Wert */
  guildId: z.string().trim().regex(/^(\d{5,32})?$/, "Discord-IDs bestehen nur aus Ziffern").optional(),
  /** Neu eingetipptes Bot-Token, noch nicht gespeichert; leer = gespeichertes Token */
  botToken: z.string().trim().max(200).optional()
});
const guild_post = defineEventHandler(async (event) => {
  await requirePermission(event, "discord.manage");
  const body = await readValidatedBody(event, (b) => Body.parse(b != null ? b : {}));
  invalidateDiscordCache();
  return runService(async () => inspectGuild(await useDiscordRuntime(), void 0, body));
});

export { guild_post as default };
//# sourceMappingURL=guild.post.mjs.map
