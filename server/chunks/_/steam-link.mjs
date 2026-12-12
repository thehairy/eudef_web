import { J as STEAM_OPENID_ENDPOINT, K as externalIdentity, L as auditLog, M as checkAuthenticationBody, N as isValidAssertion, O as isSteamId64, F as ServiceError } from '../nitro/nitro.mjs';
import { and, eq } from 'drizzle-orm';

async function mySteam(db, memberId) {
  const [link] = await db.select({ steamId: externalIdentity.externalId, since: externalIdentity.linkedAt }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "steam")));
  return link != null ? link : null;
}
async function linkSteam(db, memberId, steamId, now = /* @__PURE__ */ new Date()) {
  if (!isSteamId64(steamId)) throw new ServiceError("Steam hat keine g\xFCltige SteamID geliefert.", 400);
  return db.transaction(async (tx) => {
    var _a;
    const [other] = await tx.select({ memberId: externalIdentity.memberId }).from(externalIdentity).where(and(eq(externalIdentity.provider, "steam"), eq(externalIdentity.externalId, steamId))).for("update");
    if (other && other.memberId !== memberId) throw new ServiceError("Dieses Steam-Konto ist schon mit einem anderen Mitglied verkn\xFCpft. Melde dich bei der Verwaltung, falls das nicht stimmt.", 409);
    if (other) return { changed: false, replaced: null };
    const [old] = await tx.select({ id: externalIdentity.id, steamId: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "steam"))).for("update");
    if (old) await tx.delete(externalIdentity).where(eq(externalIdentity.id, old.id));
    await tx.insert(externalIdentity).values({ memberId, provider: "steam", externalId: steamId, displayName: "", via: "Steam-Anmeldung", linkedAt: now, confirmedAt: now });
    await tx.insert(auditLog).values({ actorId: memberId, action: old ? "steam.relink" : "steam.link", entity: "member", entityId: String(memberId), data: { steamId, ...old ? { previous: old.steamId } : {} } });
    return { changed: true, replaced: (_a = old == null ? void 0 : old.steamId) != null ? _a : null };
  });
}
async function unlinkSteam(db, actorId, memberId) {
  const [link] = await db.select().from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "steam")));
  if (!link) return { removed: false };
  await db.delete(externalIdentity).where(eq(externalIdentity.id, link.id));
  await db.insert(auditLog).values({ actorId, action: "steam.unlink", entity: "member", entityId: String(memberId), data: { steamId: link.externalId } });
  return { removed: true };
}
async function confirmWithSteam(params, endpoint = STEAM_OPENID_ENDPOINT, doFetch = fetch) {
  const res = await doFetch(endpoint, {
    method: "POST",
    body: checkAuthenticationBody(params),
    headers: { "content-type": "application/x-www-form-urlencoded", "accept": "text/plain" },
    signal: AbortSignal.timeout(1e4)
  });
  if (!res.ok) throw new Error(`Steam antwortet mit ${res.status}`);
  return isValidAssertion(await res.text());
}

export { confirmWithSteam as c, linkSteam as l, mySteam as m, unlinkSteam as u };
//# sourceMappingURL=steam-link.mjs.map
