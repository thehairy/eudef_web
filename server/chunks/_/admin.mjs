import { P as openSession, gW as loadStoredTsSettings, gX as loadPresenceSnapshot, cy as jobRun, gY as loadMappings, cu as rankTrack, aB as rank, cv as career, cw as post, cx as orgUnit, aj as member, K as externalIdentity, T as tsClient, gZ as channelTree, g_ as publicTsSettings, R as loadTsConfig, U as missingConnection, ct as roleMapping, F as ServiceError, L as auditLog } from '../nitro/nitro.mjs';
import { eq, asc, and, isNotNull, inArray } from 'drizzle-orm';

async function tsAdminData(db, env) {
  var _a, _b, _c, _d, _e, _f;
  const stored = await loadStoredTsSettings(db);
  const snap = await loadPresenceSnapshot(db);
  const [job] = await db.select().from(jobRun).where(eq(jobRun.name, "teamspeak:sync"));
  const mappings = await loadMappings(db, "teamspeak");
  const [tracks, ranks, careers, posts, units] = await Promise.all([
    db.select().from(rankTrack).orderBy(asc(rankTrack.sort), asc(rankTrack.id)),
    db.select({ id: rank.id, name: rank.name, trackId: rank.trackId, sort: rank.sort }).from(rank).orderBy(asc(rank.sort), asc(rank.id)),
    db.select({ id: career.id, name: career.name }).from(career).orderBy(asc(career.sort), asc(career.id)),
    db.select({ id: post.id, name: post.name }).from(post).orderBy(asc(post.name)),
    db.select({ id: orgUnit.id, name: orgUnit.name }).from(orgUnit).orderBy(asc(orgUnit.sort), asc(orgUnit.id))
  ]);
  const trackOrder = new Map(tracks.map((t, i) => [t.id, i]));
  const trackName = new Map(tracks.map((t) => [t.id, t.name]));
  const rankOptions = [...ranks].sort((a, b) => trackOrder.get(a.trackId) - trackOrder.get(b.trackId) || a.sort - b.sort || a.id - b.id).map((r) => {
    var _a2;
    return { id: r.id, name: r.name, group: (_a2 = trackName.get(r.trackId)) != null ? _a2 : "" };
  });
  const rankPos = new Map(rankOptions.map((r, i) => [r.id, i]));
  const groupName = new Map(((_a = snap == null ? void 0 : snap.groups) != null ? _a : []).map((g) => [g.id, g.name]));
  const groupOrder = new Map(((_b = snap == null ? void 0 : snap.groups) != null ? _b : []).map((g, i) => [g.id, i]));
  const label = (m) => {
    var _a2, _b2, _c2, _d2, _e2, _f2;
    if (m.isMemberRole) return { source: "member", name: "Alle Mitglieder" };
    if (m.rankId) {
      const r = rankOptions.find((x) => x.id === m.rankId);
      return { source: "rank", name: r ? `${r.name} (${r.group})` : `Rang #${m.rankId}` };
    }
    if (m.careerId) return { source: "career", name: (_b2 = (_a2 = careers.find((x) => x.id === m.careerId)) == null ? void 0 : _a2.name) != null ? _b2 : `Laufbahn #${m.careerId}` };
    if (m.postId) return { source: "post", name: (_d2 = (_c2 = posts.find((x) => x.id === m.postId)) == null ? void 0 : _c2.name) != null ? _d2 : `Dienstposten #${m.postId}` };
    return { source: "orgUnit", name: (_f2 = (_e2 = units.find((x) => x.id === m.orgUnitId)) == null ? void 0 : _e2.name) != null ? _f2 : `OE #${m.orgUnitId}` };
  };
  const links = await db.select({
    memberId: externalIdentity.memberId,
    uid: externalIdentity.externalId,
    nickname: externalIdentity.displayName,
    since: externalIdentity.linkedAt,
    callsign: member.callsign,
    discharged: member.dischargedOn
  }).from(externalIdentity).innerJoin(member, eq(member.id, externalIdentity.memberId)).where(and(eq(externalIdentity.provider, "teamspeak"), isNotNull(externalIdentity.confirmedAt))).orderBy(asc(member.callsign));
  const states = new Map((links.length ? await db.select().from(tsClient).where(inArray(tsClient.uid, links.map((l) => l.uid))) : []).map((r) => [r.uid, r]));
  const onlineMembers = new Set(((_c = snap == null ? void 0 : snap.clients) != null ? _c : []).map((c) => c.memberId).filter(Boolean));
  return {
    settings: publicTsSettings(stored, env),
    secretKeyMissing: !env.secretKey || env.secretKey.length < 32,
    job: job ? { lastRunAt: job.lastRunAt, lastOkAt: job.lastOkAt, lastError: job.lastError } : null,
    snapshotAt: (_d = snap == null ? void 0 : snap.at) != null ? _d : null,
    serverOnline: (_e = snap == null ? void 0 : snap.clients.length) != null ? _e : null,
    groups: ((_f = snap == null ? void 0 : snap.groups) != null ? _f : []).map((g) => ({ id: g.id, name: g.name })),
    channels: snap ? channelTree(snap.channels).map((c) => ({ id: c.id, name: c.name, depth: c.depth })) : [],
    mappings: groupMappings(groupOrder, mappings.map((m) => {
      var _a2, _b2, _c2, _d2;
      return { id: m.id, groupId: m.externalId, groupName: (_a2 = groupName.get(m.externalId)) != null ? _a2 : null, sourceId: (_d2 = (_c2 = (_b2 = m.rankId) != null ? _b2 : m.careerId) != null ? _c2 : m.postId) != null ? _d2 : m.orgUnitId, order: m.rankId ? rankPos.get(m.rankId) : void 0, ...label(m) };
    })),
    sources: { rank: rankOptions, career: careers, post: posts, orgUnit: units },
    links: links.map((l) => {
      var _a2, _b2, _c2;
      const st = states.get(l.uid);
      return {
        memberId: l.memberId,
        callsign: l.callsign,
        nickname: l.nickname,
        since: l.since,
        discharged: Boolean(l.discharged),
        online: onlineMembers.has(l.memberId),
        groups: ((_a2 = st == null ? void 0 : st.applied) != null ? _a2 : []).map((id) => {
          var _a3;
          return (_a3 = groupName.get(id)) != null ? _a3 : `#${id}`;
        }),
        syncedAt: (_b2 = st == null ? void 0 : st.appliedAt) != null ? _b2 : null,
        error: (_c2 = st == null ? void 0 : st.lastError) != null ? _c2 : null
      };
    })
  };
}
function groupMappings(groupOrder, rows) {
  var _a, _b;
  const out = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const key = `${r.source}:${(_a = r.sourceId) != null ? _a : ""}`;
    const row = (_b = out.get(key)) != null ? _b : { key, source: r.source, sourceId: r.sourceId, name: r.name, order: r.order, groups: [] };
    row.groups.push({ mappingId: r.id, groupId: r.groupId, groupName: r.groupName });
    out.set(key, row);
  }
  const rank = { member: 0, rank: 1, career: 2, post: 3, orgUnit: 4 };
  return [...out.values()].map((r) => ({ ...r, groups: r.groups.sort((a, b) => {
    var _a2, _b2;
    return ((_a2 = groupOrder.get(a.groupId)) != null ? _a2 : Infinity) - ((_b2 = groupOrder.get(b.groupId)) != null ? _b2 : Infinity) || Number(a.groupId) - Number(b.groupId);
  }) })).sort((a, b) => {
    var _a2, _b2;
    return rank[a.source] - rank[b.source] || ((_a2 = a.order) != null ? _a2 : Infinity) - ((_b2 = b.order) != null ? _b2 : Infinity) || a.name.localeCompare(b.name, "de");
  });
}
async function addTsMapping(db, actor, input) {
  const groupIds = [...new Set(input.groupIds.map((g) => g.trim()))];
  if (!groupIds.length || groupIds.some((g) => !/^\d{1,10}$/.test(g))) throw new ServiceError("Bitte mindestens eine Servergruppe w\xE4hlen.");
  if (input.source !== "member" && !input.sourceId) throw new ServiceError("Bitte die Quelle w\xE4hlen.");
  const col = { rank: "rankId", career: "careerId", post: "postId", orgUnit: "orgUnitId", member: null }[input.source];
  const existing = (await loadMappings(db, "teamspeak")).filter((m) => col ? m[col] === input.sourceId : m.isMemberRole).map((m) => m.externalId);
  const fresh = groupIds.filter((g) => !existing.includes(g));
  if (!fresh.length) throw new ServiceError(groupIds.length === 1 ? "Diese Zuordnung gibt es schon." : "Diese Zuordnungen gibt es schon.", 409);
  try {
    await db.transaction(async (tx) => {
      for (const groupId of fresh) {
        await tx.insert(roleMapping).values({ target: "teamspeak", externalId: groupId, isMemberRole: input.source === "member", ...col ? { [col]: input.sourceId } : {} });
      }
      await tx.insert(auditLog).values({ actorId: actor.id, action: "teamspeak.mapping.add", entity: "role_mapping", data: { source: input.source, sourceId: input.sourceId, groupIds: fresh } });
    });
  } catch (e) {
    if (e instanceof Error && /foreign key/i.test(e.message)) throw new ServiceError("Diese Quelle gibt es nicht (mehr).", 404);
    throw e;
  }
  return { added: fresh.length, skipped: groupIds.length - fresh.length };
}
async function deleteTsMapping(db, actor, id) {
  const [m] = await db.select().from(roleMapping).where(and(eq(roleMapping.id, id), eq(roleMapping.target, "teamspeak")));
  if (!m) throw new ServiceError("Diese Zuordnung gibt es nicht.", 404);
  await db.delete(roleMapping).where(eq(roleMapping.id, id));
  await db.insert(auditLog).values({ actorId: actor.id, action: "teamspeak.mapping.delete", entity: "role_mapping", entityId: String(id), data: { groupId: m.externalId } });
  return {};
}
const norm = (v) => v.normalize("NFKC").toLocaleLowerCase("de").replace(/[^\p{L}\p{N}]+/gu, "");
async function autoMapRanks(db, actor) {
  var _a, _b;
  const snap = await loadPresenceSnapshot(db);
  if (!(snap == null ? void 0 : snap.groups.length)) throw new ServiceError("Noch keine Servergruppen bekannt. Erst \u201EVerbindung testen\u201C bzw. den ersten Abgleich abwarten.", 409);
  const ranks = await db.select({ id: rank.id, name: rank.name, abbr: rank.abbr }).from(rank);
  const mapped = new Set((await loadMappings(db, "teamspeak")).map((m) => m.rankId).filter(Boolean));
  const byName = /* @__PURE__ */ new Map();
  for (const g of snap.groups) byName.set(norm(g.name), [...(_a = byName.get(norm(g.name))) != null ? _a : [], g.id]);
  const added = [];
  const ambiguous = [];
  for (const r of ranks) {
    if (mapped.has(r.id)) continue;
    const hits = (_b = byName.get(norm(r.name))) != null ? _b : [];
    if (hits.length > 1) {
      ambiguous.push(r.name);
      continue;
    }
    if (hits.length === 1) {
      await db.insert(roleMapping).values({ target: "teamspeak", externalId: hits[0], rankId: r.id });
      added.push({ rank: r.name, group: snap.groups.find((g) => g.id === hits[0]).name });
    }
  }
  if (added.length) await db.insert(auditLog).values({ actorId: actor.id, action: "teamspeak.mapping.auto", entity: "role_mapping", data: { added: added.length } });
  return { added, ambiguous };
}
async function testTsConnection(db, env, connect = openSession) {
  const cfg = await loadTsConfig(db, env);
  const missing = missingConnection(cfg);
  if (missing) return { ok: false, error: missing };
  let session;
  try {
    session = await connect(cfg);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  try {
    const serverName = await session.serverName();
    const clients = await session.clients();
    const groups = await session.groups();
    const channels = await session.channels();
    return { ok: true, serverName, clients: clients.length, groups: groups.length, channels: channels.length };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    session.close();
  }
}

export { autoMapRanks as a, addTsMapping as b, testTsConnection as c, deleteTsMapping as d, tsAdminData as t };
//# sourceMappingURL=admin.mjs.map
