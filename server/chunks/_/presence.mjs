import { kD as memberPresence, op as presenceState, oq as PRESENCE_OFFLINE_MS, am as member, d0 as loadRanks, o2 as rankView, or as PRESENCE_ORDER } from '../nitro/nitro.mjs';
import { inArray, eq, and, gte, isNull } from 'drizzle-orm';

async function recordPresence(db, memberId, active, now = /* @__PURE__ */ new Date()) {
  await db.insert(memberPresence).values({ memberId, lastSeenAt: now, lastActiveAt: active ? now : null }).onDuplicateKeyUpdate({
    set: {
      lastSeenAt: now,
      ...active ? { lastActiveAt: now } : {}
    }
  });
}
async function presenceOf(db, memberIds, now = /* @__PURE__ */ new Date()) {
  if (memberIds && !memberIds.length) return /* @__PURE__ */ new Map();
  const rows = await db.select().from(memberPresence).where(memberIds ? inArray(memberPresence.memberId, memberIds) : void 0);
  return new Map(rows.map((r) => [r.memberId, {
    state: presenceState({ lastSeenAt: r.lastSeenAt, lastActiveAt: r.lastActiveAt }, now),
    lastSeenAt: r.lastSeenAt,
    lastActiveAt: r.lastActiveAt
  }]));
}
async function portalOnline(db, now = /* @__PURE__ */ new Date()) {
  const since = new Date(now.getTime() - PRESENCE_OFFLINE_MS);
  const rows = await db.select({
    id: member.id,
    callsign: member.callsign,
    rankId: member.rankId,
    lastSeenAt: memberPresence.lastSeenAt,
    lastActiveAt: memberPresence.lastActiveAt
  }).from(memberPresence).innerJoin(member, eq(member.id, memberPresence.memberId)).where(and(gte(memberPresence.lastSeenAt, since), eq(member.kind, "person"), isNull(member.dischargedOn)));
  const ranks = rows.length ? await loadRanks(db) : null;
  return rows.map((r) => ({
    id: r.id,
    callsign: r.callsign,
    rank: rankView(r.rankId ? ranks.byId.get(r.rankId) : null),
    state: presenceState(r, now),
    lastActiveAt: r.lastActiveAt
  })).filter((r) => r.state !== "offline").sort((a, b) => PRESENCE_ORDER[a.state] - PRESENCE_ORDER[b.state] || a.callsign.localeCompare(b.callsign, "de"));
}

export { portalOnline as a, presenceOf as p, recordPresence as r };
//# sourceMappingURL=presence.mjs.map
