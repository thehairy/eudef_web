import { bI as useRuntimeConfig, qe as setCookie, cO as getRequestURL, qf as getCookie, qg as deleteCookie } from '../nitro/nitro.mjs';
import { randomBytes } from 'node:crypto';

const STATE_COOKIE = "eudef_oauth";
function startOAuthState(event, input) {
  const state = randomBytes(24).toString("base64url");
  const { session } = useRuntimeConfig();
  setCookie(event, STATE_COOKIE, JSON.stringify({ ...input, state }), {
    httpOnly: true,
    // lax, damit das Cookie beim Rücksprung von discord.com (Top-Level-GET) mitkommt
    sameSite: "lax",
    secure: String(session.cookieSecure) !== "false",
    path: "/auth/discord",
    maxAge: 10 * 60
  });
  return state;
}
function takeOAuthState(event, state) {
  const raw = getCookie(event, STATE_COOKIE);
  deleteCookie(event, STATE_COOKIE, { path: "/auth/discord" });
  if (!raw || typeof state !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.state !== "string" || parsed.state !== state) return null;
    return { state: parsed.state, persistent: parsed.persistent === true, redirect: typeof parsed.redirect === "string" ? parsed.redirect : "/portal" };
  } catch {
    return null;
  }
}
function discordRedirectUri(event) {
  const { public: pub } = useRuntimeConfig();
  const base = String(pub.siteUrl || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin).replace(/\/+$/, "");
  return `${base}/auth/discord/callback`;
}

export { discordRedirectUri as d, startOAuthState as s, takeOAuthState as t };
//# sourceMappingURL=oauth-state.mjs.map
