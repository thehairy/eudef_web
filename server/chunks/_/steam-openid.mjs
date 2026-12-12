import { bI as useRuntimeConfig, qe as setCookie, cO as getRequestURL, J as STEAM_OPENID_ENDPOINT, qf as getCookie, qg as deleteCookie } from '../nitro/nitro.mjs';
import { randomBytes } from 'node:crypto';

const STATE_COOKIE = "eudef_steam";
const COOKIE_PATH = "/auth/steam";
function useSteamOpenIdEndpoint() {
  const steam = useRuntimeConfig().steam;
  return String((steam == null ? void 0 : steam.openidUrl) || STEAM_OPENID_ENDPOINT);
}
function steamSiteBase(event) {
  const { public: pub } = useRuntimeConfig();
  return String(pub.siteUrl || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin).replace(/\/+$/, "");
}
function steamReturnTo(event, state) {
  return `${steamSiteBase(event)}/auth/steam/callback?state=${encodeURIComponent(state)}`;
}
function startSteamState(event) {
  const state = randomBytes(24).toString("base64url");
  const { session } = useRuntimeConfig();
  setCookie(event, STATE_COOKIE, state, {
    httpOnly: true,
    // lax, damit das Cookie beim Rücksprung von steamcommunity.com (Top-Level-GET) mitkommt
    sameSite: "lax",
    secure: String(session.cookieSecure) !== "false",
    path: COOKIE_PATH,
    maxAge: 10 * 60
  });
  return state;
}
function takeSteamState(event, state) {
  const raw = getCookie(event, STATE_COOKIE);
  deleteCookie(event, STATE_COOKIE, { path: COOKIE_PATH });
  return typeof state === "string" && !!raw && raw === state;
}

export { steamSiteBase as a, steamReturnTo as b, startSteamState as s, takeSteamState as t, useSteamOpenIdEndpoint as u };
//# sourceMappingURL=steam-openid.mjs.map
