import { z } from 'zod';
import { ct as roleMapping, cu as rankTrack, aB as rank, cv as career, cw as post, cx as orgUnit, cy as jobRun, cz as outbox, F as ServiceError, cA as botConfigOf, cB as botUser, cC as guildInfo, cD as guildRoles, cE as guildChannels, cF as isForum, cG as CHANNEL_TEXT, cH as CHANNEL_ANNOUNCEMENT, cI as CHANNEL_CATEGORY, L as auditLog } from '../nitro/nitro.mjs';
import { eq, asc, inArray, desc } from 'drizzle-orm';

async function mappingSources(db) {
  const [ranks, careers, posts, units] = await Promise.all([
    db.select({ id: rank.id, name: rank.name, track: rankTrack.name }).from(rank).innerJoin(rankTrack, eq(rankTrack.id, rank.trackId)).orderBy(asc(rankTrack.sort), asc(rank.sort)),
    db.select({ id: career.id, name: career.name }).from(career).orderBy(asc(career.sort)),
    db.select({ id: post.id, name: post.name }).from(post).orderBy(asc(post.name)),
    db.select({ id: orgUnit.id, name: orgUnit.name }).from(orgUnit).orderBy(asc(orgUnit.sort))
  ]);
  return { ranks, careers, posts, orgUnits: units };
}
async function discordMappings(db) {
  const rows = await db.select().from(roleMapping).where(eq(roleMapping.target, "discord")).orderBy(asc(roleMapping.id));
  return rows.map((r) => ({ id: r.id, externalId: r.externalId, rankId: r.rankId, careerId: r.careerId, postId: r.postId, orgUnitId: r.orgUnitId, isMemberRole: Boolean(r.isMemberRole) }));
}
const MappingAction = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("add"),
    externalId: z.string().trim().regex(/^\d{5,32}$/, "Rollen-ID besteht nur aus Ziffern"),
    source: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("rank"), id: z.number().int().positive() }),
      z.object({ kind: z.literal("career"), id: z.number().int().positive() }),
      z.object({ kind: z.literal("post"), id: z.number().int().positive() }),
      z.object({ kind: z.literal("orgUnit"), id: z.number().int().positive() }),
      z.object({ kind: z.literal("member") })
    ])
  }),
  z.object({ op: z.literal("remove"), id: z.number().int().positive() })
]);
async function applyMapping(db, actor, a) {
  var _a, _b;
  if (a.op === "remove") {
    const [res] = await db.delete(roleMapping).where(eq(roleMapping.id, a.id));
    if (!res.affectedRows) throw new ServiceError("Zuordnung nicht gefunden.", 404);
    await db.insert(auditLog).values({ actorId: actor.id, action: "discord.mapping.remove", entity: "role_mapping", entityId: String(a.id), data: {} });
    return { id: a.id };
  }
  const src = a.source;
  const values = {
    target: "discord",
    externalId: a.externalId,
    rankId: src.kind === "rank" ? src.id : null,
    careerId: src.kind === "career" ? src.id : null,
    postId: src.kind === "post" ? src.id : null,
    orgUnitId: src.kind === "orgUnit" ? src.id : null,
    isMemberRole: src.kind === "member"
  };
  const existing = await discordMappings(db);
  if (existing.some((m) => m.externalId === values.externalId && m.rankId === values.rankId && m.careerId === values.careerId && m.postId === values.postId && m.orgUnitId === values.orgUnitId && m.isMemberRole === values.isMemberRole)) {
    throw new ServiceError("Diese Zuordnung gibt es schon.", 409);
  }
  try {
    const [res] = await db.insert(roleMapping).values(values);
    await db.insert(auditLog).values({ actorId: actor.id, action: "discord.mapping.add", entity: "role_mapping", entityId: String(res.insertId), data: { externalId: a.externalId, kind: src.kind } });
    return { id: res.insertId };
  } catch (e) {
    if (/foreign key/i.test(String((_b = (_a = e.cause) == null ? void 0 : _a.message) != null ? _b : e.message))) throw new ServiceError("Rang, Laufbahn, Dienstposten oder OE gibt es nicht.", 400);
    throw e;
  }
}
async function inspectGuild(rt, f, override = {}) {
  var _a, _b;
  const botToken = ((_a = override.botToken) == null ? void 0 : _a.trim()) || rt.config.botToken;
  const guildId = ((_b = override.guildId) == null ? void 0 : _b.trim()) || rt.config.guildId;
  if (!botToken) throw new ServiceError("Kein Bot-Token eingetragen.", 409);
  if (!guildId) throw new ServiceError("Keine Server-ID eingetragen.", 409);
  const cfg = { ...botConfigOf(rt), botToken };
  try {
    const [bot, guild, roles, channels] = await Promise.all([botUser(cfg, f), guildInfo(cfg, guildId, f), guildRoles(cfg, guildId, f), guildChannels(cfg, guildId, f)]);
    const categoryName = (id) => {
      var _a2, _b2;
      return (_b2 = (_a2 = channels.find((p) => p.id === id)) == null ? void 0 : _a2.name) != null ? _b2 : null;
    };
    const categoryPos = (id) => {
      var _a2, _b2;
      return (_b2 = (_a2 = channels.find((p) => p.id === id)) == null ? void 0 : _a2.position) != null ? _b2 : -1;
    };
    const sorted = [...channels].sort((a, b) => categoryPos(a.parent_id) - categoryPos(b.parent_id) || a.position - b.position);
    return {
      bot: { id: bot.id, name: bot.username },
      guild: { id: guild.id, name: guild.name },
      roles: roles.filter((r) => !r.managed && r.id !== guild.id).sort((a, b) => b.position - a.position).map((r) => ({ id: r.id, name: r.name, color: r.color ? `#${r.color.toString(16).padStart(6, "0")}` : null })),
      categories: channels.filter((c) => c.type === CHANNEL_CATEGORY).sort((a, b) => a.position - b.position).map((c) => ({ id: c.id, name: c.name })),
      channels: sorted.filter((c) => c.type === CHANNEL_TEXT || c.type === CHANNEL_ANNOUNCEMENT).map((c) => ({ id: c.id, name: c.name, category: categoryName(c.parent_id), parentId: c.parent_id })),
      /** Foren (auch Medien-Channels) für das Archiv, mit ihren Tags */
      forums: sorted.filter((c) => isForum(c.type)).map((c) => {
        var _a2;
        return { id: c.id, name: c.name, category: categoryName(c.parent_id), parentId: c.parent_id, tags: ((_a2 = c.available_tags) != null ? _a2 : []).map((t) => ({ id: t.id, name: t.name })) };
      })
    };
  } catch (e) {
    throw new ServiceError(`Discord: ${e.message}`, 502);
  }
}
async function discordHealth(db) {
  const jobs = await db.select().from(jobRun).where(inArray(jobRun.name, ["discord:outbox", "discord:roles", "discord:missions"]));
  const failed = await db.select({ id: outbox.id, kind: outbox.kind, lastError: outbox.lastError, at: outbox.processedAt }).from(outbox).where(eq(outbox.status, "failed")).orderBy(desc(outbox.id)).limit(5);
  const pending = await db.select({ id: outbox.id }).from(outbox).where(eq(outbox.status, "pending"));
  return {
    jobs: jobs.map((j) => {
      var _a, _b;
      return { name: j.name, lastOk: (_b = (_a = j.lastOkAt) == null ? void 0 : _a.toISOString()) != null ? _b : null, lastError: j.lastError };
    }),
    failed: failed.filter((x) => x.kind.startsWith("discord.")).map((x) => {
      var _a, _b;
      return { kind: x.kind, error: x.lastError, at: (_b = (_a = x.at) == null ? void 0 : _a.toISOString()) != null ? _b : null };
    }),
    pending: pending.length
  };
}

export { MappingAction as M, discordHealth as a, applyMapping as b, discordMappings as d, inspectGuild as i, mappingSources as m };
//# sourceMappingURL=discord-admin.mjs.map
