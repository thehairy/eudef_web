import { d as defineEventHandler, i9 as useDiscordConfig, qa as isConfigured, qb as sendRedirect, bj as getQuery, i5 as getAuth, qc as safeRedirectPath, qd as buildAuthorizeUrl } from '../../nitro/nitro.mjs';
import { s as startOAuthState, d as discordRedirectUri } from '../../_/oauth-state.mjs';
import 'unhead/server';
import '../../_/vue.mjs';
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

const discord_get = defineEventHandler(async (event) => {
  const cfg = await useDiscordConfig();
  if (!isConfigured(cfg)) return sendRedirect(event, "/login?status=nicht-eingerichtet", 302);
  const query = getQuery(event);
  let persistent = query.bleiben === "1";
  if (query.pruefen === "1") {
    const auth = await getAuth(event);
    if (auth) persistent = auth.session.persistent;
  }
  const state = startOAuthState(event, { persistent, redirect: safeRedirectPath(query.redirect) });
  return sendRedirect(event, buildAuthorizeUrl(cfg, { state, redirectUri: discordRedirectUri(event) }), 302);
});

export { discord_get as default };
//# sourceMappingURL=discord.get.mjs.map
