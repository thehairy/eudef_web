import { j as berlinDate } from './auth.mjs';
import { i as orgUnit, m as member, y as discordClaim, ad as leave, d as onboardingStep, as as onboardingProgress$1, at as onboarding, au as rankGroup, r as rankTrack, A as rank, p as post, c as career, j as postCareer, h as memberPost, G as participation, O as operation, f as area, o as orgDepartment, a as orgSection, b as orgPostSlot } from './db.mjs';
import { and, eq, inArray, max, sql, desc } from 'drizzle-orm';

const CANDIDATE_CAREER = "Anw\xE4rter";
const ENTRY_RANK = "Sch\xFCtze";
const TAKEOVER_RANK_DEFAULT = "J\xE4ger";
function isOnLeave(leaves, today) {
  return leaves.some((l) => l.status === "approved" && (!l.fromOn || l.fromOn <= today) && (!l.toOn || today <= l.toOn));
}
function addDays(day, n) {
  const d = /* @__PURE__ */ new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function memberStatus(facts, today) {
  if (facts.dischargedOn) return "Entlassen";
  if (facts.onLeave) return "Urlaub";
  if (facts.career === CANDIDATE_CAREER) return "Anw\xE4rter";
  if (facts.lastActiveOn && facts.lastActiveOn >= addDays(today, -45)) return "Aktiv";
  return "Inaktiv";
}
function rankOrderKeys(ranks) {
  const sorted = [...ranks].sort((a, b) => a.trackSort - b.trackSort || a.sort - b.sort || a.id - b.id);
  const keys = /* @__PURE__ */ new Map();
  let track = null;
  let group = 0;
  sorted.forEach((r, position) => {
    group = r.trackSort === track ? Math.max(group, r.groupSort) : r.groupSort;
    track = r.trackSort;
    keys.set(r.id, group * 1e3 + position);
  });
  return keys;
}
function compareByRank(a, b) {
  return b.rankKey - a.rankKey || a.callsign.localeCompare(b.callsign, "de");
}
function postRequirementIssues(req, person) {
  const out = [];
  if (req.minRank && person.rankKey < req.minRank.key) out.push(`Mindestrang ${req.minRank.name}`);
  if (req.careers.length && !(person.career && req.careers.includes(person.career))) out.push(`Laufbahn ${req.careers.join(" / ")}`);
  return out;
}
function onboardingProgress(stepIds, doneIds) {
  const doneSet = new Set(doneIds);
  const done = stepIds.filter((id) => doneSet.has(id)).length;
  return { done, of: stepIds.length, all: done === stepIds.length };
}
function takeOverBlocker(person, progress) {
  if (person.dischargedOn) return "Die Person ist entlassen.";
  if (person.career !== CANDIDATE_CAREER) return "Nur Anw\xE4rter k\xF6nnen \xFCbernommen werden.";
  if (!progress.all) return `Erst alle Punkte der Aufnahme-Checkliste erledigen (${progress.done} / ${progress.of}).`;
  return null;
}
function leaveRangeText(l, fmt) {
  if (l.fromOn && l.toOn) return `${fmt(l.fromOn)} \u2013 ${fmt(l.toOn)}`;
  if (l.fromOn) return `ab ${fmt(l.fromOn)} (bis auf Weiteres)`;
  if (l.toOn) return `bis ${fmt(l.toOn)}`;
  return "laufend";
}
function leaveRequestError(input) {
  if (!input.fromOn) return "Bitte den Beginn angeben.";
  if (input.toOn && input.toOn < input.fromOn) return "Das Ende liegt vor dem Beginn.";
  return null;
}
function monthlyActivity(dates, today) {
  const [y, m] = today.split("-").map(Number);
  const months = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    months.push({ month: d.toISOString().slice(0, 7), count: 0 });
  }
  const index = new Map(months.map((x, i) => [x.month, i]));
  for (const date of dates) {
    const i = index.get(date.slice(0, 7));
    if (i !== void 0) months[i].count++;
  }
  return months;
}

const UNASSIGNED_OE = "Ohne Zuordnung";
const OE_LEAD_DEFAULT_PERMISSIONS = ["person.leave", "member.onboard", "person.notes"];
function oeShortName(name) {
  return name.replace("Organisationseinheit", "OE");
}
function oeLeadPostName(oeName) {
  return `Leiter ${oeShortName(oeName)}`;
}
function orgUnitDeleteBlocker(unit) {
  if (unit.kind === "unassigned") return `\u201E${UNASSIGNED_OE}\u201C bleibt immer bestehen.`;
  if (unit.memberCount > 0) return "Nur leere OEs lassen sich l\xF6schen.";
  return null;
}
function postDeleteBlocker(post) {
  if (post.isOeLead) return "Der Posten geh\xF6rt zu einer OE \u2013 im Reiter \u201EOEs\u201C entfernen.";
  if (post.holderCount > 0) return "Nur Dienstposten ohne Inhaber lassen sich l\xF6schen.";
  return null;
}
function superuserRemoveBlocker(input) {
  if (input.target === input.actor) return "Du kannst dich nicht selbst als Superuser entfernen.";
  if (!input.superusers.includes(input.target)) return "Diese Person ist kein Superuser.";
  if (input.superusers.length <= 1) return "Mindestens ein Superuser muss bleiben.";
  return null;
}
const POSTS_WITHOUT_PLACE = "Nicht im Organigramm";
const POSTS_OE_LEAD = "OE-Leitung";
function groupPostsByPlace(posts, places) {
  var _a;
  const groups = [];
  for (const d of places.departments) {
    if (d.kind === "oe") continue;
    const short = d.staffCode || d.code || d.name;
    groups.push({ key: `d${d.id}`, label: d.kind === "command" ? `${d.name} \xB7 Kommandantur` : `${short} \xB7 Leitung`, posts: [] });
    for (const sec of d.sections) groups.push({ key: `s${sec.id}`, label: `${short} \xB7 ${sec.name || "(ohne Namen)"}`, posts: [] });
  }
  const oeLead = { key: "oe", label: POSTS_OE_LEAD, posts: [] };
  const rest = { key: "none", label: POSTS_WITHOUT_PLACE, posts: [] };
  groups.push(oeLead, rest);
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const oeLeads = new Set(places.oeLeadPostIds);
  for (const p of posts) {
    const slot = places.slots.find((sl) => sl.postId === p.id);
    const key = (slot == null ? void 0 : slot.sectionId) ? `s${slot.sectionId}` : (slot == null ? void 0 : slot.departmentId) ? `d${slot.departmentId}` : null;
    const target = (_a = key ? byKey.get(key) : void 0) != null ? _a : oeLeads.has(p.id) ? oeLead : rest;
    target.posts.push(p);
  }
  const collator = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  return groups.filter((g) => g.posts.length).map((g) => ({ label: g.label, posts: g.posts.sort((a, b) => collator.compare(a.name, b.name)) }));
}

function today(now = /* @__PURE__ */ new Date()) {
  return berlinDate(now);
}
const INSIGNIA_FILES = [
  "00-schuetze",
  "01-jaeger",
  "02-gefreiter",
  "03-obergefreiter",
  "04-hauptgefreiter",
  "05-stabsgefreiter",
  "06-oberstabsgefreiter",
  "07-korporal",
  "08-stabskorporal",
  "09-unteroffizier",
  "10-fahnenjunker",
  "11-stabsunteroffizier",
  "12-feldwebel",
  "13-faehnrich",
  "14-oberfeldwebel",
  "15-hauptfeldwebel",
  "16-oberfaehnrich",
  "17-stabsfeldwebel",
  "18-oberstabsfeldwebel",
  "19-leutnant",
  "20-oberleutnant",
  "21-hauptmann",
  "22-stabshauptmann",
  "23-major",
  "24-oberstleutnant",
  "25-oberst",
  "26-brigadegeneral",
  "27-generalmajor",
  "28-generalleutnant",
  "29-general",
  "wo1-warrant-officer-1",
  "cw2-chief-warrant-officer-2",
  "cw3-chief-warrant-officer-3",
  "cw4-chief-warrant-officer-4",
  "cw5-chief-warrant-officer-5"
];
const slugOf = (name) => name.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function insigniaOf(rank) {
  if (rank.insignia) return rank.insignia;
  const slug = slugOf(rank.name);
  const file = INSIGNIA_FILES.find((f) => f.slice(f.indexOf("-") + 1) === slug);
  return file ? `/img/ranks/${file}.png` : null;
}
async function loadRanks(db) {
  const rows = await db.select({
    id: rank.id,
    name: rank.name,
    abbr: rank.abbr,
    insignia: rank.insignia,
    sort: rank.sort,
    trackId: rank.trackId,
    trackSort: rankTrack.sort,
    trackName: rankTrack.name,
    careerId: rankTrack.careerId,
    groupSort: rankGroup.sort,
    group: rankGroup.name,
    groupColor: rankGroup.color
  }).from(rank).innerJoin(rankTrack, eq(rankTrack.id, rank.trackId)).innerJoin(rankGroup, eq(rankGroup.id, rank.groupId));
  const keys = rankOrderKeys(rows);
  const byId = new Map(rows.map((r) => [r.id, {
    id: r.id,
    name: r.name,
    abbr: r.abbr,
    key: keys.get(r.id),
    trackId: r.trackId,
    trackName: r.trackName,
    trackSort: r.trackSort,
    careerId: r.careerId,
    group: r.group,
    groupColor: r.groupColor,
    insignia: insigniaOf(r),
    sort: r.sort
  }]));
  const next = (rankId) => {
    var _a;
    const cur = rankId ? byId.get(rankId) : void 0;
    if (!cur) return null;
    return (_a = [...byId.values()].filter((r) => r.trackId === cur.trackId && r.sort > cur.sort).sort((a, b) => a.sort - b.sort)[0]) != null ? _a : null;
  };
  return { byId, next, list: [...byId.values()].sort((a, b) => a.key - b.key) };
}
function rankView(r) {
  return r ? { id: r.id, name: r.name, abbr: r.abbr, insignia: r.insignia, group: r.group, groupColor: r.groupColor } : null;
}
async function loadPeople(db, opts = {}) {
  var _a, _b, _c, _d;
  const day = (_a = opts.today) != null ? _a : today();
  const ranks = (_b = opts.ranks) != null ? _b : await loadRanks(db);
  const where = opts.ids ? and(eq(member.kind, "person"), inArray(member.id, opts.ids.length ? opts.ids : [0])) : eq(member.kind, "person");
  const rows = await db.select({
    id: member.id,
    callsign: member.callsign,
    careerId: member.careerId,
    career: career.name,
    rankId: member.rankId,
    orgUnitId: member.orgUnitId,
    isSuperuser: member.isSuperuser,
    joinedOn: member.joinedOn,
    lastPromotionOn: member.lastPromotionOn,
    lastActiveOn: member.lastActiveOn,
    dischargedOn: member.dischargedOn,
    dischargeReason: member.dischargeReason
  }).from(member).leftJoin(career, eq(career.id, member.careerId)).where(where);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [posts, leaves, lastOps] = await Promise.all([
    db.select({ memberId: memberPost.memberId, postId: post.id, name: post.name }).from(memberPost).innerJoin(post, eq(post.id, memberPost.postId)).where(inArray(memberPost.memberId, ids)).orderBy(post.sort),
    db.select({ memberId: leave.memberId, fromOn: leave.fromOn, toOn: leave.toOn, status: leave.status }).from(leave).where(and(inArray(leave.memberId, ids), eq(leave.status, "approved"))),
    db.select({ memberId: participation.memberId, last: max(operation.date) }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).where(and(inArray(participation.memberId, ids), eq(operation.type, "main_event"))).groupBy(participation.memberId)
  ]);
  const postsOf = /* @__PURE__ */ new Map();
  for (const p of posts) postsOf.set(p.memberId, [...(_c = postsOf.get(p.memberId)) != null ? _c : [], p]);
  const leavesOf = /* @__PURE__ */ new Map();
  for (const l of leaves) leavesOf.set(l.memberId, [...(_d = leavesOf.get(l.memberId)) != null ? _d : [], l]);
  const lastOf = new Map(lastOps.map((o) => [o.memberId, o.last]));
  return rows.map((r) => {
    var _a2, _b2, _c2, _d2, _e, _f;
    const fromOps = (_a2 = lastOf.get(r.id)) != null ? _a2 : null;
    const lastActiveOn = (_b2 = [r.lastActiveOn, fromOps].filter((x) => !!x).sort().at(-1)) != null ? _b2 : null;
    const onLeave = isOnLeave((_c2 = leavesOf.get(r.id)) != null ? _c2 : [], day);
    const mine = (_d2 = postsOf.get(r.id)) != null ? _d2 : [];
    return {
      ...r,
      rankKey: r.rankId ? (_f = (_e = ranks.byId.get(r.rankId)) == null ? void 0 : _e.key) != null ? _f : -1 : -1,
      lastActiveOn,
      postIds: mine.map((p) => p.postId),
      posts: mine.map((p) => p.name),
      status: memberStatus({ dischargedOn: r.dischargedOn, career: r.career, lastActiveOn, onLeave }, day)
    };
  });
}
async function loadPerson(db, id, opts = {}) {
  var _a;
  return (_a = (await loadPeople(db, { ...opts, ids: [id] }))[0]) != null ? _a : null;
}
async function loadOrgUnits(db) {
  return db.select({
    id: orgUnit.id,
    kind: orgUnit.kind,
    name: orgUnit.name,
    color: orgUnit.color,
    leadPostId: orgUnit.leadPostId,
    sort: orgUnit.sort
  }).from(orgUnit).orderBy(orgUnit.sort, orgUnit.id);
}
const NEUTRAL_COLOR = "#7C8595";
function orgUnitView(u) {
  var _a;
  if (!u) return null;
  return { id: u.id, name: u.name, short: oeShortName(u.name), color: (_a = u.color) != null ? _a : NEUTRAL_COLOR, kind: u.kind };
}
const STAFF_COLORS = { KDT: "#E8C468", B1: "#3FB8A6", B2: "#B4A5F8", B3: "#E0A43A" };
async function staffBadges(db) {
  const [departments, sections, slots] = await Promise.all([
    db.select().from(orgDepartment).orderBy(orgDepartment.sort, orgDepartment.id),
    db.select().from(orgSection).orderBy(orgSection.sort, orgSection.id),
    db.select({ postId: orgPostSlot.postId, departmentId: orgPostSlot.departmentId, sectionId: orgPostSlot.sectionId }).from(orgPostSlot)
  ]);
  return (postIds) => {
    var _a;
    const has = (pred) => slots.some((sl) => pred(sl) && postIds.includes(sl.postId));
    const out = [];
    for (const d of departments.filter((x) => x.kind === "command")) {
      if (has((sl) => sl.departmentId === d.id && !sl.sectionId)) out.push({ code: "KDT", label: "Kommandantur", color: STAFF_COLORS.KDT });
    }
    for (const d of departments.filter((x) => x.kind === "staff")) {
      const sName = d.staffCode || d.code;
      const color = (_a = STAFF_COLORS[d.code]) != null ? _a : NEUTRAL_COLOR;
      if (has((sl) => sl.departmentId === d.id && !sl.sectionId)) out.push({ code: d.code, label: `${sName} \xB7 Leitung`, color });
      for (const sec of sections.filter((x) => x.departmentId === d.id)) {
        if (has((sl) => sl.sectionId === sec.id)) out.push({ code: d.code, label: `${sName} \xB7 ${sec.name.replace("Bereich ", "")}`, color });
      }
    }
    return out;
  };
}
async function memberList(db, opts = {}) {
  const ranks = await loadRanks(db);
  const [people, units, staffOf] = await Promise.all([loadPeople(db, { ...opts, ranks }), loadOrgUnits(db), staffBadges(db)]);
  const unitById = new Map(units.map((u) => [u.id, u]));
  return people.sort(compareByRank).map((p) => ({
    id: p.id,
    callsign: p.callsign,
    rank: rankView(p.rankId ? ranks.byId.get(p.rankId) : null),
    rankKey: p.rankKey,
    career: p.career,
    posts: p.posts,
    orgUnit: orgUnitView(p.orgUnitId ? unitById.get(p.orgUnitId) : units.find((u) => u.kind === "unassigned")),
    staff: staffOf(p.postIds),
    status: p.status,
    lastActiveOn: p.lastActiveOn
  }));
}
async function loadPosts(db) {
  const [posts, careers] = await Promise.all([
    db.select({ id: post.id, name: post.name, sort: post.sort, minRankId: post.minRankId }).from(post).orderBy(post.sort, post.id),
    db.select({ postId: postCareer.postId, careerId: career.id, name: career.name }).from(postCareer).innerJoin(career, eq(career.id, postCareer.careerId)).orderBy(career.sort)
  ]);
  return posts.map((p) => ({
    ...p,
    careerIds: careers.filter((c) => c.postId === p.id).map((c) => c.careerId),
    careers: careers.filter((c) => c.postId === p.id).map((c) => c.name)
  }));
}
function requirementIssues(post, person, ranks) {
  var _a, _b;
  const min = post.minRankId ? ranks.byId.get(post.minRankId) : null;
  return postRequirementIssues(
    { minRank: min ? { key: min.key, name: min.name } : null, careers: post.careers },
    { rankKey: person.rankId ? (_b = (_a = ranks.byId.get(person.rankId)) == null ? void 0 : _a.key) != null ? _b : -1 : -1, career: person.career }
  );
}
async function openLeaveRequests(db) {
  return db.select({
    id: leave.id,
    memberId: leave.memberId,
    callsign: member.callsign,
    fromOn: leave.fromOn,
    toOn: leave.toOn,
    reason: leave.reason,
    requestedAt: leave.requestedAt
  }).from(leave).innerJoin(member, eq(member.id, leave.memberId)).where(eq(leave.status, "pending")).orderBy(leave.requestedAt);
}
async function openClaims(db) {
  return db.select({
    id: discordClaim.id,
    discordId: discordClaim.discordId,
    discordName: discordClaim.discordName,
    callsign: discordClaim.requestedCallsign,
    createdAt: discordClaim.createdAt,
    matchId: member.id,
    matchCallsign: member.callsign
  }).from(discordClaim).leftJoin(member, and(eq(member.callsign, discordClaim.requestedCallsign), eq(member.kind, "person"))).where(eq(discordClaim.status, "open")).orderBy(discordClaim.createdAt);
}
async function candidates(db) {
  const people = (await loadPeople(db)).filter((p) => p.status === "Anw\xE4rter");
  if (!people.length) return [];
  const [steps, done, started] = await Promise.all([
    db.select({ id: onboardingStep.id }).from(onboardingStep),
    db.select({ memberId: onboardingProgress$1.memberId, stepId: onboardingProgress$1.stepId }).from(onboardingProgress$1).where(inArray(onboardingProgress$1.memberId, people.map((p) => p.id))),
    db.select({ memberId: onboarding.memberId, startedOn: onboarding.startedOn }).from(onboarding).where(inArray(onboarding.memberId, people.map((p) => p.id)))
  ]);
  const stepIds = new Set(steps.map((x) => x.id));
  return people.map((p) => {
    var _a, _b, _c;
    const n = done.filter((d) => d.memberId === p.id && stepIds.has(d.stepId)).length;
    return {
      id: p.id,
      callsign: p.callsign,
      joinedOn: (_c = (_b = p.joinedOn) != null ? _b : (_a = started.find((x) => x.memberId === p.id)) == null ? void 0 : _a.startedOn) != null ? _c : null,
      done: n,
      of: stepIds.size,
      ready: n === stepIds.size
    };
  }).sort((a, b) => a.callsign.localeCompare(b.callsign, "de"));
}
async function operationsOf(db, memberId) {
  const rows = await db.select({
    id: operation.id,
    date: operation.date,
    title: operation.title,
    type: operation.type,
    mapName: operation.mapName,
    role: participation.roleName,
    area: area.name,
    hours: sql`COALESCE(${participation.creditHours}, ${operation.creditHours})`.mapWith(Number),
    duration: operation.durationHours,
    startsAt: operation.startsAt,
    endsAt: operation.endsAt,
    partial: participation.partial,
    arrivedAt: participation.arrivedAt,
    leftAt: participation.leftAt
  }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).leftJoin(area, eq(area.id, participation.areaId)).where(eq(participation.memberId, memberId)).orderBy(desc(operation.date), desc(operation.id));
  return rows.map(({ duration, startsAt, endsAt, partial, arrivedAt, leftAt, ...r }) => ({ ...r, played: playedHours({ duration, startsAt, endsAt, partial, arrivedAt, leftAt }) }));
}
function playedHours(p) {
  var _a, _b, _c, _d, _e;
  const win = p.startsAt && p.endsAt ? (p.endsAt.getTime() - p.startsAt.getTime()) / 36e5 : null;
  const full = (_a = p.duration) != null ? _a : win != null && win > 0 ? win : 0;
  if (!p.partial || !p.startsAt || !p.endsAt) return full;
  const from = Math.max(p.startsAt.getTime(), (_c = (_b = p.arrivedAt) == null ? void 0 : _b.getTime()) != null ? _c : p.startsAt.getTime());
  const to = Math.min(p.endsAt.getTime(), (_e = (_d = p.leftAt) == null ? void 0 : _d.getTime()) != null ? _e : p.endsAt.getTime());
  return to > from ? Math.round((to - from) / 36e3) / 100 : 0;
}

export { memberList as A, openClaims as B, CANDIDATE_CAREER as C, openLeaveRequests as D, ENTRY_RANK as E, candidates as F, OE_LEAD_DEFAULT_PERMISSIONS as O, TAKEOVER_RANK_DEFAULT as T, loadOrgUnits as a, loadPosts as b, loadPeople as c, compareByRank as d, oeLeadPostName as e, oeShortName as f, addDays as g, insigniaOf as h, isOnLeave as i, leaveRangeText as j, loadPerson as k, loadRanks as l, takeOverBlocker as m, leaveRequestError as n, orgUnitDeleteBlocker as o, postDeleteBlocker as p, onboardingProgress as q, requirementIssues as r, superuserRemoveBlocker as s, today as t, operationsOf as u, staffBadges as v, orgUnitView as w, rankView as x, monthlyActivity as y, groupPostsByPlace as z };
//# sourceMappingURL=people.mjs.map
