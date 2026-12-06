import { d as defineEventHandler, c as createError } from '../../../nitro/nitro.mjs';
import { o as requireAuth, D as useDiscordConfig, G as fetchGuildStatusByBot, H as updateGuildStatus, I as DiscordError } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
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

const recheck_post = defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ["locked", "guest", "claim_pending"]);
  const cfg = useDiscordConfig();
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
