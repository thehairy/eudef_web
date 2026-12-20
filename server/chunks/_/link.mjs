import { randomInt, timingSafeEqual, createHash } from 'node:crypto';
import { P as openSession, K as externalIdentity, Q as tsVerification, L as auditLog, R as loadTsConfig, T as tsClient, U as missingConnection, F as ServiceError, V as setting, W as TS_PRESENCE_KEY } from '../nitro/nitro.mjs';
import { and, eq, ne, inArray } from 'drizzle-orm';

const CODE_TTL_MS = 10 * 6e4;
const CODE_RESEND_MS = 6e4;
const MAX_ATTEMPTS = 5;
const hash = (code) => createHash("sha256").update(code).digest("hex");
async function readyConfig(db, env) {
  const cfg = await loadTsConfig(db, env);
  if (!cfg.enabled) throw new ServiceError("Die TeamSpeak-Anbindung ist ausgeschaltet.", 409);
  if (missingConnection(cfg)) throw new ServiceError("Die TeamSpeak-Anbindung ist noch nicht eingerichtet.", 409);
  return cfg;
}
async function withSession(cfg, connect, fn) {
  let session;
  try {
    session = await connect(cfg);
  } catch (e) {
    console.error("[teamspeak] Verbindung fehlgeschlagen:", e);
    throw new ServiceError("TeamSpeak ist gerade nicht erreichbar. Versuch es gleich noch einmal.", 503);
  }
  try {
    return await fn(await session.clients(), session.sendText);
  } finally {
    session.close();
  }
}
async function myTeamspeak(db, env, memberId, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const cfg = await loadTsConfig(db, env);
  const [link] = await db.select().from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "teamspeak")));
  const [pending] = await db.select().from(tsVerification).where(eq(tsVerification.memberId, memberId));
  const state = link ? (await db.select().from(tsClient).where(eq(tsClient.uid, link.externalId)))[0] : void 0;
  return {
    available: cfg.enabled && !missingConnection(cfg),
    link: link && { nickname: link.displayName, uid: link.externalId, since: link.linkedAt, confirmed: Boolean(link.confirmedAt), syncedAt: (_a = state == null ? void 0 : state.appliedAt) != null ? _a : null, syncError: (_b = state == null ? void 0 : state.lastError) != null ? _b : null },
    pending: pending && pending.expiresAt > now ? { nickname: pending.nickname, expiresAt: pending.expiresAt } : null
  };
}
async function onlineForLinking(db, env, memberId, connect = openSession) {
  const cfg = await readyConfig(db, env);
  return withSession(cfg, connect, async (clients) => {
    var _a, _b;
    const taken = new Set((await db.select({ uid: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.provider, "teamspeak"), ne(externalIdentity.memberId, memberId), inArray(externalIdentity.externalId, clients.map((c) => c.uid).concat(""))))).map((r) => r.uid));
    const [snap] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, TS_PRESENCE_KEY));
    const channelName = new Map(((_b = (_a = snap == null ? void 0 : snap.value) == null ? void 0 : _a.channels) != null ? _b : []).map((c) => [c.id, c.name]));
    return clients.filter((c) => !taken.has(c.uid)).map((c) => {
      var _a2;
      return { clid: c.clid, nickname: c.nickname, channel: (_a2 = channelName.get(c.cid)) != null ? _a2 : "" };
    }).sort((a, b) => a.nickname.localeCompare(b.nickname, "de"));
  });
}
async function sendLinkCode(db, env, memberId, clid, now = /* @__PURE__ */ new Date(), connect = openSession) {
  const cfg = await readyConfig(db, env);
  const [prev] = await db.select().from(tsVerification).where(eq(tsVerification.memberId, memberId));
  if (prev && now.getTime() - prev.createdAt.getTime() < CODE_RESEND_MS) {
    throw new ServiceError("Bitte warte eine Minute, bevor du einen neuen Code anforderst.", 429);
  }
  const code = String(randomInt(0, 1e6)).padStart(6, "0");
  const client = await withSession(cfg, connect, async (clients, send2) => {
    const c = clients.find((x) => x.clid === clid);
    if (!c) throw new ServiceError("Dieser Client ist nicht mehr auf dem TeamSpeak. Lade die Liste neu.", 404);
    const [other] = await db.select({ memberId: externalIdentity.memberId }).from(externalIdentity).where(and(eq(externalIdentity.provider, "teamspeak"), eq(externalIdentity.externalId, c.uid)));
    if (other && other.memberId !== memberId) throw new ServiceError("Diese TeamSpeak-Identit\xE4t ist schon mit einer anderen Akte verkn\xFCpft.", 409);
    await send2(c.clid, `EUDEF-Portal: Dein Best\xE4tigungscode lautet ${code}. Gib ihn im Portal unter Konto ein. Er gilt 10 Minuten. Wenn du das nicht angefordert hast, ignoriere die Nachricht.`);
    return c;
  });
  const values = { uid: client.uid, cldbid: client.cldbid, nickname: client.nickname.slice(0, 128), codeHash: hash(code), attempts: 0, createdAt: now, expiresAt: new Date(now.getTime() + CODE_TTL_MS) };
  await db.insert(tsVerification).values({ memberId, ...values }).onDuplicateKeyUpdate({ set: values });
  return { nickname: client.nickname, expiresAt: values.expiresAt };
}
async function confirmLinkCode(db, memberId, code, now = /* @__PURE__ */ new Date()) {
  const [v] = await db.select().from(tsVerification).where(eq(tsVerification.memberId, memberId));
  if (!v || v.expiresAt <= now) throw new ServiceError("Kein g\xFCltiger Code angefordert oder der Code ist abgelaufen. Fordere einen neuen an.", 410);
  if (v.attempts >= MAX_ATTEMPTS) throw new ServiceError("Zu viele Fehlversuche. Fordere einen neuen Code an.", 429);
  const ok = timingSafeEqual(Buffer.from(hash(code.trim())), Buffer.from(v.codeHash));
  if (!ok) {
    await db.update(tsVerification).set({ attempts: v.attempts + 1 }).where(eq(tsVerification.memberId, memberId));
    throw new ServiceError(`Der Code stimmt nicht. Noch ${MAX_ATTEMPTS - v.attempts - 1} Versuche.`, 400);
  }
  return db.transaction(async (tx) => {
    const [other] = await tx.select({ memberId: externalIdentity.memberId }).from(externalIdentity).where(and(eq(externalIdentity.provider, "teamspeak"), eq(externalIdentity.externalId, v.uid)));
    if (other && other.memberId !== memberId) throw new ServiceError("Diese TeamSpeak-Identit\xE4t ist schon mit einer anderen Akte verkn\xFCpft.", 409);
    const [old] = await tx.select({ uid: externalIdentity.externalId }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "teamspeak")));
    await tx.delete(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "teamspeak")));
    await tx.insert(externalIdentity).values({ memberId, provider: "teamspeak", externalId: v.uid, displayName: v.nickname, via: "Code per TeamSpeak", linkedAt: now, confirmedAt: now });
    await tx.insert(tsClient).values({ uid: v.uid, cldbid: v.cldbid, applied: [] }).onDuplicateKeyUpdate({ set: { cldbid: v.cldbid } });
    await tx.delete(tsVerification).where(eq(tsVerification.memberId, memberId));
    await tx.insert(auditLog).values({ actorId: memberId, action: "teamspeak.link", entity: "member", entityId: String(memberId), data: { nickname: v.nickname, replaced: old && old.uid !== v.uid } });
    return { nickname: v.nickname };
  });
}
async function unlinkTeamspeak(db, actorId, memberId) {
  const [link] = await db.select().from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "teamspeak")));
  await db.delete(tsVerification).where(eq(tsVerification.memberId, memberId));
  if (!link) return { removed: false };
  await db.delete(externalIdentity).where(eq(externalIdentity.id, link.id));
  await db.insert(auditLog).values({ actorId, action: "teamspeak.unlink", entity: "member", entityId: String(memberId), data: { nickname: link.displayName } });
  return { removed: true };
}

export { confirmLinkCode as c, myTeamspeak as m, onlineForLinking as o, sendLinkCode as s, unlinkTeamspeak as u };
//# sourceMappingURL=link.mjs.map
