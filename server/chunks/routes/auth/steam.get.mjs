import { d as defineEventHandler, i5 as getAuth, qb as sendRedirect, r as requireMember, pv as featureEnabled, u as useDb, qq as steamLoginUrl } from '../../nitro/nitro.mjs';
import { s as startSteamState, a as steamSiteBase, b as steamReturnTo, u as useSteamOpenIdEndpoint } from '../../_/steam-openid.mjs';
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

const steam_get = defineEventHandler(async (event) => {
  const auth = await getAuth(event);
  if (!auth || auth.state !== "member" || auth.memberId === null) return sendRedirect(event, "/login?redirect=/portal/konto", 302);
  const member = await requireMember(event);
  if (!await featureEnabled(useDb(), "shop.arsenal", { id: member.memberId, isSuperuser: member.card.isSuperuser })) {
    return sendRedirect(event, "/portal/konto?steam=aus", 302);
  }
  const state = startSteamState(event);
  return sendRedirect(event, steamLoginUrl({ endpoint: useSteamOpenIdEndpoint(), returnTo: steamReturnTo(event, state), realm: steamSiteBase(event) }), 302);
});

export { steam_get as default };
//# sourceMappingURL=steam.get.mjs.map
