import { dr as loadStatusSettings, dq as statusService, dp as listGameservers, gD as gameserverIdOf, aj as member, gE as availability, gF as dailyHistory, gG as statusLabel, gH as overallState, gI as STATUS_HISTORY_DAYS, gJ as statusSample, gB as STATUS_SERVICES, gK as statusKeyRank, gL as statusNotice, gM as noticePhase, gN as noticeEnd, gO as statusNoticeUpdate, gP as sortNotices } from '../nitro/nitro.mjs';
import { and, eq, isNull, sql, gte, or, inArray, asc } from 'drizzle-orm';

function orderedKeys(rows, servers) {
  const pos = (k) => {
    const id = gameserverIdOf(k);
    return id === null ? 0 : servers.findIndex((x) => x.id === id);
  };
  return rows.map((r) => r.key).filter((k) => STATUS_SERVICES.includes(k) || servers.some((x) => x.id === gameserverIdOf(k))).sort((a, b) => statusKeyRank(a) - statusKeyRank(b) || pos(a) - pos(b));
}
async function hourlySamples(db, now) {
  var _a;
  const from = new Date(now.getTime() - (STATUS_HISTORY_DAYS + 1) * 864e5);
  const hour = sql`DATE_FORMAT(${statusSample.at}, '%Y-%m-%d %H:00:00')`;
  const rows = await db.select({ service: statusSample.service, state: statusSample.state, hour, n: sql`COUNT(*)` }).from(statusSample).where(gte(statusSample.at, from)).groupBy(statusSample.service, statusSample.state, hour);
  const out = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const list = (_a = out.get(r.service)) != null ? _a : [];
    list.push({ at: /* @__PURE__ */ new Date(`${String(r.hour).replace(" ", "T")}Z`), state: r.state, count: Number(r.n) });
    out.set(r.service, list);
  }
  return out;
}
function infoFor(key, info, audience, opts, callsigns, myId) {
  var _a, _b, _c, _d;
  if (audience === "public") {
    if (key === "teamspeak" && opts.showCount) return { online: (_a = info.online) != null ? _a : null };
    if (gameserverIdOf(key) !== null) return { players: (_b = info.players) != null ? _b : null, max: (_c = info.max) != null ? _c : null };
    return {};
  }
  const out = { ...info };
  if (key === "teamspeak" && !opts.showCount) delete out.online;
  if (gameserverIdOf(key) !== null) {
    const names = Array.isArray(info.playerNames) && opts.playerList ? info.playerNames : null;
    out.playerNames = names ? names.map((name) => {
      const lower = name.toLowerCase();
      let memberId = null;
      for (const [cs, id] of callsigns) {
        if (cs.length >= 3 && lower.includes(cs)) {
          memberId = id;
          break;
        }
      }
      return { name, member: memberId !== null, me: memberId !== null && memberId === myId };
    }) : null;
  }
  if (key === "skilltree") {
    const cert = info.cert;
    out.certUntil = (_d = cert == null ? void 0 : cert.until) != null ? _d : null;
    delete out.cert;
  }
  return out;
}
async function loadNotices(db, audience, now = /* @__PURE__ */ new Date(), opts = {}) {
  var _a, _b;
  const servers = (_a = opts.servers) != null ? _a : await listGameservers(db);
  const known = (k) => STATUS_SERVICES.includes(k) || servers.some((x) => x.id === gameserverIdOf(k));
  const since = new Date(now.getTime() - ((_b = opts.days) != null ? _b : STATUS_HISTORY_DAYS) * 864e5);
  const rows = await db.select({ n: statusNotice, author: member.callsign }).from(statusNotice).leftJoin(member, eq(member.id, statusNotice.createdById)).where(or(isNull(statusNotice.resolvedAt), gte(statusNotice.startsAt, since), gte(statusNotice.resolvedAt, since)));
  const visible = rows.filter((r) => {
    var _a2;
    return noticePhase(r.n, now) !== "past" || ((_a2 = noticeEnd(r.n, now)) != null ? _a2 : r.n.startsAt) >= since;
  });
  const ids = visible.map((r) => r.n.id);
  const updates = ids.length ? await db.select({ u: statusNoticeUpdate, author: member.callsign }).from(statusNoticeUpdate).leftJoin(member, eq(member.id, statusNoticeUpdate.authorId)).where(inArray(statusNoticeUpdate.noticeId, ids)).orderBy(asc(statusNoticeUpdate.at), asc(statusNoticeUpdate.id)) : [];
  const sorted = sortNotices(visible.map((r) => ({ ...r.n, author: r.author })), now);
  return sorted.map((n) => {
    var _a2, _b2, _c, _d, _e;
    const end = noticeEnd(n, now);
    const services = n.services.filter(known);
    return {
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      services,
      serviceLabels: services.map((k) => statusLabel(k, servers)),
      startsAt: n.startsAt.toISOString(),
      endsAt: (_b2 = (_a2 = n.endsAt) == null ? void 0 : _a2.toISOString()) != null ? _b2 : null,
      resolvedAt: (_d = (_c = n.resolvedAt) == null ? void 0 : _c.toISOString()) != null ? _d : null,
      endedAt: (_e = end == null ? void 0 : end.toISOString()) != null ? _e : null,
      phase: noticePhase(n, now),
      auto: n.auto,
      discordPost: audience === "manager" ? n.discordPost : false,
      notifyAll: audience === "manager" ? n.notifyAll : false,
      author: audience === "public" ? null : n.author,
      updates: updates.filter((u) => u.u.noticeId === n.id).map((u) => ({ id: u.u.id, at: u.u.at.toISOString(), text: u.u.text, author: audience === "public" ? null : u.author }))
    };
  });
}
async function statusPage(db, audience, viewer = { memberId: null }, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const st = await loadStatusSettings(db);
  const rows = await db.select().from(statusService);
  const servers = await listGameservers(db);
  const samples = await hourlySamples(db, now);
  const callsigns = /* @__PURE__ */ new Map();
  if (audience !== "public" && rows.some((r) => gameserverIdOf(r.key) !== null)) {
    const ms = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn)));
    for (const m of ms) callsigns.set(m.callsign.toLowerCase(), m.id);
  }
  const services = orderedKeys(rows, servers).flatMap((key) => {
    var _a2, _b2, _c, _d, _e, _f;
    const r = rows.find((x) => x.key === key);
    if (!r) return [];
    const smp = (_a2 = samples.get(key)) != null ? _a2 : [];
    const srv = (_b2 = servers.find((x) => x.id === gameserverIdOf(key))) != null ? _b2 : null;
    const info = infoFor(key, (_c = r.info) != null ? _c : {}, audience, { showCount: st.teamspeak.showCount, playerList: st.gameserver.playerList }, callsigns, viewer.memberId);
    if (srv && audience !== "public") Object.assign(info, { address: `${srv.host}:${srv.gamePort}`, note: srv.note || null });
    return [{
      key,
      serverId: (_d = srv == null ? void 0 : srv.id) != null ? _d : null,
      label: statusLabel(key, servers),
      state: r.state,
      since: r.since.toISOString(),
      checkedAt: (_f = (_e = r.checkedAt) == null ? void 0 : _e.toISOString()) != null ? _f : null,
      latencyMs: audience === "public" ? null : r.latencyMs,
      info,
      error: audience === "manager" ? r.error : null,
      history: dailyHistory(smp, now),
      availability: availability(smp)
    }];
  });
  const checked = (_a = rows.map((r) => r.checkedAt).filter((d) => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0]) != null ? _a : null;
  return {
    checkedAt: (_b = checked == null ? void 0 : checked.toISOString()) != null ? _b : null,
    overall: overallState(services.map((x) => x.state)),
    services,
    notices: await loadNotices(db, audience, now, { servers }),
    publicPage: st.public
  };
}
async function statusSummary(db, now = /* @__PURE__ */ new Date()) {
  const rows = await db.select().from(statusService);
  const st = await loadStatusSettings(db);
  const servers = await listGameservers(db);
  const all = await loadNotices(db, "member", now, { days: 1, servers });
  const notices = all.filter((n) => n.phase === "active");
  const planned = all.filter((n) => n.phase === "planned" && n.kind === "maintenance" && Date.parse(n.startsAt) - now.getTime() <= 864e5);
  return {
    overall: overallState(orderedKeys(rows, servers).map((k) => rows.find((r) => r.key === k).state)),
    services: orderedKeys(rows, servers).flatMap((key) => {
      var _a, _b, _c, _d, _e;
      const r = rows.find((x) => x.key === key);
      if (!r) return [];
      const info = (_a = r.info) != null ? _a : {};
      const game = gameserverIdOf(key) !== null;
      return [{
        key,
        serverId: gameserverIdOf(key),
        label: statusLabel(key, servers),
        state: r.state,
        since: r.since.toISOString(),
        online: key === "teamspeak" && st.teamspeak.showCount ? (_b = info.online) != null ? _b : null : null,
        players: game ? (_c = info.players) != null ? _c : null : null,
        max: game ? (_d = info.max) != null ? _d : null : null,
        map: game ? (_e = info.map) != null ? _e : null : null
      }];
    }),
    notices: notices.map((n) => ({ id: n.id, kind: n.kind, title: n.title, services: n.services, serviceLabels: n.serviceLabels, startsAt: n.startsAt, endsAt: n.endsAt })),
    planned: planned.map((n) => ({ id: n.id, title: n.title, services: n.services, serviceLabels: n.serviceLabels, startsAt: n.startsAt, endsAt: n.endsAt }))
  };
}

export { statusSummary as a, statusPage as s };
//# sourceMappingURL=views.mjs.map
