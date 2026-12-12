import { d as defineEventHandler, bj as getQuery, i9 as useDiscordConfig, u as useDb, qh as exchangeCode, qi as fetchUser, qj as fetchGuildStatus, qk as revokeToken, ig as DiscordError, ql as saveDiscordAccount, qm as loadAccess, i8 as roleCheckEnabled, i5 as getAuth, i6 as revokeSession, i2 as describeDevice, i3 as getHeader, i1 as requestIp, qn as createSession, qo as setSessionCookie, i0 as writeLoginLog, qp as accessHome, qb as sendRedirect } from '../../../nitro/nitro.mjs';
import { t as takeOAuthState, d as discordRedirectUri } from '../../../_/oauth-state.mjs';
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
  const query = getQuery(event);
  const oauth = takeOAuthState(event, query.state);
  const aborted = () => sendRedirect(event, "/login?status=abgebrochen", 302);
  if (!oauth || typeof query.code !== "string" || query.error) return aborted();
  const cfg = await useDiscordConfig();
  const db = useDb();
  let user, guild;
  try {
    const token = await exchangeCode(cfg, query.code, discordRedirectUri(event));
    try {
      user = await fetchUser(cfg, token);
      guild = await fetchGuildStatus(cfg, token);
    } finally {
      await revokeToken(cfg, token);
    }
  } catch (error) {
    if (error instanceof DiscordError) {
      console.warn("[auth] Discord-Login fehlgeschlagen:", error.message);
      return aborted();
    }
    throw error;
  }
  const now = /* @__PURE__ */ new Date();
  await saveDiscordAccount(db, { discordId: user.id, name: user.name, username: user.username, ...guild }, now);
  const access = await loadAccess(db, user.id, { roleCheck: roleCheckEnabled(cfg) });
  const previous = await getAuth(event);
  if (previous) await revokeSession(db, previous.session.idHash, now);
  const device = describeDevice(getHeader(event, "user-agent"));
  const ip = requestIp(event);
  const session = await createSession(db, { discordId: user.id, memberId: access.memberId, persistent: oauth.persistent, device, ip }, now);
  setSessionCookie(event, session.token, oauth.persistent ? session.expiresAt : null);
  if (access.memberId !== null) await writeLoginLog(db, access.memberId, { device, ip }, now);
  const target = access.state === "member" ? oauth.redirect : accessHome(access.state);
  return sendRedirect(event, target, 302);
});

export { callback_get as default };
//# sourceMappingURL=callback.get.mjs.map
