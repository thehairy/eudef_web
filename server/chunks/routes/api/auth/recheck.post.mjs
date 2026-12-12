import { d as defineEventHandler, I as requireAuth, i9 as useDiscordConfig, id as fetchGuildStatusByBot, ie as updateGuildStatus, u as useDb, ig as DiscordError, G as createError } from '../../../nitro/nitro.mjs';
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
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

const recheck_post = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["locked", "guest", "claim_pending"]);
  const cfg = await useDiscordConfig();
  if (!cfg.botToken || !cfg.guildId) {
    return { relogin: "/auth/discord?pruefen=1" };
  }
  try {
    const status = await fetchGuildStatusByBot(cfg, auth.discordId);
    await updateGuildStatus(useDb(), auth.discordId, status);
  } catch (error) {
    if (error instanceof DiscordError) throw createError({ statusCode: 502, statusMessage: "Discord ist gerade nicht erreichbar." });
    throw error;
  }
  return { relogin: null };
});

export { recheck_post as default };
//# sourceMappingURL=recheck.post.mjs.map
