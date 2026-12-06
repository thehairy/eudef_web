import { d as defineEventHandler, j as getQuery, h as getHeader, o as sendRedirect } from '../../../nitro/nitro.mjs';
import { t as takeOAuthState, d as discordRedirectUri } from '../../../_/oauth-state.mjs';
import { D as useDiscordConfig, O as exchangeCode, Q as fetchUser, R as fetchGuildStatus, T as revokeToken, I as DiscordError, U as saveDiscordAccount, V as loadAccess, C as roleCheckEnabled, y as getAuth, z as revokeSession, v as requestIp, W as createSession, X as setSessionCookie, w as writeLoginLog, Y as accessHome } from '../../../_/auth.mjs';
import { u as useDb } from '../../../_/db.mjs';
import { d as describeDevice } from '../../../_/device.mjs';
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

const callback_get = defineEventHandler(async (event) => {
  const query = getQuery(event);
  const oauth = takeOAuthState(event, query.state);
  const aborted = () => sendRedirect(event, "/login?status=abgebrochen", 302);
  if (!oauth || typeof query.code !== "string" || query.error) return aborted();
  const cfg = useDiscordConfig();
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
