import { d as defineEventHandler, bj as getQuery, i5 as getAuth, qb as sendRedirect, r as requireMember, u as useDb, pv as featureEnabled, qr as openIdParams, qs as checkSteamReturn, F as ServiceError } from '../../../nitro/nitro.mjs';
import { t as takeSteamState, u as useSteamOpenIdEndpoint, b as steamReturnTo } from '../../../_/steam-openid.mjs';
import { c as confirmWithSteam, l as linkSteam } from '../../../_/steam-link.mjs';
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

const callback_get = defineEventHandler(async (event) => {
  const done = (status) => sendRedirect(event, `/portal/konto?steam=${status}`, 302);
  const query = getQuery(event);
  const stateOk = takeSteamState(event, query.state);
  const auth = await getAuth(event);
  if (!auth || auth.state !== "member" || auth.memberId === null) return sendRedirect(event, "/login?redirect=/portal/konto", 302);
  const member = await requireMember(event);
  const db = useDb();
  if (!await featureEnabled(db, "shop.arsenal", { id: member.memberId, isSuperuser: member.card.isSuperuser })) return done("aus");
  if (!stateOk) return done("fehler");
  const endpoint = useSteamOpenIdEndpoint();
  const params = openIdParams(query);
  const check = checkSteamReturn(params, { endpoint, expectedReturnTo: steamReturnTo(event, String(query.state)) });
  if (!check.ok) return done(check.reason === "cancelled" ? "abgebrochen" : "fehler");
  try {
    if (!await confirmWithSteam(params, endpoint)) return done("fehler");
  } catch (e) {
    console.warn("[auth] Steam-Best\xE4tigung fehlgeschlagen:", e instanceof Error ? e.message : e);
    return done("fehler");
  }
  try {
    const res = await linkSteam(db, member.memberId, check.steamId);
    return done(res.changed ? "verknuepft" : "unveraendert");
  } catch (e) {
    if (e instanceof ServiceError && e.status === 409) return done("vergeben");
    throw e;
  }
});

export { callback_get as default };
//# sourceMappingURL=callback.get.mjs.map
