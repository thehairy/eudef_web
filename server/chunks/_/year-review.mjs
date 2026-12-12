import { V as setting, hx as YEAR_REVIEW_SETTING, hy as normalizeYearReviewSettings, eI as today, hz as defaultYearReviewSettings, F as ServiceError, L as auditLog, hA as yearReviewVisible, dT as operation, eV as participation, hB as aar, hC as operationZeus, aU as mission, aT as catalogDlc, aV as missionDlc, eU as aarSlot, hD as personFeedback, hE as trainingBooking, hF as trainingCredit, eJ as recordEntry, aj as member, dQ as area, f1 as milestone, hG as memberMilestone, e5 as modsetVersion, bU as loadRanks, cx as orgUnit, hH as longestStreak, hI as toBerlin, hJ as aarTimeline, hK as average, hL as callsignOf, hM as fmtHours, hN as unlockGrant, hO as playerType, hP as PLAYER_TYPES, hQ as dayMonth, hR as pct, hS as hoursAsDays, hT as yearBounds, hU as missionFeedback, hV as keyedAnswers, hW as isLateNight, hX as sideLabel } from '../nitro/nitro.mjs';
import { eq, and, gte, lte, asc, inArray } from 'drizzle-orm';

const TYPE_LABEL = { main_event: "Hauptevent", drill: "Man\xF6ver", off_duty: "Offduty", training: "Ausbildung" };
const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONTHS = ["Januar", "Februar", "M\xE4rz", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const round1 = (n) => Math.round(n * 10) / 10;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
function countBy(xs, key) {
  var _a;
  const m = /* @__PURE__ */ new Map();
  for (const x of xs) {
    const k = key(x);
    if (k) m.set(k, ((_a = m.get(k)) != null ? _a : 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"));
}
async function loadYearReviewSettings(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, YEAR_REVIEW_SETTING)).limit(1);
  return normalizeYearReviewSettings(row == null ? void 0 : row.value, today());
}
async function saveYearReviewSettings(db, actor, input) {
  const value = normalizeYearReviewSettings(input, today());
  if (input.showUntil < input.showFrom) throw new ServiceError("\u201ESichtbar bis\u201C liegt vor \u201ESichtbar ab\u201C.", 400);
  if (!input.designs.length) throw new ServiceError("Mindestens ein Design muss freigegeben sein.", 400);
  await db.insert(setting).values({ key: YEAR_REVIEW_SETTING, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } });
  await db.insert(auditLog).values({ actorId: actor.id, action: "yearReview.settings", entity: "setting", entityId: YEAR_REVIEW_SETTING, data: { enabled: value.enabled, year: value.year } });
  cache.clear();
  return value;
}
const yearReviewDefaults = () => defaultYearReviewSettings(today());
async function loadYear(db, year) {
  const { from, to } = yearBounds(year);
  const ops = await db.select({
    id: operation.id,
    title: operation.title,
    date: operation.date,
    type: operation.type,
    map: operation.mapName,
    credit: operation.creditHours,
    duration: operation.durationHours,
    endsAt: operation.endsAt,
    missionId: operation.missionId,
    builderId: operation.builderId
  }).from(operation).where(and(gte(operation.date, from), lte(operation.date, to))).orderBy(asc(operation.date), asc(operation.id));
  const opIds = ops.map((o) => o.id);
  const missionIds = ops.map((o) => o.missionId).filter((x) => x != null);
  const none = () => Promise.resolve([]);
  const [parts, aars, zeus, missions, dlcs] = await Promise.all([
    opIds.length ? db.select({ operationId: participation.operationId, memberId: participation.memberId, role: participation.roleName, areaId: participation.areaId, credit: participation.creditHours }).from(participation).where(inArray(participation.operationId, opIds)) : none(),
    opIds.length ? db.select({ id: aar.id, operationId: aar.operationId, summary: aar.summary, abort: aar.abortHours }).from(aar).where(and(inArray(aar.operationId, opIds), eq(aar.status, "final"))) : none(),
    opIds.length ? db.select({ operationId: operationZeus.operationId, position: operationZeus.position, memberId: operationZeus.memberId, name: operationZeus.displayName }).from(operationZeus).where(inArray(operationZeus.operationId, opIds)) : none(),
    missionIds.length ? db.select({ id: mission.id, modset: mission.modsetVersion }).from(mission).where(inArray(mission.id, missionIds)) : none(),
    missionIds.length ? db.select({ missionId: missionDlc.missionId, name: catalogDlc.name }).from(missionDlc).innerJoin(catalogDlc, eq(catalogDlc.id, missionDlc.dlcId)).where(inArray(missionDlc.missionId, missionIds)) : none()
  ]);
  const aarIds = aars.map((a) => a.id);
  const yearStart = /* @__PURE__ */ new Date(`${from}T00:00:00Z`);
  const yearEnd = /* @__PURE__ */ new Date(`${year + 1}-01-01T00:00:00Z`);
  const [slots, feedback, praise, trainings, records, members, areas, milestones, modsetVersions] = await Promise.all([
    aarIds.length ? db.select({ aarId: aarSlot.aarId, memberId: aarSlot.memberId, group: aarSlot.groupName, groupSort: aarSlot.groupSort, side: aarSlot.groupSide, squad: aarSlot.squadKey, sort: aarSlot.sort, noShow: aarSlot.noShow }).from(aarSlot).where(inArray(aarSlot.aarId, aarIds)) : none(),
    yearFeedback(db, aarIds),
    db.select({ to: personFeedback.toMemberId, text: personFeedback.text, at: personFeedback.at }).from(personFeedback).where(and(eq(personFeedback.kind, "praise"), gte(personFeedback.at, yearStart), lte(personFeedback.at, yearEnd))),
    db.select({ memberId: trainingCredit.memberId, hours: trainingBooking.hours, title: trainingBooking.title, kind: trainingBooking.kind }).from(trainingCredit).innerJoin(trainingBooking, eq(trainingBooking.id, trainingCredit.bookingId)).where(and(gte(trainingBooking.date, from), lte(trainingBooking.date, to))),
    db.select({ memberId: recordEntry.memberId, date: recordEntry.date, kind: recordEntry.kind, text: recordEntry.text }).from(recordEntry).where(and(inArray(recordEntry.kind, ["BEF\xD6RDERUNG", "EINTRITT", "QUALIFIKATION", "SANKTION"]), gte(recordEntry.date, from), lte(recordEntry.date, to))),
    db.select({ id: member.id, callsign: member.callsign, kind: member.kind, rankId: member.rankId, orgUnitId: member.orgUnitId, joinedOn: member.joinedOn, dischargedOn: member.dischargedOn }).from(member),
    db.select({ id: area.id, name: area.name }).from(area).orderBy(asc(area.sort)),
    db.select({ memberId: memberMilestone.memberId, on: memberMilestone.achievedOn, name: milestone.name }).from(memberMilestone).innerJoin(milestone, eq(milestone.id, memberMilestone.milestoneId)).where(and(gte(memberMilestone.achievedOn, from), lte(memberMilestone.achievedOn, to))),
    db.select({ version: modsetVersion.version }).from(modsetVersion).where(and(gte(modsetVersion.createdAt, yearStart), lte(modsetVersion.createdAt, yearEnd)))
  ]);
  const opById = new Map(ops.map((o) => [o.id, o]));
  const aarByOp = new Map(aars.map((a) => [a.operationId, a]));
  const opByAar = new Map(aars.map((a) => [a.id, a.operationId]));
  const memberById = new Map(members.map((m) => [m.id, m]));
  const creditOf = (p) => {
    var _a, _b, _c;
    return Number((_c = (_b = p.credit) != null ? _b : (_a = opById.get(p.operationId)) == null ? void 0 : _a.credit) != null ? _c : 0);
  };
  const realParts = parts.filter((p) => p.memberId != null);
  const activeIds = [...new Set(realParts.map((p) => p.memberId))].filter((id) => {
    const m = memberById.get(id);
    return m && m.kind === "person" && !m.dischargedOn;
  });
  return { year, ops, opById, aars, aarByOp, opByAar, parts: realParts, creditOf, zeus, missions, dlcs, slots, feedback, praise, trainings, records, members, memberById, areas, milestones, modsetVersions, activeIds };
}
const cache = /* @__PURE__ */ new Map();
const CACHE_MS = 10 * 6e4;
function yearData(db, year) {
  const hit = cache.get(year);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  const data = loadYear(db, year);
  cache.set(year, { at: Date.now(), data });
  data.catch(() => cache.delete(year));
  return data;
}
function metricsOf(y, memberId) {
  const mine = y.parts.filter((p) => p.memberId === memberId);
  const opIds = new Set(mine.map((p) => p.operationId));
  const hours = round1(sum(mine.map((p) => y.creditOf(p))));
  const mainOps = y.ops.filter((o) => o.type === "main_event");
  const mainAttended = mainOps.filter((o) => opIds.has(o.id)).length;
  const roles = countBy(mine, (p) => p.role);
  const maps = countBy(mine, (p) => {
    var _a;
    return ((_a = y.opById.get(p.operationId)) == null ? void 0 : _a.map) || null;
  });
  const training = round1(sum(y.trainings.filter((t) => t.memberId === memberId).map((t) => Number(t.hours))));
  const mySlots = y.slots.filter((x) => x.memberId === memberId && !x.noShow);
  const comrades = /* @__PURE__ */ new Set();
  for (const x of mySlots) {
    for (const o of y.slots) {
      if (o.aarId === x.aarId && o.memberId && o.memberId !== memberId && !o.noShow && o.group === x.group && o.groupSort === x.groupSort && o.squad === x.squad) comrades.add(o.memberId);
    }
  }
  const myAars = y.aars.filter((a) => opIds.has(a.operationId));
  const given = y.feedback.filter((f) => f.memberId === memberId).length;
  return {
    operations: mine.length,
    hours,
    mainAttended,
    mainShare: mainOps.length ? mainAttended / mainOps.length : 0,
    roles: roles.length,
    maps: maps.length,
    training,
    comrades: comrades.size,
    bestNamed: y.feedback.filter((f) => f.best === memberId).length,
    praise: y.praise.filter((p) => p.to === memberId).length,
    feedbackShare: myAars.length ? given / myAars.length : 0,
    streak: longestStreak(mainOps.map((o) => ({ id: o.id, date: o.date })), opIds).length,
    areaHours: new Map(y.areas.map((a) => [a.id, round1(sum(mine.filter((p) => p.areaId === a.id).map((p) => y.creditOf(p))))])),
    months: Array.from({ length: 12 }, (_, i) => round1(sum(mine.filter((p) => Number(y.opById.get(p.operationId).date.slice(5, 7)) === i + 1).map((p) => y.creditOf(p)))))
  };
}
function unitAverages(y) {
  const ms = y.activeIds.map((id) => metricsOf(y, id));
  const avgOf = (f) => average(ms.map(f));
  return {
    members: ms.length,
    operations: avgOf((m) => m.operations),
    hours: avgOf((m) => m.hours),
    mainShare: Math.round(avgOf((m) => m.mainShare) * 100),
    roles: avgOf((m) => m.roles),
    maps: avgOf((m) => m.maps),
    training: avgOf((m) => m.training),
    comrades: avgOf((m) => m.comrades),
    bestNamed: avgOf((m) => m.bestNamed),
    praise: avgOf((m) => m.praise),
    feedbackShare: Math.round(avgOf((m) => m.feedbackShare) * 100),
    streak: avgOf((m) => m.streak),
    areaHours: new Map(y.areas.map((a) => [a.id, avgOf((m) => {
      var _a;
      return (_a = m.areaHours.get(a.id)) != null ? _a : 0;
    })])),
    months: Array.from({ length: 12 }, (_, i) => avgOf((m) => m.months[i]))
  };
}
const avgCache = /* @__PURE__ */ new WeakMap();
function averagesOf(y) {
  let a = avgCache.get(y);
  if (!a) avgCache.set(y, a = unitAverages(y));
  return a;
}
async function yearFeedback(db, aarIds) {
  const [heads, rows] = await Promise.all([
    aarIds.length ? db.select({ id: missionFeedback.id, aarId: missionFeedback.aarId, memberId: missionFeedback.memberId, asZeus: missionFeedback.asZeus }).from(missionFeedback).where(inArray(missionFeedback.aarId, aarIds)) : [],
    keyedAnswers(db, aarIds, ["mission", "zeus", "best"])
  ]);
  return heads.map((f) => {
    var _a, _b, _c, _d;
    const mine = rows.filter((r) => r.feedbackId === f.id);
    return {
      aarId: f.aarId,
      memberId: f.memberId,
      asZeus: f.asZeus,
      mission: (_b = (_a = mine.find((r) => r.key === "mission")) == null ? void 0 : _a.value) != null ? _b : null,
      zeus: mine.filter((r) => r.key === "zeus" && r.value != null).map((r) => ({ targetId: r.targetId, value: r.value })),
      best: (_d = (_c = mine.find((r) => r.key === "best")) == null ? void 0 : _c.memberId) != null ? _d : null
    };
  });
}
function zeusScores(y, aarId, zeusId) {
  return y.feedback.filter((f) => f.aarId === aarId && f.memberId !== zeusId).flatMap((f) => f.zeus.filter((z2) => z2.targetId === zeusId || z2.targetId == null).map((z2) => z2.value));
}
function zeusRatings(y) {
  var _a;
  const byZeus = /* @__PURE__ */ new Map();
  for (const z2 of y.zeus) {
    if (!z2.memberId) continue;
    const aar = y.aarByOp.get(z2.operationId);
    if (!aar) continue;
    const rs = zeusScores(y, aar.id, z2.memberId);
    if (rs.length) byZeus.set(z2.memberId, [...(_a = byZeus.get(z2.memberId)) != null ? _a : [], ...rs]);
  }
  return byZeus;
}
async function buildYearReview(db, memberId, opts) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
  const y = await yearData(db, opts.year);
  const me = y.memberById.get(memberId);
  if (!me) throw new ServiceError("Mitglied nicht gefunden", 404);
  const ranks = await loadRanks(db);
  const [unit] = me.orgUnitId ? await db.select({ name: orgUnit.name }).from(orgUnit).where(eq(orgUnit.id, me.orgUnitId)) : [];
  const m = metricsOf(y, memberId);
  const short = m.operations < opts.minOperations;
  const ch = { ...opts.chapters, compare: opts.chapters.compare && !short };
  const avg = ch.compare ? averagesOf(y) : null;
  const mine = y.parts.filter((p) => p.memberId === memberId);
  const myOps = mine.map((p) => ({ p, o: y.opById.get(p.operationId) })).sort((a, b) => a.o.date.localeCompare(b.o.date) || a.o.id - b.o.id);
  const myOpIds = new Set(myOps.map((x) => x.o.id));
  const mainOps = y.ops.filter((o) => o.type === "main_event");
  const streak = longestStreak(mainOps.map((o) => ({ id: o.id, date: o.date })), myOpIds);
  const byType = ["main_event", "drill", "off_duty", "training"].map((t) => ({
    type: t,
    label: TYPE_LABEL[t],
    count: myOps.filter((x) => x.o.type === t).length,
    hours: round1(sum(myOps.filter((x) => x.o.type === t).map((x) => y.creditOf(x.p))))
  })).filter((t) => t.count);
  const withDur = myOps.filter((x) => x.o.duration != null && Number(x.o.duration) > 0);
  const longest = withDur.length ? withDur.reduce((a, b) => Number(b.o.duration) > Number(a.o.duration) ? b : a) : null;
  const shortest = withDur.length ? withDur.reduce((a, b) => Number(b.o.duration) < Number(a.o.duration) ? b : a) : null;
  const aborted = myOps.filter((x) => {
    var _a2;
    return (_a2 = y.aarByOp.get(x.o.id)) == null ? void 0 : _a2.abort;
  }).length;
  const weekday = (_a = countBy(myOps, (x) => WEEKDAYS[(/* @__PURE__ */ new Date(`${x.o.date}T12:00:00Z`)).getUTCDay()])[0]) != null ? _a : null;
  let latest = null;
  let lateNights = 0;
  for (const x of myOps) {
    if (!x.o.endsAt) continue;
    const b = toBerlin(x.o.endsAt);
    const minutes = (isLateNight(b.hour) ? b.hour + 24 : b.hour) * 60 + b.minute;
    if (isLateNight(b.hour)) lateNights++;
    if (!latest || minutes > latest.minutes) latest = { time: `${String(b.hour).padStart(2, "0")}:${String(b.minute).padStart(2, "0")}`, title: x.o.title, minutes };
  }
  const roles = countBy(mine, (p) => p.role);
  const areas = y.areas.map((a) => {
    var _a2, _b2;
    return { name: a.name, hours: (_a2 = m.areaHours.get(a.id)) != null ? _a2 : 0, avg: (_b2 = avg == null ? void 0 : avg.areaHours.get(a.id)) != null ? _b2 : null };
  }).filter((a) => {
    var _a2;
    return a.hours > 0 || ((_a2 = a.avg) != null ? _a2 : 0) > 0;
  });
  const maps = countBy(myOps, (x) => x.o.map || null).map(([name, count]) => ({ name, count, hours: round1(sum(myOps.filter((x) => x.o.map === name).map((x) => y.creditOf(x.p)))) }));
  const mySlots = y.slots.filter((x) => x.memberId === memberId && !x.noShow);
  const calls = countBy(mySlots, (x) => callsignOf(x.group, x.sort));
  const sides = countBy(mySlots, (x) => sideLabel(x.side));
  const comrades = /* @__PURE__ */ new Map();
  const firstOp = /* @__PURE__ */ new Map();
  for (const p of [...y.parts].sort((a, b) => y.opById.get(a.operationId).date.localeCompare(y.opById.get(b.operationId).date))) {
    if (!firstOp.has(p.memberId)) firstOp.set(p.memberId, p.operationId);
  }
  const newFaces = /* @__PURE__ */ new Set();
  for (const x of mySlots) {
    const opId = y.opByAar.get(x.aarId);
    for (const o of y.slots) {
      if (o.aarId !== x.aarId || !o.memberId || o.memberId === memberId || o.noShow || o.group !== x.group || o.groupSort !== x.groupSort || o.squad !== x.squad) continue;
      comrades.set(o.memberId, ((_b = comrades.get(o.memberId)) != null ? _b : 0) + 1);
      const mm = y.memberById.get(o.memberId);
      if ((mm == null ? void 0 : mm.joinedOn) && mm.joinedOn >= `${opts.year}-01-01` && firstOp.get(o.memberId) === opId) newFaces.add(o.memberId);
    }
  }
  const nameOf = (id) => {
    var _a2, _b2;
    return (_b2 = (_a2 = y.memberById.get(id)) == null ? void 0 : _a2.callsign) != null ? _b2 : "";
  };
  const topComrades = [...comrades.entries()].filter(([id]) => {
    var _a2;
    return ((_a2 = y.memberById.get(id)) == null ? void 0 : _a2.kind) === "person";
  }).sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), "de")).slice(0, 5).map(([id, count]) => ({ name: nameOf(id), count }));
  const zeusUnder = countBy(y.zeus.filter((z2) => myOpIds.has(z2.operationId) && z2.position === 1 && z2.memberId !== memberId), (z2) => z2.memberId ? nameOf(z2.memberId) : z2.name).slice(0, 3).map(([name, count]) => ({ name, count }));
  const missionOf = new Map(y.missions.map((x) => [x.id, x]));
  const dlcs = countBy(myOps.flatMap((x) => x.o.missionId ? y.dlcs.filter((d) => d.missionId === x.o.missionId) : []), (d) => d.name).map(([name, count]) => ({ name, count }));
  const modsets = [...new Set(myOps.map((x) => {
    var _a2;
    return x.o.missionId ? (_a2 = missionOf.get(x.o.missionId)) == null ? void 0 : _a2.modset : "";
  }).filter((v) => !!v))].sort();
  const ratingOf = (opId) => {
    const aar = y.aarByOp.get(opId);
    const rs = aar ? y.feedback.filter((f) => f.aarId === aar.id).map((f) => f.mission).filter((x) => x != null) : [];
    return rs.length >= 3 ? average(rs) : null;
  };
  const rated = myOps.map((x) => ({ ...x, rating: ratingOf(x.o.id) })).filter((x) => x.rating != null);
  const top = rated.length ? rated.reduce((a, b) => b.rating > a.rating ? b : a) : null;
  const allRatings = y.ops.map((o) => ratingOf(o.id)).filter((r) => r != null);
  let bestOp = null;
  if (top) {
    const aar = y.aarByOp.get(top.o.id);
    const timeline = await db.select({ time: aarTimeline.time, text: aarTimeline.text }).from(aarTimeline).where(eq(aarTimeline.aarId, aar.id)).orderBy(asc(aarTimeline.sort), asc(aarTimeline.id));
    const slot = mySlots.find((x) => x.aarId === aar.id);
    const zeusMain = y.zeus.find((z2) => z2.operationId === top.o.id && z2.position === 1);
    bestOp = {
      operationId: top.o.id,
      title: top.o.title,
      date: top.o.date,
      map: top.o.map,
      duration: top.o.duration != null ? fmtHours(Number(top.o.duration)) : null,
      role: top.p.role,
      callsign: slot ? callsignOf(slot.group, slot.sort) : "",
      zeus: zeusMain ? zeusMain.memberId ? nameOf(zeusMain.memberId) : zeusMain.name : "",
      rating: top.rating,
      avg: average(allRatings),
      summary: ((_c = aar.summary) != null ? _c : "").trim().slice(0, 400),
      timeline: timeline.slice(0, 6)
    };
  }
  const myAarIds = new Set(myOps.map((x) => {
    var _a2;
    return (_a2 = y.aarByOp.get(x.o.id)) == null ? void 0 : _a2.id;
  }).filter((v) => v != null));
  const myRatings = y.feedback.filter((f) => myAarIds.has(f.aarId)).map((f) => f.mission).filter((x) => x != null);
  const praiseTexts = ch.praise ? y.praise.filter((p) => p.to === memberId).sort((a, b) => b.text.length - a.text.length).map((p) => p.text.trim()).filter((t) => t.length >= 8 && t.length <= 180).slice(0, 4) : [];
  const career = [
    ...y.records.filter((r) => r.memberId === memberId && (r.kind === "BEF\xD6RDERUNG" || r.kind === "QUALIFIKATION")).map((r) => ({ date: r.date, text: r.text })),
    ...y.milestones.filter((x) => x.memberId === memberId).map((x) => ({ date: x.on, text: `Meilenstein ${x.name}` }))
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);
  const promotions = y.records.filter((r) => r.memberId === memberId && r.kind === "BEF\xD6RDERUNG").length;
  const grantsThisYear = (await db.select({ at: unlockGrant.at }).from(unlockGrant).where(eq(unlockGrant.memberId, memberId))).filter((g) => g.at.getUTCFullYear() === opts.year).length;
  const sanctionFree = !y.records.some((r) => r.memberId === memberId && r.kind === "SANKTION");
  const asZeus = y.zeus.filter((z2) => z2.memberId === memberId);
  let zeus = null;
  if (ch.zeus && asZeus.length) {
    const ratings = zeusRatings(y);
    const opsZ = [...new Set(asZeus.map((z2) => z2.operationId))].map((id) => y.opById.get(id)).sort((a, b) => a.date.localeCompare(b.date));
    const allZeusAvg = average([...ratings.values()].map((rs) => average(rs)));
    const zeusOpsPer = [...new Set(y.zeus.filter((z2) => z2.memberId).map((z2) => z2.memberId))].map((id) => new Set(y.zeus.filter((z2) => z2.memberId === id).map((z2) => z2.operationId)).size);
    zeus = {
      operations: opsZ.length,
      players: sum(opsZ.map((o) => y.parts.filter((p) => p.operationId === o.id).length)),
      rating: ratings.has(memberId) ? average(ratings.get(memberId)) : null,
      avgRating: allZeusAvg || null,
      avgOperations: average(zeusOpsPer),
      built: y.ops.filter((o) => o.builderId === memberId).length,
      list: opsZ.slice(-6).reverse().map((o) => {
        const aar = y.aarByOp.get(o.id);
        const rs = aar ? zeusScores(y, aar.id, memberId) : [];
        return { title: o.title, map: o.map, players: y.parts.filter((p) => p.operationId === o.id).length, rating: rs.length ? average(rs) : null };
      })
    };
  }
  const unitHours = round1(sum(y.parts.map((p) => y.creditOf(p))));
  const monthCounts = Array.from({ length: 12 }, (_, i) => y.ops.filter((o) => Number(o.date.slice(5, 7)) === i + 1).length);
  const bestMonth = monthCounts.indexOf(Math.max(...monthCounts));
  const unitBlock = ch.unit ? {
    operations: y.ops.length,
    hours: unitHours,
    active: y.activeIds.length,
    newMembers: y.records.filter((r) => r.kind === "EINTRITT").length,
    promotions: y.records.filter((r) => r.kind === "BEF\xD6RDERUNG").length,
    topMap: (_e = (_d = countBy(y.ops, (o) => o.map || null)[0]) == null ? void 0 : _d[0]) != null ? _e : null,
    bestMonth: y.ops.length ? { name: MONTHS[bestMonth], operations: monthCounts[bestMonth] } : null,
    modsetUpdates: y.modsetVersions.length,
    feedbacks: y.feedback.length,
    share: unitHours ? round1(m.hours / unitHours * 100) : 0
  } : null;
  const type = playerType({
    mainShare: m.mainShare,
    streak: streak.length,
    roles: roles.length,
    topRoleShare: roles[0] && mine.length ? roles[0][1] / mine.length : 0,
    maps: maps.length,
    lateNights,
    joinedThisYear: !!me.joinedOn && me.joinedOn >= `${opts.year}-01-01`,
    operations: mine.length
  });
  const rank = me.rankId ? (_g = (_f = ranks.byId.get(me.rankId)) == null ? void 0 : _f.name) != null ? _g : null : null;
  const monthsMax = Math.max(1, ...m.months, ...(_h = avg == null ? void 0 : avg.months) != null ? _h : []);
  const strongest = m.months.indexOf(Math.max(...m.months));
  return {
    year: opts.year,
    short,
    chapters: ch,
    me: { callsign: me.callsign, rank, unit: (_i = unit == null ? void 0 : unit.name) != null ? _i : null, joinedOn: me.joinedOn, memberNo: String(me.id).padStart(4, "0") },
    totals: {
      operations: m.operations,
      hours: m.hours,
      hoursText: fmtHours(m.hours),
      days: hoursAsDays(m.hours),
      training: m.training,
      mainAttended: m.mainAttended,
      mainTotal: mainOps.length,
      mainShare: pct(m.mainAttended, mainOps.length),
      first: myOps[0] ? { title: myOps[0].o.title, date: dayMonth(myOps[0].o.date) } : null,
      last: myOps.at(-1) ? { title: myOps.at(-1).o.title, date: dayMonth(myOps.at(-1).o.date) } : null,
      longest: longest ? { title: longest.o.title, duration: fmtHours(Number(longest.o.duration)) } : null,
      shortest: shortest && shortest !== longest ? { title: shortest.o.title, duration: fmtHours(Number(shortest.o.duration)) } : null,
      aborted,
      weekday: weekday ? { name: weekday[0], count: weekday[1] } : null
    },
    byType,
    streak: { length: streak.length, from: dayMonth(streak.from), to: dayMonth(streak.to) },
    months: m.months.map((h, i) => {
      var _a2;
      return { label: MONTHS[i].slice(0, 3), hours: h, avg: (_a2 = avg == null ? void 0 : avg.months[i]) != null ? _a2 : null, w: Math.round(h / monthsMax * 100), wa: avg ? Math.round(avg.months[i] / monthsMax * 100) : null };
    }),
    strongestMonth: m.hours ? { name: MONTHS[strongest], hours: m.months[strongest], operations: myOps.filter((x) => Number(x.o.date.slice(5, 7)) === strongest + 1).length, avg: (_j = avg == null ? void 0 : avg.months[strongest]) != null ? _j : null } : null,
    roles: roles.slice(0, 6).map(([name, count]) => ({ name, count })),
    rolesCount: roles.length,
    areas,
    maps,
    arma: ch.arma ? {
      callsign: calls[0] ? { name: calls[0][0], count: calls[0][1], others: calls.slice(1, 3).map(([name, count]) => ({ name, count })) } : null,
      sides: sides.map(([side, count]) => ({ side, count })),
      dlcs,
      modsets,
      latest: latest ? { time: latest.time, title: latest.title } : null,
      lateNights
    } : null,
    comrades: ch.comrades ? { top: topComrades, distinct: comrades.size, newFaces: newFaces.size, zeus: zeusUnder } : null,
    bestOp,
    rating: {
      bestNamed: m.bestNamed,
      praise: m.praise,
      feedbackShare: Math.round(m.feedbackShare * 100),
      avgRating: myRatings.length ? average(myRatings) : null,
      quotes: praiseTexts
    },
    career: { entries: career, promotions, grants: grantsThisYear, milestones: y.milestones.filter((x) => x.memberId === memberId).length, sanctionFree, trainings: [...new Set(y.trainings.filter((t) => t.memberId === memberId && t.kind === "training").map((t) => t.title))].slice(0, 4) },
    type: { key: type, ...PLAYER_TYPES[type] },
    zeus,
    unit: unitBlock,
    avg: avg ? {
      members: avg.members,
      operations: avg.operations,
      hours: avg.hours,
      mainShare: avg.mainShare,
      training: avg.training,
      roles: avg.roles,
      maps: avg.maps,
      comrades: avg.comrades,
      bestNamed: avg.bestNamed,
      praise: avg.praise,
      feedbackShare: avg.feedbackShare,
      streak: avg.streak
    } : null
  };
}
async function ownYearReview(db, memberId, opts = {}) {
  const st = await loadYearReviewSettings(db);
  if (!opts.preview && !yearReviewVisible(st, today())) return null;
  const review = await buildYearReview(db, memberId, st);
  if (!review.totals.operations && !opts.preview) return null;
  return { designs: st.designs, defaultDesign: st.defaultDesign, until: st.showUntil, review };
}
async function yearReviewReach(db, year, minOperations) {
  const y = await yearData(db, year);
  const counts = y.activeIds.map((id) => y.parts.filter((p) => p.memberId === id).length);
  return { active: counts.length, full: counts.filter((n) => n >= minOperations).length, short: counts.filter((n) => n > 0 && n < minOperations).length, operations: y.ops.length };
}

export { yearReviewDefaults as a, loadYearReviewSettings as l, ownYearReview as o, saveYearReviewSettings as s, yearReviewReach as y };
//# sourceMappingURL=year-review.mjs.map
