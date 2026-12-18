import { V as setting, eR as MISSION_CALENDAR_SETTING, eS as normalizeMissionCalendarSettings, eT as localRange, eU as isIsoDay, eV as germanDay, eW as findClashes, eX as clashMessage, eY as canPlanMissions, eZ as canRequestPlans, eG as berlinDate, e_ as statKind, e$ as mayPlanType, f0 as planUntil, bq as catalogMap, br as catalogLoadout, am as member, f1 as resolveAudience, f2 as missionPlan, f3 as ownsPlan, F as ServiceError, L as auditLog, f4 as slotError, f5 as PLAN_LIMITS, f6 as missionPlanBlock, bt as mission, f7 as missionZeus, f8 as missionPlanLog, f9 as pastKind, fa as timeSpan, cM as notifyMembers, fb as toBerlin } from '../nitro/nitro.mjs';
import { f as sortByName } from './mission-admin.mjs';
import { eq, asc, and, isNotNull, isNull, gte, inArray } from 'drizzle-orm';

const LINK = (id) => `/portal/kalender?eintrag=${id}`;
async function loadCalendarSettings(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, MISSION_CALENDAR_SETTING)).limit(1);
  return normalizeMissionCalendarSettings(row == null ? void 0 : row.value);
}
async function saveCalendarSettings(db, actor, input) {
  if (input.until !== null && !isIsoDay(input.until)) throw new ServiceError("Bitte ein g\xFCltiges Datum w\xE4hlen.");
  const value = { until: input.until };
  await db.insert(setting).values({ key: MISSION_CALENDAR_SETTING, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } });
  await db.insert(auditLog).values({ actorId: actor.id, action: "missionCalendar.settings", entity: "setting", entityId: MISSION_CALENDAR_SETTING, data: { ...value } });
  return value;
}
const SHOWN_MISSION = ["published", "ended", "cancelled"];
const BUSY_MISSION = /* @__PURE__ */ new Set(["published", "pending_approval"]);
const localMinute = (d) => {
  const b = toBerlin(d);
  return Date.UTC(b.year, b.month - 1, b.day) / 6e4 + b.hour * 60 + b.minute;
};
const hhmm = (d) => {
  const b = toBerlin(d);
  return `${String(b.hour).padStart(2, "0")}:${String(b.minute).padStart(2, "0")}`;
};
async function loadWorld(db, missionIds = "all") {
  const statuses = missionIds === "all" ? [...SHOWN_MISSION, "pending_approval"] : ["published", "pending_approval"];
  const [plans, blocks, missions, maps, loadouts, settings] = await Promise.all([
    db.select().from(missionPlan).orderBy(asc(missionPlan.day), asc(missionPlan.startTime), asc(missionPlan.id)),
    db.select().from(missionPlanBlock).orderBy(asc(missionPlanBlock.day)),
    db.select({
      id: mission.id,
      eventNo: mission.eventNo,
      type: mission.type,
      status: mission.status,
      title: mission.title,
      startsAt: mission.startsAt,
      endsAt: mission.endsAt,
      abortedAt: mission.abortedAt,
      mapId: mission.mapId,
      mapName: mission.mapName,
      loadoutId: mission.loadoutId,
      builderId: mission.builderId
    }).from(mission).where(inArray(mission.status, [...statuses])),
    db.select({ id: catalogMap.id, name: catalogMap.name }).from(catalogMap),
    db.select({ id: catalogLoadout.id, name: catalogLoadout.name }).from(catalogLoadout),
    loadCalendarSettings(db)
  ]);
  const linked = plans.map((p) => p.missionId).filter((x) => x !== null);
  const extra = linked.filter((id) => !missions.some((m) => m.id === id));
  const more = extra.length ? await db.select({
    id: mission.id,
    eventNo: mission.eventNo,
    type: mission.type,
    status: mission.status,
    title: mission.title,
    startsAt: mission.startsAt,
    endsAt: mission.endsAt,
    abortedAt: mission.abortedAt,
    mapId: mission.mapId,
    mapName: mission.mapName,
    loadoutId: mission.loadoutId,
    builderId: mission.builderId
  }).from(mission).where(inArray(mission.id, extra)) : [];
  const all = [...missions, ...more];
  const zeus = all.length ? await db.select({ missionId: missionZeus.missionId, memberId: missionZeus.memberId }).from(missionZeus).where(and(inArray(missionZeus.missionId, all.map((m) => m.id)), eq(missionZeus.position, 1))) : [];
  const zeusOf = new Map(zeus.map((z) => [z.missionId, z.memberId]));
  const ids = /* @__PURE__ */ new Set();
  for (const p of plans) for (const x of [p.mainZeusId, p.builderId, p.createdById, p.decidedById]) if (x) ids.add(x);
  for (const m of all) {
    if (m.builderId) ids.add(m.builderId);
    const z = zeusOf.get(m.id);
    if (z) ids.add(z);
  }
  const people = ids.size ? await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, [...ids])) : [];
  return {
    plans,
    blocks,
    missions: new Map(all.map((m) => {
      var _a;
      return [m.id, { ...m, aborted: !!m.abortedAt, zeusId: (_a = zeusOf.get(m.id)) != null ? _a : null }];
    })),
    names: new Map(people.map((p) => [p.id, p.callsign])),
    maps: new Map(maps.map((m) => [m.id, m.name])),
    loadouts: new Map(loadouts.map((l) => [l.id, l.name])),
    settings
  };
}
const isLive = (p) => p.status === "pending" || p.status === "approved";
function planRange(p, w) {
  const m = p.missionId ? w.missions.get(p.missionId) : null;
  if (m) return [localMinute(m.startsAt), localMinute(m.endsAt)];
  return localRange(p.day, p.startTime, p.endTime);
}
function planBusy(p, w) {
  if (!isLive(p)) return false;
  const m = p.missionId ? w.missions.get(p.missionId) : null;
  return !m || m.status !== "cancelled";
}
function occupants(w, viewer) {
  const plan = canPlanMissions(viewer);
  const label = (p, range, what = "") => {
    const shown = p.status === "approved" || plan || ownsPlan(viewer, p);
    const span = spanOf(range);
    return shown ? `\u201E${p.title}\u201C ${span}${what}` : `einem Antrag ${span}`;
  };
  const out = [];
  const linked = /* @__PURE__ */ new Set();
  for (const p of w.plans) {
    if (p.missionId) linked.add(p.missionId);
    if (!planBusy(p, w)) continue;
    const r = planRange(p, w);
    if (r) out.push({ key: `p${p.id}`, planId: p.id, label: label(p, r), range: r });
    if (p.changeKind === "move" && p.changeDay && p.changeStart && p.changeEnd) {
      const c = localRange(p.changeDay, p.changeStart, p.changeEnd);
      if (c) out.push({ key: `c${p.id}`, planId: p.id, label: label(p, c, " (beantragte Verschiebung)"), range: c });
    }
  }
  for (const m of w.missions.values()) {
    if (linked.has(m.id) || !BUSY_MISSION.has(m.status)) continue;
    out.push({ key: `m${m.id}`, planId: null, label: `der Mission \u201E${m.title}\u201C ${hhmm(m.startsAt)}\u2013${hhmm(m.endsAt)}`, range: [localMinute(m.startsAt), localMinute(m.endsAt)] });
  }
  return out;
}
function spanOf(r) {
  const t = (x) => {
    const m = (x % 1440 + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  return timeSpan(t(r[0]), t(r[1]));
}
function ctx(w, viewer, today, skip = []) {
  return {
    today,
    until: planUntil(w.settings, today),
    blockedDays: new Set(w.blocks.map((b) => b.day)),
    occupants: occupants(w, viewer),
    skipPlanIds: skip
  };
}
const berlinToday = (now = /* @__PURE__ */ new Date()) => berlinDate(now);
const NO_CAN = { edit: false, editZeus: false, move: false, moveNeedsApproval: false, swap: false, cancel: false, decide: false, decideChange: false, withdrawChange: false, createMission: false, retry: false };
function person(w, id) {
  var _a;
  return id ? { id, name: (_a = w.names.get(id)) != null ? _a : "Ehemaliges Mitglied" } : null;
}
function planItem(p, w, viewer, today, logs) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
  const plan = canPlanMissions(viewer);
  const mine = ownsPlan(viewer, p);
  const request = canRequestPlans(viewer);
  if (p.status === "rejected" && !plan && !mine) return null;
  if (p.status === "pending" && !plan && !mine && !request) return null;
  const masked = p.status === "pending" && !plan && !mine;
  const m = p.missionId ? (_a = w.missions.get(p.missionId)) != null ? _a : null : null;
  const day = m ? berlinDate(m.startsAt) : p.day;
  const start = m ? hhmm(m.startsAt) : p.startTime;
  const end = m ? hhmm(m.endsAt) : p.endTime;
  const outcome = { day, status: p.status, mission: m ? { status: m.status, aborted: m.aborted } : null };
  const future = day >= today;
  const free = future && isLive(p) && !m;
  let change = null;
  if (p.changeKind === "move" && p.changeDay && p.changeStart && p.changeEnd) change = { kind: "move", day: p.changeDay, start: p.changeStart, end: p.changeEnd };
  if (p.changeKind === "swap" && p.changeSwapId) {
    const o = w.plans.find((x) => x.id === p.changeSwapId);
    if (o) change = { kind: "swap", withId: o.id, withTitle: o.title, withDay: o.day };
  }
  if (change && !plan && !mine) change = null;
  if (masked) {
    return {
      key: `p${p.id}`,
      planId: p.id,
      missionId: null,
      eventNo: null,
      day,
      start,
      end,
      type: p.type,
      title: "Angefragt",
      zeus: null,
      builder: null,
      mapId: null,
      mapName: "",
      map: "",
      loadoutId: null,
      loadout: "",
      comment: "",
      status: "pending",
      statusNote: "",
      mission: null,
      past: null,
      masked: true,
      mine: false,
      change: null,
      log: [],
      can: NO_CAN
    };
  }
  const canTouch = (plan || mine) && free;
  return {
    key: `p${p.id}`,
    planId: p.id,
    missionId: (_b = m == null ? void 0 : m.id) != null ? _b : null,
    eventNo: (_c = m == null ? void 0 : m.eventNo) != null ? _c : null,
    day,
    start,
    end,
    type: (_d = m == null ? void 0 : m.type) != null ? _d : p.type,
    title: (_e = m == null ? void 0 : m.title) != null ? _e : p.title,
    zeus: person(w, m ? (_f = m.zeusId) != null ? _f : p.mainZeusId : p.mainZeusId),
    builder: person(w, m ? m.builderId : p.builderId),
    mapId: p.mapId,
    mapName: p.mapName,
    map: m ? m.mapId ? (_g = w.maps.get(m.mapId)) != null ? _g : m.mapName : m.mapName : p.mapId ? (_h = w.maps.get(p.mapId)) != null ? _h : p.mapName : p.mapName,
    loadoutId: p.loadoutId,
    loadout: (m ? m.loadoutId : p.loadoutId) ? (_i = w.loadouts.get(m ? m.loadoutId : p.loadoutId)) != null ? _i : "" : "",
    comment: p.comment,
    status: p.status,
    statusNote: p.status === "rejected" || p.status === "cancelled" ? p.statusNote : "",
    mission: m ? { status: m.status, aborted: m.aborted } : null,
    past: pastKind(outcome, today),
    masked: false,
    mine,
    change,
    log: (_j = logs.get(p.id)) != null ? _j : [],
    can: {
      edit: canTouch && !change,
      editZeus: canTouch && !change && (plan || p.status === "pending"),
      move: canTouch && !change,
      moveNeedsApproval: !plan && p.status === "approved",
      swap: canTouch && !change && p.status === "approved",
      cancel: canTouch && !change,
      decide: plan && p.status === "pending" && future,
      decideChange: plan && !!change,
      withdrawChange: !!change && (mine || plan),
      createMission: free && p.status === "approved" && !change && (mine || plan) && viewer.permissions.includes("mission.create"),
      retry: mine && p.status === "rejected"
    }
  };
}
function missionItem(m, w, today) {
  var _a, _b;
  const day = berlinDate(m.startsAt);
  return {
    key: `m${m.id}`,
    planId: null,
    missionId: m.id,
    eventNo: m.eventNo,
    day,
    start: hhmm(m.startsAt),
    end: hhmm(m.endsAt),
    type: m.type,
    title: m.title,
    zeus: person(w, m.zeusId),
    builder: person(w, m.builderId),
    mapId: m.mapId,
    mapName: m.mapName,
    map: m.mapId ? (_a = w.maps.get(m.mapId)) != null ? _a : m.mapName : m.mapName,
    loadoutId: m.loadoutId,
    loadout: m.loadoutId ? (_b = w.loadouts.get(m.loadoutId)) != null ? _b : "" : "",
    comment: "",
    status: null,
    statusNote: "",
    mission: { status: m.status, aborted: m.aborted },
    past: pastKind({ day, status: null, mission: { status: m.status, aborted: m.aborted } }, today),
    masked: false,
    mine: false,
    change: null,
    log: [],
    can: NO_CAN
  };
}
async function loadLogs(db, planIds, names) {
  var _a, _b;
  const out = /* @__PURE__ */ new Map();
  if (!planIds.length) return out;
  const rows = await db.select().from(missionPlanLog).where(inArray(missionPlanLog.planId, planIds)).orderBy(asc(missionPlanLog.at), asc(missionPlanLog.id));
  const missing = [...new Set(rows.map((r) => r.actorId).filter((x) => !!x && !names.has(x)))];
  if (missing.length) for (const p of await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, missing))) names.set(p.id, p.callsign);
  for (const r of rows) {
    const list = (_a = out.get(r.planId)) != null ? _a : [];
    list.push({ at: r.at.toISOString(), who: r.actorId ? (_b = names.get(r.actorId)) != null ? _b : "Ehemaliges Mitglied" : "Portal", text: r.text });
    out.set(r.planId, list);
  }
  return out;
}
async function loadCalendar(db, viewer, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
  const today = berlinToday(now);
  const w = await loadWorld(db);
  const plan = canPlanMissions(viewer);
  const request = canRequestPlans(viewer);
  const logs = await loadLogs(db, w.plans.map((p) => p.id), w.names);
  const items = [];
  const linked = /* @__PURE__ */ new Set();
  for (const p of w.plans) {
    if (p.missionId) linked.add(p.missionId);
    const it = planItem(p, w, viewer, today, logs);
    if (it) items.push(it);
  }
  for (const m of w.missions.values()) {
    if (linked.has(m.id) || m.status === "pending_approval") continue;
    items.push(missionItem(m, w, today));
  }
  items.sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start));
  const stats = [];
  if (request) {
    for (const p of w.plans) {
      const m = p.missionId ? (_a = w.missions.get(p.missionId)) != null ? _a : null : null;
      const day = m ? berlinDate(m.startsAt) : p.day;
      const kind = statKind({ day, status: p.status, mission: m ? { status: m.status, aborted: m.aborted } : null }, today);
      if (kind) stats.push({ day, type: (_b = m == null ? void 0 : m.type) != null ? _b : p.type, zeus: (_e = (_d = person(w, m ? (_c = m.zeusId) != null ? _c : p.mainZeusId : p.mainZeusId)) == null ? void 0 : _d.name) != null ? _e : null, builder: (_g = (_f = person(w, m ? m.builderId : p.builderId)) == null ? void 0 : _f.name) != null ? _g : null, kind });
    }
    for (const m of w.missions.values()) {
      if (linked.has(m.id) || m.status === "pending_approval") continue;
      const day = berlinDate(m.startsAt);
      const kind = statKind({ day, status: null, mission: { status: m.status, aborted: m.aborted } }, today);
      if (kind) stats.push({ day, type: m.type, zeus: (_i = (_h = person(w, m.zeusId)) == null ? void 0 : _h.name) != null ? _i : null, builder: (_k = (_j = person(w, m.builderId)) == null ? void 0 : _j.name) != null ? _k : null, kind });
    }
  }
  return {
    today,
    until: planUntil(w.settings, today),
    untilSet: w.settings.until !== null,
    items,
    blocks: w.blocks.map((b) => ({ id: b.id, day: b.day, label: b.label, note: b.note })),
    stats,
    can: { plan, request, superuser: viewer.isSuperuser, training: mayPlanType(viewer, "training"), drill: mayPlanType(viewer, "drill") }
  };
}
async function calendarLists(db) {
  const [maps, loadouts, members] = await Promise.all([
    db.select({ id: catalogMap.id, name: catalogMap.name }).from(catalogMap),
    db.select({ id: catalogLoadout.id, name: catalogLoadout.name }).from(catalogLoadout).orderBy(asc(catalogLoadout.sort)),
    db.select({ id: member.id, name: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNotNull(member.callsign))).orderBy(asc(member.callsign))
  ]);
  const active = await resolveAudience(db, null);
  const set = new Set(active);
  return { maps: sortByName(maps), loadouts, members: members.filter((m) => set.has(m.id)) };
}
async function addLog(db, planId, actorId, text) {
  await db.insert(missionPlanLog).values({ planId, actorId, text: text.slice(0, 300) });
}
async function planners(db, except) {
  const ids = await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ["mission.plan"] });
  return ids.filter((id) => id !== except);
}
const owners = (p, except) => [...new Set([p.createdById, p.mainZeusId, p.builderId].filter((x) => !!x && x !== except))];
async function tell(db, ids, title, body, planId) {
  if (ids.length) await notifyMembers(db, ids, { title, body, link: LINK(planId) });
}
function checkFields(v, f) {
  const title = f.title.trim();
  const mapName = f.mapId ? "" : f.mapName.trim();
  const errors = [];
  if (!title) errors.push("Titel fehlt.");
  if (title.length > PLAN_LIMITS.title) errors.push(`Titel: h\xF6chstens ${PLAN_LIMITS.title} Zeichen.`);
  if (!f.mainZeusId) errors.push("Hauptzeus fehlt.");
  if (!f.mapId && !mapName) errors.push("Karte fehlt.");
  if (mapName.length > PLAN_LIMITS.mapName) errors.push("Karte: zu lang.");
  if (f.comment.length > PLAN_LIMITS.comment) errors.push(`Kommentar: h\xF6chstens ${PLAN_LIMITS.comment} Zeichen.`);
  if (!mayPlanType(v, f.type)) errors.push(f.type === "training" ? "Ausbildungen planen nur Personen mit \u201EAusbildungen erstellen\u201C." : "Man\xF6ver planen nur Personen mit \u201EMan\xF6ver erstellen\u201C.");
  if (errors.length) throw new ServiceError(errors.join(" "));
  return { ...f, title, mapName, comment: f.comment.trim() };
}
async function refsExist(db, f) {
  const ids = [f.mainZeusId, f.builderId].filter((x) => !!x);
  if (ids.length) {
    const found = await db.select({ id: member.id }).from(member).where(inArray(member.id, ids));
    if (found.length !== new Set(ids).size) throw new ServiceError("Unbekannte Person.");
  }
  if (f.mapId && !(await db.select({ id: catalogMap.id }).from(catalogMap).where(eq(catalogMap.id, f.mapId))).length) throw new ServiceError("Unbekannte Karte.");
  if (f.loadoutId && !(await db.select({ id: catalogLoadout.id }).from(catalogLoadout).where(eq(catalogLoadout.id, f.loadoutId))).length) throw new ServiceError("Unbekannte Ausr\xFCstung.");
}
const at = (day, start, end) => `${germanDay(day)} ${timeSpan(start, end)}`;
async function createPlan(db, v, input, now = /* @__PURE__ */ new Date()) {
  if (!canRequestPlans(v)) throw new ServiceError("Vorplanen nur mit \u201EMissionen erstellen\u201C.", 403);
  const f = checkFields(v, input);
  await refsExist(db, f);
  const today = berlinToday(now);
  const w = await loadWorld(db, "busy");
  const err = slotError(input, ctx(w, v, today));
  if (err) throw new ServiceError(err);
  const plan = canPlanMissions(v);
  const [r] = await db.insert(missionPlan).values({
    day: input.day,
    startTime: input.start,
    endTime: input.end,
    ...f,
    status: plan ? "approved" : "pending",
    decidedById: plan ? v.id : null,
    decidedAt: plan ? now : null,
    createdById: v.id
  }).$returningId();
  const id = r.id;
  await addLog(db, id, v.id, plan ? "eingetragen und genehmigt" : "beantragt");
  const when = at(input.day, input.start, input.end);
  if (plan) {
    if (f.mainZeusId && f.mainZeusId !== v.id) await tell(db, [f.mainZeusId], "Mission vorgeplant", `\u201E${f.title}\u201C am ${when} steht im Kalender, mit dir als Hauptzeus (verantwortlich).`, id);
    if (f.builderId && f.builderId !== v.id && f.builderId !== f.mainZeusId) await tell(db, [f.builderId], "Mission vorgeplant", `\u201E${f.title}\u201C am ${when} steht im Kalender, mit dir als Missionsbauer.`, id);
  } else {
    await tell(db, await planners(db, v.id), "Neuer Kalender-Antrag", `${v.callsign} m\xF6chte \u201E${f.title}\u201C am ${when} vorplanen.`, id);
  }
  return { id, status: plan ? "approved" : "pending" };
}
async function getPlan(db, id) {
  const [p] = await db.select().from(missionPlan).where(eq(missionPlan.id, id)).limit(1);
  if (!p) throw new ServiceError("Eintrag nicht gefunden.", 404);
  return p;
}
const clearChange = { changeKind: null, changeDay: null, changeStart: null, changeEnd: null, changeSwapId: null, changeById: null };
async function planAction(db, v, id, a, now = /* @__PURE__ */ new Date()) {
  var _a;
  const p = await getPlan(db, id);
  const plan = canPlanMissions(v);
  const mine = ownsPlan(v, p);
  const today = berlinToday(now);
  const w = await loadWorld(db, "busy");
  if (!plan && !mine) throw new ServiceError("Nur Antragsteller, Hauptzeus, Missionsbauer und die Vorplanung \xE4ndern diesen Eintrag.", 403);
  const open = isLive(p) && !p.missionId && p.day >= today;
  const needOpen = () => {
    if (!open) throw new ServiceError(p.missionId ? "Aus dem Eintrag ist schon eine Mission entstanden; \xC4nderungen an der Mission." : "Der Eintrag ist nicht mehr \xE4nderbar.");
    if (p.changeKind) throw new ServiceError("Es liegt schon ein \xC4nderungsantrag vor.");
  };
  const needPlan = () => {
    if (!plan) throw new ServiceError("Nur mit \u201EMissionsvorplanung\u201C.", 403);
  };
  const when = at(p.day, p.startTime, p.endTime);
  switch (a.action) {
    case "edit": {
      needOpen();
      const f = checkFields(v, a.fields);
      await refsExist(db, f);
      if (f.mainZeusId !== p.mainZeusId && p.status === "approved" && !plan) throw new ServiceError("Den Hauptzeus eines genehmigten Eintrags \xE4ndert nur die Vorplanung.", 403);
      if (f.type !== p.type && !mayPlanType(v, f.type)) throw new ServiceError("Diese Art darfst du nicht planen.", 403);
      await db.update(missionPlan).set(f).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, f.mainZeusId !== p.mainZeusId ? `bearbeitet, Hauptzeus jetzt ${(_a = w.names.get(f.mainZeusId)) != null ? _a : "?"}` : "bearbeitet");
      if (f.mainZeusId && f.mainZeusId !== p.mainZeusId && f.mainZeusId !== v.id) await tell(db, [f.mainZeusId], "Du bist Hauptzeus", `\u201E${f.title}\u201C am ${when}: du bist jetzt Hauptzeus (verantwortlich).`, id);
      return { ok: true };
    }
    case "approve": {
      needPlan();
      if (p.status !== "pending") throw new ServiceError("Der Antrag ist nicht mehr offen.");
      const err = slotError({ day: p.day, start: p.startTime, end: p.endTime }, { ...ctx(w, v, today, [p.id]) });
      if (err) throw new ServiceError(err);
      await db.update(missionPlan).set({ status: "approved", decidedById: v.id, decidedAt: now, statusNote: "" }).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, "genehmigt");
      await tell(db, owners(p, v.id), "Kalender-Antrag genehmigt", `\u201E${p.title}\u201C am ${when} ist genehmigt.`, id);
      return { ok: true };
    }
    case "reject": {
      needPlan();
      if (p.status !== "pending") throw new ServiceError("Der Antrag ist nicht mehr offen.");
      const note = a.note.trim();
      if (!note) throw new ServiceError("Bitte kurz begr\xFCnden.");
      await db.update(missionPlan).set({ status: "rejected", statusNote: note.slice(0, PLAN_LIMITS.note), decidedById: v.id, decidedAt: now }).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, `abgelehnt: ${note}`);
      await tell(db, owners(p, v.id), "Kalender-Antrag abgelehnt", `\u201E${p.title}\u201C am ${when}: ${note}`, id);
      return { ok: true };
    }
    case "cancel": {
      needOpen();
      const note = a.note.trim().slice(0, PLAN_LIMITS.note);
      const withdrawn = p.status === "pending";
      await db.update(missionPlan).set({ status: "cancelled", statusNote: note, ...clearChange }).where(eq(missionPlan.id, id));
      await db.update(missionPlan).set(clearChange).where(eq(missionPlan.changeSwapId, id));
      await addLog(db, id, v.id, withdrawn ? "Antrag zur\xFCckgezogen" : `abgesagt${note ? `: ${note}` : ""}`);
      if (!withdrawn) {
        const to = plan ? owners(p, v.id) : await planners(db, v.id);
        await tell(db, to, "Vorgeplante Mission abgesagt", `${v.callsign} hat \u201E${p.title}\u201C am ${when} abgesagt${note ? `: ${note}` : "."}`, id);
      }
      return { ok: true };
    }
    case "move":
    case "retry": {
      if (a.action === "retry") {
        if (p.status !== "rejected" || !mine) throw new ServiceError("Nur abgelehnte eigene Antr\xE4ge lassen sich neu beantragen.");
      } else needOpen();
      if (a.day === p.day && a.start === p.startTime && a.end === p.endTime && a.action === "move") throw new ServiceError("Nichts ge\xE4ndert.");
      const err = slotError(a, ctx(w, v, today, [p.id]));
      if (err) throw new ServiceError(err);
      const to = at(a.day, a.start, a.end);
      if (a.action === "retry") {
        const direct = plan;
        await db.update(missionPlan).set({ day: a.day, startTime: a.start, endTime: a.end, status: direct ? "approved" : "pending", statusNote: "", decidedById: direct ? v.id : null, decidedAt: direct ? now : null }).where(eq(missionPlan.id, id));
        await addLog(db, id, v.id, `neu beantragt f\xFCr ${to}`);
        if (!direct) await tell(db, await planners(db, v.id), "Neuer Kalender-Antrag", `${v.callsign} m\xF6chte \u201E${p.title}\u201C am ${to} vorplanen.`, id);
        return { ok: true };
      }
      if (plan || p.status === "pending") {
        await db.update(missionPlan).set({ day: a.day, startTime: a.start, endTime: a.end }).where(eq(missionPlan.id, id));
        await addLog(db, id, v.id, p.status === "pending" && !plan ? `Antrag auf ${to} ge\xE4ndert` : `verschoben von ${when} auf ${to}`);
        if (plan && p.status === "approved") await tell(db, owners(p, v.id), "Vorgeplante Mission verschoben", `\u201E${p.title}\u201C liegt jetzt am ${to} (vorher ${when}).`, id);
        return { ok: true, direct: true };
      }
      await db.update(missionPlan).set({ changeKind: "move", changeDay: a.day, changeStart: a.start, changeEnd: a.end, changeSwapId: null, changeById: v.id }).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, `Verschiebung auf ${to} beantragt`);
      await tell(db, await planners(db, v.id), "Verschiebung beantragt", `${v.callsign} m\xF6chte \u201E${p.title}\u201C von ${when} auf ${to} verschieben.`, id);
      return { ok: true, direct: false };
    }
    case "swap": {
      needOpen();
      if (p.status !== "approved") throw new ServiceError("Tauschen geht nur mit genehmigten Eintr\xE4gen.");
      const o = await getPlan(db, a.withId);
      if (o.id === p.id || o.status !== "approved" || o.missionId || o.day < today || o.changeKind) throw new ServiceError("Mit diesem Eintrag kann nicht getauscht werden (nur genehmigte, kommende Eintr\xE4ge ohne Mission und ohne offenen Antrag).");
      if (plan) {
        await swapSlots(db, w, v, p, o, today);
        await addLog(db, p.id, v.id, `getauscht mit \u201E${o.title}\u201C (jetzt ${at(o.day, o.startTime, o.endTime)})`);
        await addLog(db, o.id, v.id, `getauscht mit \u201E${p.title}\u201C (jetzt ${when})`);
        await tell(db, [.../* @__PURE__ */ new Set([...owners(p, v.id), ...owners(o, v.id)])], "Vorgeplante Missionen getauscht", `\u201E${p.title}\u201C und \u201E${o.title}\u201C haben Datum und Uhrzeit getauscht.`, p.id);
        return { ok: true, direct: true };
      }
      await db.update(missionPlan).set({ changeKind: "swap", changeSwapId: o.id, changeDay: null, changeStart: null, changeEnd: null, changeById: v.id }).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, `Tausch mit \u201E${o.title}\u201C (${at(o.day, o.startTime, o.endTime)}) beantragt`);
      await tell(db, [.../* @__PURE__ */ new Set([...await planners(db, v.id), ...owners(o, v.id)])], "Tausch beantragt", `${v.callsign} m\xF6chte \u201E${p.title}\u201C (${when}) mit \u201E${o.title}\u201C (${at(o.day, o.startTime, o.endTime)}) tauschen.`, id);
      return { ok: true, direct: false };
    }
    case "approveChange": {
      needPlan();
      if (!p.changeKind) throw new ServiceError("Es liegt kein \xC4nderungsantrag vor.");
      if (p.changeKind === "move") {
        const c = { day: p.changeDay, start: p.changeStart, end: p.changeEnd };
        const err = slotError(c, ctx(w, v, today, [p.id]));
        if (err) throw new ServiceError(err);
        await db.update(missionPlan).set({ day: c.day, startTime: c.start, endTime: c.end, ...clearChange }).where(eq(missionPlan.id, id));
        await addLog(db, id, v.id, `Verschiebung genehmigt: ${when} \u2192 ${at(c.day, c.start, c.end)}`);
      } else {
        const o = p.changeSwapId ? await getPlan(db, p.changeSwapId) : null;
        if (!o || o.status !== "approved" || o.missionId) {
          await db.update(missionPlan).set(clearChange).where(eq(missionPlan.id, id));
          throw new ServiceError("Der Tauschpartner ist nicht mehr verf\xFCgbar; der Antrag wurde verworfen.");
        }
        await swapSlots(db, w, v, p, o, today);
        await addLog(db, id, v.id, `Tausch mit \u201E${o.title}\u201C genehmigt`);
        await addLog(db, o.id, v.id, `getauscht mit \u201E${p.title}\u201C (jetzt ${when})`);
        await tell(db, owners(o, v.id), "Vorgeplante Mission getauscht", `\u201E${o.title}\u201C liegt jetzt am ${when} (Tausch mit \u201E${p.title}\u201C).`, o.id);
      }
      await tell(db, owners(p, v.id), "\xC4nderung genehmigt", `Deine \xC4nderung an \u201E${p.title}\u201C ist genehmigt.`, id);
      return { ok: true };
    }
    case "rejectChange": {
      needPlan();
      if (!p.changeKind) throw new ServiceError("Es liegt kein \xC4nderungsantrag vor.");
      const note = a.note.trim();
      if (!note) throw new ServiceError("Bitte kurz begr\xFCnden.");
      await db.update(missionPlan).set(clearChange).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, `\xC4nderung abgelehnt: ${note}`);
      await tell(db, owners(p, v.id), "\xC4nderung abgelehnt", `\u201E${p.title}\u201C bleibt am ${when}: ${note}`, id);
      return { ok: true };
    }
    case "withdrawChange": {
      if (!p.changeKind) throw new ServiceError("Es liegt kein \xC4nderungsantrag vor.");
      await db.update(missionPlan).set(clearChange).where(eq(missionPlan.id, id));
      await addLog(db, id, v.id, "\xC4nderungsantrag zur\xFCckgezogen");
      return { ok: true };
    }
  }
}
async function swapSlots(db, w, v, a, b, today) {
  const c = ctx(w, v, today, [a.id, b.id]);
  const errA = slotError({ day: b.day, start: b.startTime, end: b.endTime }, c);
  const errB = slotError({ day: a.day, start: a.startTime, end: a.endTime }, c);
  if (errA || errB) throw new ServiceError(errA != null ? errA : errB);
  await db.update(missionPlan).set({ day: b.day, startTime: b.startTime, endTime: b.endTime, ...clearChange }).where(eq(missionPlan.id, a.id));
  await db.update(missionPlan).set({ day: a.day, startTime: a.startTime, endTime: a.endTime, ...clearChange }).where(eq(missionPlan.id, b.id));
}
async function saveBlock(db, v, input, now = /* @__PURE__ */ new Date()) {
  if (!canPlanMissions(v)) throw new ServiceError("Sperrtage nur mit \u201EMissionsvorplanung\u201C.", 403);
  if (!isIsoDay(input.day)) throw new ServiceError("Bitte ein g\xFCltiges Datum w\xE4hlen.");
  const label = input.label.trim();
  if (!label) throw new ServiceError("Bezeichnung fehlt.");
  if (input.day < berlinToday(now)) throw new ServiceError("Der Tag liegt in der Vergangenheit.");
  const w = await loadWorld(db, "busy");
  const base = localRange(input.day, "00:00", "23:59")[0];
  const busy = occupants(w, v).filter((o) => o.key[0] !== "c" && o.range[0] < base + 1440 && base < o.range[1]);
  if (busy.length) throw new ServiceError(`An diesem Tag steht schon ${busy.map((b) => b.label).join(", ")}. Erst verschieben oder absagen (ein Sperrtag sperrt den ganzen Tag).`);
  const other = w.blocks.find((b) => b.day === input.day && b.id !== input.id);
  if (other) throw new ServiceError(`Am ${germanDay(input.day)} ist schon der Sperrtag \u201E${other.label}\u201C.`);
  const values = { day: input.day, label: label.slice(0, PLAN_LIMITS.blockLabel), note: input.note.trim().slice(0, PLAN_LIMITS.blockNote) };
  if (input.id) {
    await db.update(missionPlanBlock).set(values).where(eq(missionPlanBlock.id, input.id));
    await db.insert(auditLog).values({ actorId: v.id, action: "missionCalendar.block", entity: "mission_plan_block", entityId: String(input.id), data: values });
    return { id: input.id };
  }
  const [r] = await db.insert(missionPlanBlock).values({ ...values, createdById: v.id }).$returningId();
  await db.insert(auditLog).values({ actorId: v.id, action: "missionCalendar.block", entity: "mission_plan_block", entityId: String(r.id), data: values });
  return { id: r.id };
}
async function deleteBlock(db, v, id) {
  if (!canPlanMissions(v)) throw new ServiceError("Sperrtage nur mit \u201EMissionsvorplanung\u201C.", 403);
  await db.delete(missionPlanBlock).where(eq(missionPlanBlock.id, id));
  await db.insert(auditLog).values({ actorId: v.id, action: "missionCalendar.blockDelete", entity: "mission_plan_block", entityId: String(id), data: {} });
  return { ok: true };
}
async function openPlansFor(db, v, now = /* @__PURE__ */ new Date()) {
  const today = berlinToday(now);
  const plan = canPlanMissions(v);
  const rows = await db.select().from(missionPlan).where(and(eq(missionPlan.status, "approved"), isNull(missionPlan.missionId), gte(missionPlan.day, today))).orderBy(asc(missionPlan.day), asc(missionPlan.startTime));
  const mine = rows.filter((p) => !p.changeKind && (plan || ownsPlan(v, p)));
  const names = /* @__PURE__ */ new Map();
  const ids = [...new Set(mine.flatMap((p) => [p.mainZeusId, p.builderId]).filter((x) => !!x))];
  if (ids.length) for (const m of await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, ids))) names.set(m.id, m.callsign);
  return mine.map((p) => {
    var _a, _b;
    return {
      id: p.id,
      day: p.day,
      start: p.startTime,
      end: p.endTime,
      type: p.type,
      title: p.title,
      mainZeusId: p.mainZeusId,
      builderId: p.builderId,
      mapId: p.mapId,
      mapName: p.mapName,
      loadoutId: p.loadoutId,
      zeus: p.mainZeusId ? (_a = names.get(p.mainZeusId)) != null ? _a : "" : "",
      builder: p.builderId ? (_b = names.get(p.builderId)) != null ? _b : "" : ""
    };
  });
}
async function checkMissionSlot(db, v, input, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const w = await loadWorld(db, "busy");
  const c = ctx(w, v, berlinToday(now));
  const range = localRange(input.day, input.start, input.end);
  if (!isIsoDay(input.day) || !range) return { problems: [] };
  const problems = [];
  if (c.blockedDays.has(input.day)) problems.push(`Am ${germanDay(input.day)} ist ein Sperrtag (${(_a = w.blocks.find((b) => b.day === input.day)) == null ? void 0 : _a.label}).`);
  const linkedOf = input.missionId ? (_b = w.plans.find((p) => p.missionId === input.missionId)) == null ? void 0 : _b.id : void 0;
  const clashes = findClashes(c.occupants, range, linkedOf ? [linkedOf] : []).filter((o) => o.key !== `m${input.missionId}`);
  if (clashes.length) problems.push(clashMessage(clashes));
  return { problems };
}
async function checkPlanForMission(db, v, planId, day) {
  const p = await getPlan(db, planId);
  if (p.status !== "approved") throw new ServiceError("Der Kalendereintrag ist nicht genehmigt.");
  if (p.missionId) throw new ServiceError("Aus diesem Kalendereintrag ist schon eine Mission entstanden.");
  if (!canPlanMissions(v) && !ownsPlan(v, p)) throw new ServiceError("Das ist nicht dein Kalendereintrag.", 403);
  if (p.day !== day) throw new ServiceError(`Der Kalendereintrag liegt am ${germanDay(p.day)}. Das Datum \xE4nderst du im Kalender (Verschieben).`);
  if (p.changeKind) throw new ServiceError("Zum Kalendereintrag l\xE4uft noch ein \xC4nderungsantrag.");
  return p;
}
async function linkPlanToMission(db, v, planId, missionId) {
  await db.update(missionPlan).set({ missionId }).where(and(eq(missionPlan.id, planId), eq(missionPlan.status, "approved"), isNull(missionPlan.missionId)));
  await addLog(db, planId, v.id, `Mission erstellt (#${missionId})`);
}

export { saveBlock as a, loadCalendar as b, checkMissionSlot as c, deleteBlock as d, calendarLists as e, createPlan as f, linkPlanToMission as g, checkPlanForMission as h, loadCalendarSettings as l, openPlansFor as o, planAction as p, saveCalendarSettings as s };
//# sourceMappingURL=mission-calendar.mjs.map
