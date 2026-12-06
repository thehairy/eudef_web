import { S as ServiceError } from './member-admin.mjs';
import { g as addDays, l as loadRanks, t as today, i as isOnLeave } from './people.mjs';
import { p as parseIsoDate, f as fromBerlin, g as parseTime, h as berlinDateTimeToUtc, i as SANCTION_LEVELS, j as berlinDate, k as formatGermanDate } from './auth.mjs';
import { r as rankDays, m as missionStats } from './rank-times.mjs';
import { B as slotGroup, C as slotSquad, D as slot, E as slotDlc, F as role, G as participation, H as legacyHours, I as trainingBooking, J as specialTime, f as area, K as areaTransfer, L as setting, g as auditLog, m as member, q as recordEntry, M as missionFeedback, N as aar, O as operation, P as trainingCredit, Q as promotionPlan, R as promotionRequest, c as career, e as careerRule, A as rank, S as rankLock, T as mission, U as offenseRecord, V as offenseRecordPenalty, W as penalty, p as post, h as memberPost, X as missionZeus, Y as absenceAck, Z as absence, _ as sanctionLevel, $ as offense, a0 as offenseStage$1, a1 as offenseStagePenalty, a2 as sanctionManual, a3 as sanctionReset, a4 as missionTraining, a5 as sanctionEffect, a6 as sanctionEffectRole, a7 as operationZeus, a8 as slotAssignment, a9 as missionUptier, aa as missionDlc, ab as signup, ac as missionApproval, ad as leave, ae as unlockRule, af as unlockRuleTarget, ag as slotLimit, ah as slotLimitRole, ai as catalogDlc, aj as missionRejection, ak as unlock, al as drillAbsenceRequest, am as catalogMap, an as aarTimeline, ao as aarSlot } from './db.mjs';
import { and, isNull, eq, inArray, asc, notInArray, sql, desc, lte } from 'drizzle-orm';
import { l as logRecord, o as ownDossierLocked, r as reinstateMember, d as dischargeMember } from './records.mjs';
import { p as parseLevels, d as deriveUnlock } from './unlock.mjs';

function ownerWhere(o) {
  return "teamSetId" in o ? eq(slotGroup.teamSetId, o.teamSetId) : eq(slotGroup.missionId, o.missionId);
}
async function loadGroups(db, where) {
  if (!where.groupIds.length) return [];
  const groups = await db.select().from(slotGroup).where(inArray(slotGroup.id, where.groupIds)).orderBy(asc(slotGroup.sort), asc(slotGroup.id));
  const [squads, slots] = await Promise.all([
    db.select().from(slotSquad).where(inArray(slotSquad.groupId, where.groupIds)).orderBy(asc(slotSquad.sort), asc(slotSquad.id)),
    db.select().from(slot).where(inArray(slot.groupId, where.groupIds)).orderBy(asc(slot.sort), asc(slot.id))
  ]);
  const dlcs = slots.length ? await db.select().from(slotDlc).where(inArray(slotDlc.slotId, slots.map((x) => x.id))) : [];
  return groups.map((g) => ({
    id: g.id,
    key: g.key,
    name: g.name,
    kind: g.kind,
    side: g.side,
    mode: g.mode,
    isOpen: g.isOpen,
    note: g.note,
    squads: squads.filter((q) => q.groupId === g.id).map((q) => ({ key: q.key, name: q.name, note: q.note })),
    slots: slots.filter((x) => x.groupId === g.id).map((x) => {
      var _a;
      return {
        id: x.id,
        roleId: x.roleId,
        areaId: x.areaId,
        condition: (_a = x.condition) != null ? _a : null,
        squadKey: x.squadKey,
        fixedMemberId: x.fixedMemberId,
        buddyTeam: x.buddyTeam,
        note: x.note,
        dlcIds: dlcs.filter((d) => d.slotId === x.id).map((d) => d.dlcId)
      };
    })
  }));
}
async function loadSlotList(db, owner) {
  const ids = await db.select({ id: slotGroup.id }).from(slotGroup).where(ownerWhere(owner));
  return loadGroups(db, { groupIds: ids.map((x) => x.id) });
}
async function loadPresets(db, ownerMemberId) {
  const ids = await db.select({ id: slotGroup.id }).from(slotGroup).where(and(
    isNull(slotGroup.teamSetId),
    isNull(slotGroup.missionId),
    ownerMemberId === null ? isNull(slotGroup.ownerMemberId) : eq(slotGroup.ownerMemberId, ownerMemberId)
  ));
  return loadGroups(db, { groupIds: ids.map((x) => x.id) });
}
async function saveGroupContent(db, groupId, g) {
  await db.delete(slotSquad).where(eq(slotSquad.groupId, groupId));
  if (g.squads.length) await db.insert(slotSquad).values(g.squads.map((q, i) => ({ groupId, key: q.key.slice(0, 8), name: q.name.slice(0, 128) || "Trupp", note: q.note.slice(0, 512), sort: i })));
  const keep = g.slots.map((x) => x.id).filter((x) => !!x);
  await db.delete(slot).where(keep.length ? and(eq(slot.groupId, groupId), notInArray(slot.id, keep)) : eq(slot.groupId, groupId));
  for (const [i, x] of g.slots.entries()) {
    const values = {
      groupId,
      squadKey: x.squadKey.slice(0, 8),
      roleId: x.roleId,
      areaId: x.areaId,
      condition: x.condition,
      fixedMemberId: x.fixedMemberId,
      buddyTeam: x.buddyTeam && x.buddyTeam >= 1 && x.buddyTeam <= 5 ? x.buddyTeam : null,
      note: x.note.slice(0, 512),
      sort: i
    };
    let id = x.id;
    if (id) await db.update(slot).set(values).where(eq(slot.id, id));
    else id = (await db.insert(slot).values(values))[0].insertId;
    await db.delete(slotDlc).where(eq(slotDlc.slotId, id));
    const dlcIds = [...new Set(x.dlcIds)];
    if (dlcIds.length) await db.insert(slotDlc).values(dlcIds.map((dlcId) => ({ slotId: id, dlcId })));
  }
}
function groupValues(g, sort) {
  return { key: g.key.slice(0, 32), name: g.name.slice(0, 128) || "Team", kind: g.kind, side: g.side.slice(0, 16), mode: g.mode, isOpen: g.isOpen, note: g.note.slice(0, 512), sort };
}
async function saveSlotList(db, owner, groups) {
  const existing = await db.select({ id: slotGroup.id }).from(slotGroup).where(ownerWhere(owner));
  const ownGroupIds = new Set(existing.map((x) => x.id));
  const ownSlots = ownGroupIds.size ? await db.select({ id: slot.id }).from(slot).where(inArray(slot.groupId, [...ownGroupIds])) : [];
  const ownSlotIds = new Set(ownSlots.map((x) => x.id));
  const keepGroups = groups.map((g) => g.id).filter((id) => !!id && ownGroupIds.has(id));
  const drop = [...ownGroupIds].filter((id) => !keepGroups.includes(id));
  if (drop.length) await db.delete(slotGroup).where(inArray(slotGroup.id, drop));
  for (const [i, g] of groups.entries()) {
    const ownerCols = "teamSetId" in owner ? { teamSetId: owner.teamSetId } : { missionId: owner.missionId };
    let gid = g.id && ownGroupIds.has(g.id) ? g.id : void 0;
    if (gid) await db.update(slotGroup).set(groupValues(g, i)).where(eq(slotGroup.id, gid));
    else gid = (await db.insert(slotGroup).values({ ...groupValues(g, i), ...ownerCols }))[0].insertId;
    const moved = g.slots.map((x) => x.id).filter((id) => !!id && ownSlotIds.has(id));
    if (moved.length) await db.update(slot).set({ groupId: gid }).where(inArray(slot.id, moved));
    g.id = gid;
  }
  for (const g of groups) {
    await saveGroupContent(db, g.id, { ...g, slots: g.slots.map((x) => x.id && ownSlotIds.has(x.id) ? x : { ...x, id: void 0 }) });
  }
}
async function savePreset(db, ownerMemberId, g) {
  let gid = g.id;
  if (gid) {
    const [row] = await db.select({ id: slotGroup.id }).from(slotGroup).where(and(
      eq(slotGroup.id, gid),
      isNull(slotGroup.teamSetId),
      isNull(slotGroup.missionId),
      ownerMemberId === null ? isNull(slotGroup.ownerMemberId) : eq(slotGroup.ownerMemberId, ownerMemberId)
    ));
    if (!row) gid = void 0;
  }
  if (gid) await db.update(slotGroup).set(groupValues(g, 0)).where(eq(slotGroup.id, gid));
  else gid = (await db.insert(slotGroup).values({ ...groupValues(g, 0), ownerMemberId }))[0].insertId;
  await saveGroupContent(db, gid, { ...g, slots: g.slots.map((x) => ({ ...x, id: void 0 })) });
  return gid;
}

const AAR_RESULTS = [
  { key: "fulfilled", label: "Auftrag erf\xFCllt" },
  { key: "partial", label: "Teilweise erf\xFCllt" },
  { key: "failed", label: "Nicht erf\xFCllt" }
];
function aarResultLabel(r) {
  var _a, _b;
  return (_b = (_a = AAR_RESULTS.find((x) => x.key === r)) == null ? void 0 : _a.label) != null ? _b : "";
}
const ABORT_HOURS = [
  { key: "normal", label: "Normale Zeit", hint: "Volle geplante Missionszeit, als w\xE4re die Mission regul\xE4r zu Ende gegangen." },
  { key: "none", label: "Keine Zeit", hint: "Niemand erh\xE4lt Einsatz- oder Ausbildungszeit f\xFCr diese Mission." },
  { key: "partial", label: "Anteilig", hint: "Nur die gespielte Zeit bis zum Abbruch, im Bereich des jeweiligen Slots." },
  { key: "core_inf", label: "Nur Kern-Infanterie", hint: "Die gespielte Zeit bis zum Abbruch, f\xFCr alle im Bereich Kern-Infanterie statt im Slot-Bereich." }
];
function abortHoursLabel(k) {
  var _a, _b;
  return (_b = (_a = ABORT_HOURS.find((x) => x.key === k)) == null ? void 0 : _a.label) != null ? _b : "";
}
function abortHoursFor(type) {
  if (type === "off_duty") return [];
  return type === "training" ? ABORT_HOURS.filter((x) => x.key !== "core_inf") : ABORT_HOURS;
}
function canEndEarly(m, now) {
  return m.status === "published" && now.getTime() >= m.startsAt.getTime() && now.getTime() < m.endsAt.getTime();
}
function endInstant(now) {
  return new Date(Math.floor(now.getTime() / 6e4) * 6e4);
}
function aarDefaultEnd(m, abort) {
  return abort === "normal" && m.plannedEndsAt ? m.plannedEndsAt : m.endsAt;
}
const AAR_DEADLINE_HOURS = 24;
function aarHasDeadline(type) {
  return type === "main_event" || type === "drill";
}
function aarDeadline(type, endsAt) {
  return aarHasDeadline(type) ? new Date(endsAt.getTime() + AAR_DEADLINE_HOURS * 36e5) : null;
}
function aarDueState(type, endsAt, now) {
  const due = now.getTime() >= endsAt.getTime();
  const deadline = aarDeadline(type, endsAt);
  const overdue = due && !!deadline && now.getTime() > deadline.getTime();
  return { due, deadline, overdue, msLeft: due && deadline ? deadline.getTime() - now.getTime() : null };
}
function factorOf(v) {
  const f = typeof v === "number" ? v : Number.parseFloat(String(v != null ? v : "1").replace(",", "."));
  return f > 0 && f <= 5 ? f : 1;
}
const minutes = (s) => {
  if (!s) return null;
  const t = parseTime(s);
  return t ? t.hour * 60 + t.minute : null;
};
const round2$1 = (n) => Math.round(n * 100) / 100;
function partCredit(start, end, from, to, factor = 1) {
  var _a, _b;
  const s = minutes(start);
  let e = minutes(end);
  if (s == null || e == null) return 0;
  if (e <= s) e += 1440;
  const norm = (x) => {
    const m = minutes(x);
    if (m == null) return null;
    return m < s - 180 ? m + 1440 : m;
  };
  let f = (_a = norm(from)) != null ? _a : s;
  let t = (_b = norm(to)) != null ? _b : e;
  f = Math.max(f, s);
  t = Math.min(t, e);
  return round2$1(Math.max(0, t - f) / 60 * factor);
}
function aarDuration(start, end) {
  return partCredit(start, end, null, null, 1);
}
function aarCredit(type, start, end, factor, offDutyCounted = false, abort = null) {
  const fac = type === "off_duty" && !offDutyCounted || abort === "none" ? 0 : factorOf(factor);
  const credit = partCredit(start, end, null, null, fac);
  return {
    factor: fac,
    duration: aarDuration(start, end),
    /** Pro Teilnehmer bei voller Zeit */
    credit,
    /** Was auf die Einsatzzeit geht (Ausbildung: 0) */
    operationCredit: type === "training" ? 0 : credit,
    trainingCredit: type === "training" ? credit : 0
  };
}
function aarWindow(day, start, end) {
  const d = parseIsoDate(day);
  const s = parseTime(start);
  const e = parseTime(end);
  if (!d || !s || !e) throw new RangeError("Beginn und Ende bitte als Uhrzeit eintragen.");
  const startsAt = fromBerlin({ ...d, ...s });
  let endsAt = fromBerlin({ ...d, ...e });
  if (endsAt.getTime() <= startsAt.getTime()) {
    const next = new Date(Date.UTC(d.year, d.month - 1, d.day + 1));
    endsAt = fromBerlin({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), ...e });
  }
  return { startsAt, endsAt };
}
function attendanceInstant(day, start, hm) {
  if (!hm || !parseTime(hm)) return null;
  const s = minutes(start);
  const m = minutes(hm);
  const d = parseIsoDate(day);
  const plus = m < s - 180 ? 1 : 0;
  const dd = new Date(Date.UTC(d.year, d.month - 1, d.day + plus));
  const t = parseTime(hm);
  return fromBerlin({ year: dd.getUTCFullYear(), month: dd.getUTCMonth() + 1, day: dd.getUTCDate(), ...t });
}
const ABSENCE_LABELS = { unexcused: "Unentschuldigt", excused: "Entschuldigt", open: "Abmeldung offen" };
function aarAbsentees(input) {
  var _a, _b;
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const p of input.planned) {
    if (input.present.has(p.memberId) || seen.has(p.memberId)) continue;
    seen.add(p.memberId);
    out.push({ memberId: p.memberId, kind: "slot", status: "unexcused", reason: "", info: `Geslottet als ${p.roleLabel || "\u2014"}`, roleId: p.roleId, roleLabel: p.roleLabel });
  }
  if (input.type !== "drill") return out;
  for (const m of input.members) {
    if (input.present.has(m.memberId) || seen.has(m.memberId) || m.exempt) continue;
    seen.add(m.memberId);
    const c = m.comment.trim();
    let status = "unexcused";
    let reason = "";
    let info;
    if (m.onLeave || m.signup === "leave") {
      status = "excused";
      reason = `Urlaub${c ? ` \u2013 ${c}` : ""}`;
      info = "Urlaub";
    } else if (m.signup === "no" && c) {
      if (((_a = m.request) == null ? void 0 : _a.status) === "approved") {
        status = "excused";
        reason = c;
        info = "Abmeldung best\xE4tigt";
      } else if (((_b = m.request) == null ? void 0 : _b.status) === "rejected") {
        reason = `Abmeldung abgelehnt${m.request.decisionReason ? `: ${m.request.decisionReason}` : ""}`;
        info = "Abmeldung abgelehnt";
      } else {
        status = "open";
        reason = c;
        info = "Abmeldung noch nicht best\xE4tigt";
      }
    } else {
      info = m.signup === "no" ? "Nein ohne Grund" : m.signup === "yes" ? "zugesagt, nicht erschienen" : m.signup === "later" ? "\u201ESp\xE4ter\u201C, nicht erschienen" : m.signup === "reserve" ? "Reserve, nicht erschienen" : "keine R\xFCckmeldung";
    }
    out.push({ memberId: m.memberId, kind: "drill", status, reason, info: `Man\xF6ver-Pflicht \xB7 ${info}`, roleId: null, roleLabel: "" });
  }
  return out;
}
const FEEDBACK_EDIT_DAYS = 7;
function feedbackEditUntil(eventDay2, days = FEEDBACK_EDIT_DAYS) {
  const d = parseIsoDate(eventDay2);
  if (!d) throw new RangeError(`Ung\xFCltiges Datum: ${eventDay2}`);
  const last = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return new Date(fromBerlin({ year: last.getUTCFullYear(), month: last.getUTCMonth() + 1, day: last.getUTCDate(), hour: 23, minute: 59 }).getTime() + 59999);
}
function feedbackEditable(eventDay2, now, days = FEEDBACK_EDIT_DAYS) {
  return now.getTime() <= feedbackEditUntil(eventDay2, days).getTime();
}
function hoursHeld(p) {
  return p.feedbackRequired && !p.submitted && p.credit > 0;
}
function missingRatings(r, asZeus) {
  const ok = (v) => v != null && Number.isInteger(v) && v >= 1 && v <= 5;
  const miss = [];
  if (!ok(r.mission)) miss.push("Mission");
  if (!asZeus && !ok(r.zeus)) miss.push("Zeus");
  if (!ok(r.team)) miss.push("Team");
  if (!ok(r.lead)) miss.push("Teamleitung");
  return miss;
}
function feedbackSummary(list) {
  const avg = (xs) => {
    const v = xs.filter((x) => x != null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null;
  };
  const votes = (ids) => {
    var _a;
    const m = /* @__PURE__ */ new Map();
    for (const id of ids) if (id) m.set(id, ((_a = m.get(id)) != null ? _a : 0) + 1);
    return [...m.entries()].map(([memberId, n]) => ({ memberId, n })).sort((a, b) => b.n - a.n || a.memberId - b.memberId);
  };
  return {
    count: list.length,
    avg: {
      mission: avg(list.map((x) => x.ratingMission)),
      zeus: avg(list.map((x) => x.ratingZeus)),
      team: avg(list.map((x) => x.ratingTeam)),
      lead: avg(list.map((x) => x.ratingLead))
    },
    best: votes(list.map((x) => x.bestMemberId)),
    worst: votes(list.map((x) => x.worstMemberId))
  };
}
function fmtHours(n) {
  return `${(Math.round(n * 100) / 100).toString().replace(".", ",")} h`;
}

function slotKey(groupKey, index) {
  return `${groupKey}:${index}`;
}
function parseSlotKey(key) {
  const i = key.lastIndexOf(":");
  if (i <= 0) return null;
  const index = Number(key.slice(i + 1));
  return Number.isInteger(index) && index >= 0 ? { group: key.slice(0, i), index } : null;
}
function groupShortName(name) {
  var _a;
  return ((_a = name.split(" \xB7")[0]) != null ? _a : name).trim() || "Team";
}
function groupCategory(g) {
  if (g.kind === "fuehrung") return "lead";
  const allWb = g.slots.length > 0 && g.slots.every((s) => {
    var _a;
    return ((_a = s.condition) == null ? void 0 : _a.k) === "wb";
  });
  if (g.kind === "unterstuetzung" || g.mode === "on_demand" || allWb) return "sup";
  return "inf";
}
const SIDES = [
  { value: "", label: "\u2014 keine Angabe", color: "" },
  { value: "BLUFOR", label: "BLUFOR", color: "#4A86C5" },
  { value: "OPFOR", label: "OPFOR", color: "#D9534F" },
  { value: "INDFOR", label: "INDFOR", color: "#3FA34D" },
  { value: "ZIVIL", label: "Zivil", color: "#9B6BC9" }
];
const BUDDY_TEAMS = [
  { n: 1, name: "Wei\xDF", color: "#E8EAED", squad: "" },
  { n: 2, name: "Gr\xFCn", color: "#3FB950", squad: "V" },
  { n: 3, name: "Gelb", color: "#E3B341", squad: "A" },
  { n: 4, name: "Rot", color: "#F85149", squad: "A" },
  { n: 5, name: "Blau", color: "#58A6FF", squad: "V" }
];
function cloneGroups(groups) {
  return groups.map((g) => ({
    ...g,
    squads: g.squads.map((s) => ({ ...s })),
    slots: g.slots.map((s) => ({ ...s, dlcIds: [...s.dlcIds], condition: s.condition ? structuredClone(s.condition) : null }))
  }));
}

const SCOPE_LABELS = {
  mission: "pro Mission",
  team: "pro Team",
  gruppe: "pro Gruppe",
  trupp: "pro Trupp",
  fuehrung: "in der F\xFChrung"
};
function unitsOf(groups, scope) {
  if (scope === "mission") return [{ label: "Mission", slots: groups.flatMap((g) => g.slots) }];
  const out = [];
  for (const g of groups) {
    const nm = groupShortName(g.name);
    if (scope === "team" || scope === "gruppe" && g.kind === "gruppe" || scope === "fuehrung" && g.kind === "fuehrung") out.push({ label: nm, slots: g.slots });
    if (scope === "trupp") {
      if (g.squads.length) {
        g.squads.forEach((sq, i) => {
          const ss = g.slots.filter((s) => s.squadKey === sq.key);
          if (ss.length) out.push({ label: `${nm} \xB7 Trupp ${i + 1}`, slots: ss });
        });
      } else out.push({ label: nm, slots: g.slots });
    }
  }
  return out;
}
function limitsApply(g) {
  return g.kind !== "ausbildung";
}
function checkLimits(all, limits, roleName) {
  const groups = all.filter(limitsApply);
  const out = [];
  for (const r of limits) {
    if (!r.roleIds.length || r.min === null && r.max === null) continue;
    const sets = r.perRole ? r.roleIds.map((id) => [id]) : [r.roleIds];
    for (const u of unitsOf(groups, r.scope)) {
      for (const set of sets) {
        const n = u.slots.filter((s) => set.includes(s.roleId)).length;
        const lbl = set.map(roleName).join(" / ");
        const key = `${r.id}|${u.label}|${set.join(",")}`;
        if (r.max !== null && n > r.max) out.push({ key, max: true, roleIds: set, text: `${u.label}: ${lbl} ${n}\xD7 \u2013 max. ${r.max} ${SCOPE_LABELS[r.scope]}` });
        if (r.min !== null && n < r.min) out.push({ key, max: false, roleIds: set, text: `${u.label}: ${lbl} ${n}\xD7 \u2013 mind. ${r.min} ${SCOPE_LABELS[r.scope]}` });
      }
    }
  }
  return out;
}

function approvalIssues(groups, limitsOverridden, ref, ctx) {
  const out = [];
  if (limitsOverridden) {
    for (const w of checkLimits(groups, ctx.limits, ctx.roleName)) {
      out.push({ kind: "lim", key: `lim|${w.key}|${w.max ? "max" : "min"}`, text: `Begrenzung missachtet \u2013 ${w.text}` });
    }
  }
  for (const g of groups) {
    const tg = ref == null ? void 0 : ref.find((x) => x.key === g.key);
    const pool = tg ? [...tg.slots] : [];
    const nm = groupShortName(g.name);
    for (const s of g.slots) {
      const j = pool.findIndex((p) => p.roleId === s.roleId);
      const fromTpl = j >= 0;
      const expected = fromTpl ? pool[j].areaId : ctx.stdArea(s.roleId);
      if (fromTpl) pool.splice(j, 1);
      if (s.areaId !== expected) {
        out.push({
          kind: "area",
          key: `area|${g.key}|${s.roleId}|${s.areaId}`,
          text: `${nm}: ${ctx.roleName(s.roleId)} \u2013 Bereich ${ctx.areaName(expected)} \u2192 ${ctx.areaName(s.areaId)}${fromTpl ? "" : " (Standard der Rolle)"}`
        });
      }
    }
  }
  return out;
}
function pendingState(issues, approvedKeys) {
  const keys = new Set(approvedKeys != null ? approvedKeys : []);
  const fresh = issues.filter((i) => !keys.has(i.key));
  return { pending: fresh.length > 0, issues, fresh };
}

function evaluateMission(groups, assignment, isBaseRole) {
  const total = Object.keys(assignment).length;
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const has = (k) => assignment[k] !== void 0;
  const groupClosed = (g) => !!g && (g.mode === "off" || g.mode === "on_demand" && !g.isOpen);
  const gCount = (key) => {
    const g = byKey.get(key);
    return g ? g.slots.filter((_, i) => has(slotKey(key, i))).length : 0;
  };
  const gFull = (key) => {
    const g = byKey.get(key);
    return !!g && g.slots.every((s, i) => s.condition !== null || has(slotKey(key, i)));
  };
  let einstFree = null;
  function einsteigerFree() {
    if (einstFree !== null) return einstFree;
    einstFree = 0;
    let n = 0;
    for (const g of groups) {
      if (groupClosed(g)) continue;
      g.slots.forEach((s, i) => {
        var _a;
        const k = (_a = s.condition) == null ? void 0 : _a.k;
        if (k === "E" || k === "wb" || has(slotKey(g.key, i)) || !isBaseRole(s.roleId)) return;
        if (condOk(s.condition, g)) n++;
      });
    }
    einstFree = n;
    return n;
  }
  function condOk(c, group) {
    if (groupClosed(group)) return false;
    if (!c) return true;
    switch (c.k) {
      case "wb":
        return !!(group == null ? void 0 : group.isOpen);
      case "E":
        return einsteigerFree() === 0;
      case "total":
        return total > c.n;
      case "count":
        return gCount(c.group) > c.n;
      case "full":
        return c.teams.length > 0 && c.teams.every(gFull);
      case "slots":
        return c.slots.length > 0 && c.slots.every(has);
      case "multi":
        return c.parts.length > 0 && (c.op === "or" ? c.parts.some((p) => condOk(p, group)) : c.parts.every((p) => condOk(p, group)));
    }
  }
  let filled = 0;
  let free = 0;
  let locked = 0;
  for (const g of groups) {
    g.slots.forEach((s, i) => {
      if (has(slotKey(g.key, i))) filled++;
      else if (g.mode === "off") return;
      else if (condOk(s.condition, g)) free++;
      else locked++;
    });
  }
  return {
    open: (gk, i) => {
      const g = byKey.get(gk);
      const s = g == null ? void 0 : g.slots[i];
      return !!s && condOk(s.condition, g);
    },
    condOk,
    total,
    filled,
    free,
    locked
  };
}
function slotKeyLabel(key, groups, roleName) {
  const p = parseSlotKey(key);
  const g = p && groups.find((x) => x.key === p.group);
  const s = g && g.slots[p.index];
  if (!s) return `Slot ${key}`;
  const same = g.slots.filter((x) => x.roleId === s.roleId).length;
  const nr = same > 1 ? ` ${g.slots.slice(0, p.index + 1).filter((x) => x.roleId === s.roleId).length}` : "";
  return `${groupShortName(g.name)} ${roleName(s.roleId)}${nr}`;
}
function conditionLabel(c, groups, roleName) {
  if (!c) return "";
  const nm = (key) => {
    var _a, _b;
    return groupShortName((_b = (_a = groups.find((g) => g.key === key)) == null ? void 0 : _a.name) != null ? _b : key);
  };
  switch (c.k) {
    case "wb":
      return "bei Bedarf";
    case "E":
      return "wenn Einsteigerslots belegt";
    case "total":
      return `ab ${c.n + 1} Spielern`;
    case "count":
      return `ab ${c.n + 1} in ${nm(c.group)}`;
    case "full":
      return `wenn ${c.teams.map(nm).join(" & ")} voll`;
    case "slots":
      return c.slots.length ? `wenn ${c.slots.map((k) => slotKeyLabel(k, groups, roleName)).join(" & ")} besetzt` : "wenn Slot(s) besetzt \u2013 noch keiner gew\xE4hlt";
    case "multi": {
      const parts = c.parts.map((p) => conditionLabel(p, groups, roleName).replace(/^wenn /, "")).filter(Boolean);
      return parts.length ? `wenn ${parts.join(c.op === "or" ? " ODER " : " UND ")}` : "kombiniert \u2013 noch keine Bedingung";
    }
  }
}
function lockReason(g, index, groups, roleName) {
  var _a, _b;
  if (g.mode === "on_demand" && !g.isOpen) return "bei Bedarf";
  return conditionLabel((_b = (_a = g.slots[index]) == null ? void 0 : _a.condition) != null ? _b : null, groups, roleName) || "gesperrt";
}
function normalizeCondition(c) {
  var _a;
  if (!c || typeof c !== "object") return null;
  const o = c;
  const n = Math.max(0, Math.floor(Number(o.n) || 0));
  const strs = (v) => Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 50) : [];
  switch (o.k) {
    case "wb":
      return { k: "wb" };
    case "E":
      return { k: "E" };
    case "total":
      return { k: "total", n };
    case "count":
      return { k: "count", group: String((_a = o.group) != null ? _a : ""), n };
    case "full":
      return { k: "full", teams: strs(o.teams) };
    case "slots":
      return { k: "slots", slots: strs(o.slots) };
    case "multi":
      return { k: "multi", op: o.op === "or" ? "or" : "and", parts: (Array.isArray(o.parts) ? o.parts : []).slice(0, 10).map(normalizeCondition).filter((x) => !!x) };
    default:
      return null;
  }
}

const EVENT_TYPES = [
  { key: "main_event", label: "Hauptevent", color: "#8DB8E8" },
  { key: "off_duty", label: "Offduty", color: "#3FB8A6" },
  { key: "drill", label: "Man\xF6ver", color: "#E0A43A" },
  { key: "training", label: "Ausbildung", color: "#B4A5F8" }
];
function eventTypeLabel(t) {
  var _a, _b;
  return (_b = (_a = EVENT_TYPES.find((x) => x.key === t)) == null ? void 0 : _a.label) != null ? _b : t;
}
function nextEventNo(used) {
  return used.reduce((m, n) => Math.max(m, n != null ? n : 0), 0) + 1;
}
function missionDates(input) {
  const startsAt = safe(() => berlinDateTimeToUtc(input.date, input.start));
  const endSame = safe(() => berlinDateTimeToUtc(input.date, input.end));
  if (!startsAt || !endSame) return null;
  const endsAt = endSame <= startsAt ? new Date(endSame.getTime() + 864e5) : endSame;
  const day = (n) => {
    const d = /* @__PURE__ */ new Date(`${input.date}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const up1 = input.up1 ? safe(() => new Date(input.up1)) : safe(() => berlinDateTimeToUtc(day(3), "19:00"));
  const up2 = input.up2 ? safe(() => new Date(input.up2)) : safe(() => berlinDateTimeToUtc(day(1), "19:00"));
  if (!up1 || !up2) return null;
  return { startsAt, endsAt, up1, up2 };
}
function safe(fn) {
  try {
    const d = fn();
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}
function missionRequiredErrors(d) {
  const out = [];
  if (!d.title.trim()) out.push("Titel fehlt.");
  if (!d.map.trim()) out.push("Karte fehlt.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) out.push("Datum fehlt.");
  if (!/^\d{1,2}:\d{2}$/.test(d.end)) out.push("Ende fehlt.");
  return out;
}
function upsPassed(ups, now) {
  return ups.filter((u) => now >= u).length;
}
function drillLiable(type, exemptCareer) {
  return type === "drill" && !exemptCareer;
}

function distributeHours(areas, areaId, hours) {
  var _a, _b;
  const out = /* @__PURE__ */ new Map();
  const a = (_a = areas.find((x) => x.id === areaId)) != null ? _a : areas[0];
  if (!a) return out;
  out.set(a.id, hours);
  for (const t of a.transfers) {
    if (t.toAreaId === a.id) continue;
    out.set(t.toAreaId, ((_b = out.get(t.toAreaId)) != null ? _b : 0) + hours * t.factor);
  }
  return out;
}
function fmt(n) {
  return (Math.round(n * 100) / 100).toString().replace(".", ",");
}
function hoursText(areas, areaId, hours) {
  const d = distributeHours(areas, areaId, hours);
  const code = (id) => {
    var _a, _b;
    return (_b = (_a = areas.find((a) => a.id === id)) == null ? void 0 : _a.code) != null ? _b : "";
  };
  return [...d.entries()].filter(([, v]) => v > 0).map(([id, v]) => `${fmt(v)} h ${code(id)}`).join(" \xB7 ");
}
function plannedHours(startsAt, endsAt) {
  const h = (endsAt.getTime() - startsAt.getTime()) / 36e5;
  return h > 0 ? Math.round(h * 100) / 100 : 4;
}
const r2 = (n) => Math.round(n * 100) / 100;
function hoursAccount(input) {
  var _a, _b, _c;
  const out = new Map(input.areas.map((a) => [a.id, { operation: 0, training: 0, held: 0 }]));
  const acc = (id) => {
    let a = out.get(id);
    if (!a) out.set(id, a = { operation: 0, training: 0, held: 0 });
    return a;
  };
  const raw = /* @__PURE__ */ new Map();
  const rawHeld = /* @__PURE__ */ new Map();
  for (const l of input.legacy) raw.set(l.areaId, ((_a = raw.get(l.areaId)) != null ? _a : 0) + l.hours);
  for (const p of input.participations) {
    const m = p.held ? rawHeld : raw;
    m.set(p.areaId, ((_b = m.get(p.areaId)) != null ? _b : 0) + p.credit);
  }
  for (const x of input.specials) if (x.kind === "operation") raw.set(x.areaId, ((_c = raw.get(x.areaId)) != null ? _c : 0) + x.hours);
  for (const [id, h] of raw) for (const [to, v] of distributeHours(input.areas, id, h)) acc(to).operation += v;
  for (const [id, h] of rawHeld) for (const [to, v] of distributeHours(input.areas, id, h)) acc(to).held += v;
  for (const x of input.specials) if (x.kind !== "operation") acc(x.areaId).training += x.hours;
  for (const t of input.trainings) acc(t.areaId).training += t.hours;
  for (const a of out.values()) {
    a.operation = r2(a.operation);
    a.training = r2(a.training);
    a.held = r2(a.held);
  }
  return out;
}
const TRAINER_FACTOR_DEFAULT = 0.5;
function trainerFactorOf(v) {
  const f = typeof v === "number" ? v : Number.parseFloat(String(v != null ? v : "").replace(",", "."));
  return Number.isFinite(f) && f >= 0 && f <= 2 ? f : TRAINER_FACTOR_DEFAULT;
}
function areaIssues(list) {
  const issues = [];
  const seen = /* @__PURE__ */ new Set();
  for (const a of list) {
    const code = a.code.trim();
    if (!code || !a.name.trim()) issues.push("K\xFCrzel und Name angeben.");
    else if (seen.has(code.toLowerCase())) issues.push(`K\xFCrzel ${code} gibt es schon.`);
    seen.add(code.toLowerCase());
    const to = /* @__PURE__ */ new Set();
    for (const t of a.transfers) {
      if (!(t.factor > 0 && t.factor <= 5)) issues.push(`${code || "Bereich"}: Faktor \xFCber 0 bis 5 angeben.`);
      if (a.id != null && t.toAreaId === a.id) issues.push(`${code}: Ein Bereich gibt keine Zeit an sich selbst weiter.`);
      if (to.has(t.toAreaId)) issues.push(`${code}: Ziel doppelt.`);
      to.add(t.toAreaId);
    }
  }
  return [...new Set(issues)];
}

var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
function firmness(code, upsPassed) {
  if (code === "X") return { fest: true, prio: 2, kind: "free" };
  if (code === "1" || code === "2") {
    const n = Number(code);
    return upsPassed >= n ? { fest: true, prio: 2, kind: "free", upStage: n } : { fest: false, prio: 1, kind: "up", upStage: n };
  }
  return { fest: false, prio: 0, kind: "none" };
}
function hasUnlock(code) {
  return code === "X" || code === "1" || code === "2";
}
function slotGate(input) {
  var _a;
  if (input.discharged) return { ok: false, why: "left" };
  if (input.banUntil) return { ok: false, why: "ban", until: input.banUntil };
  if (input.pendingApproval) return { ok: false, why: "pending" };
  if (input.opensAt && input.now < input.opensAt) return { ok: false, why: "open", until: input.opensAt };
  if (input.waitHours && input.waitHours > 0) {
    const base = (_a = input.opensAt) != null ? _a : input.publishedAt;
    const until = base ? new Date(base.getTime() + input.waitHours * 36e5) : null;
    if (until && input.now < until) return { ok: false, why: "wait", until, hours: input.waitHours, src: input.waitSrc };
  }
  return { ok: true };
}
class Slotting {
  constructor(input) {
    __publicField(this, "input");
    __publicField(this, "ev");
    __publicField(this, "bySlot", /* @__PURE__ */ new Map());
    __publicField(this, "slotOfMember", /* @__PURE__ */ new Map());
    this.input = input;
    this.ev = evaluateMission(input.groups, input.assignment, input.isBaseRole);
    for (const g of input.groups) g.slots.forEach((s, i) => this.bySlot.set(slotKey(g.key, i), { g, s }));
    for (const [k, m] of Object.entries(input.assignment)) this.slotOfMember.set(m, k);
  }
  slotOf(memberId) {
    var _a;
    return (_a = this.slotOfMember.get(memberId)) != null ? _a : null;
  }
  find(key) {
    var _a;
    return (_a = this.bySlot.get(key)) != null ? _a : null;
  }
  /** Fester Inhaber ist abgemeldet (Nein, Reserve, Urlaub) oder sitzt schon woanders → Slot ist frei */
  fixedHolderAway(s, key) {
    const fix = s.fixedMemberId;
    if (!fix) return true;
    const st = this.input.signupOf(fix);
    if (st === "no" || st === "reserve" || st === "leave") return true;
    const elsewhere = this.slotOfMember.get(fix);
    return !!elsewhere && elsewhere !== key;
  }
  holderFirmness(key) {
    const occ = this.input.assignment[key];
    const ref = this.bySlot.get(key);
    if (occ === void 0 || !ref) return null;
    if (ref.s.fixedMemberId === occ) return { fest: true, prio: 3, kind: "fixed" };
    if (this.input.zeusConfirmed.has(key)) return { fest: true, prio: 3, kind: "zeus" };
    return firmness(this.input.codeOf(occ, ref.s.roleId), this.input.upsPassed);
  }
  state(key) {
    var _a;
    const ref = this.bySlot.get(key);
    if (!ref) return null;
    const { g, s } = ref;
    const occupant = (_a = this.input.assignment[key]) != null ? _a : null;
    const index = Number(key.slice(key.lastIndexOf(":") + 1));
    const condOk = this.ev.open(g.key, index);
    return {
      key,
      slot: s,
      group: g,
      occupant,
      open: occupant !== null || condOk,
      reserved: !!s.fixedMemberId && occupant === null && !this.fixedHolderAway(s, key),
      holder: this.holderFirmness(key),
      conditionLost: occupant !== null && !!s.condition && s.condition.k !== "wb" && !condOk
    };
  }
  /** Freien Slot nehmen (MI-14): offen oder für einen selbst reserviert; „verboten“ sperrt (SR-06) */
  canJoin(memberId, key) {
    const st = this.state(key);
    if (!st) return { ok: false, reason: "Diesen Slot gibt es nicht mehr." };
    if (st.occupant !== null) return { ok: false, reason: "Der Slot ist schon besetzt." };
    const code = this.input.codeOf(memberId, st.slot.roleId);
    if (code === "N") return { ok: false, reason: "Diese Rolle ist f\xFCr dich gesperrt." };
    const mine = st.slot.fixedMemberId === memberId;
    if (st.reserved && !mine) return { ok: false, reason: "Der Slot ist f\xFCr den festen Inhaber reserviert." };
    if (!st.open && !mine) return { ok: false, reason: "Der Slot ist noch gesperrt." };
    return { ok: true, withoutUnlock: !hasUnlock(code) && !mine };
  }
  /**
   * Übernehmen (MI-15, SR-08): nur einen nicht festen Slot, nur mit eigener Freigabe und nur, wenn man
   * zu diesem Zeitpunkt fester säße als der Inhaber.
   */
  canTakeOver(memberId, key) {
    const st = this.state(key);
    if (!st || st.occupant === null) return { ok: false, reason: "Der Slot ist nicht besetzt." };
    if (st.occupant === memberId) return { ok: false, reason: "Das ist schon dein Slot." };
    const h = st.holder;
    if (h.fest) return { ok: false, reason: "Der Slot ist fest vergeben." };
    const mine = firmness(this.input.codeOf(memberId, st.slot.roleId), this.input.upsPassed);
    if (!hasUnlock(this.input.codeOf(memberId, st.slot.roleId)) || mine.prio <= h.prio) return { ok: false, reason: "Deine Freigabe reicht zum \xDCbernehmen nicht." };
    return { ok: true, displaced: st.occupant };
  }
}

const PROMOTION_STATUS_LABEL = {
  faellig: "BEF\xD6RDERUNG F\xC4LLIG",
  ernennung: "ERNENNUNG M\xD6GLICH",
  pruefen: "PR\xDCFEN",
  bald: "AB",
  arbeit: "IN ARBEIT",
  ende: "ENDRANG"
};
function rankLockState(locks, lastPromotionOn, now) {
  var _a;
  let until = 0;
  let noEarly = false;
  for (const l of locks) {
    if (l.revoked) continue;
    if (l.until > now && l.until > until) until = l.until;
    if (l.noEarly && ((_a = l.lastPromotionOn) != null ? _a : "") === (lastPromotionOn != null ? lastPromotionOn : "")) noEarly = true;
  }
  return { until, noEarly };
}
const r1 = (n) => Math.round(n * 10) / 10;
const de = (n) => String(r1(n)).replace(".", ",");
function daysBetween(from, to) {
  return Math.floor((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5);
}
function promotionInfo(input) {
  const { next: nx, hours: h, lock } = input;
  const lockedUntil = lock.until ? input.dayOf(lock.until) : null;
  if (!nx) return { next: null, reqs: [], status: "ende", appointment: false, earliest: null, regular: null, lockedUntil, func: "" };
  const dd = rankDays(nx, input.avgMissionHours);
  const days = input.lastPromotionOn ? daysBetween(input.lastPromotionOn, input.today) : null;
  const reqs = [];
  const R = (short, label, have, need, unit) => {
    reqs.push({
      short: `${short} ${have == null ? "\u2014" : unit === "h" ? de(have) : have}/${String(need).replace(".", ",")}`,
      label,
      met: have != null && have >= need,
      manual: false,
      have,
      need,
      unit,
      ...unit === "d" ? { days: true } : {}
    });
  };
  if (nx.kiHours) R("+KI", "Spielzeit seit letzter Bef\xF6rderung (h)", h.step, nx.kiHours, "h");
  if (nx.kiTotalHours) R("\u03A3KI", "Spielzeit gesamt (h)", h.ki, nx.kiTotalHours, "h");
  if (nx.leadHours) R("Fhr", "F\xFChrung allgemein (h)", h.lead, nx.leadHours, "h");
  if (nx.platoonLeadHours) R("ZgF", "Zugf\xFChrung (h)", h.platoonLead, nx.platoonLeadHours, "h");
  if (nx.missionSupportHours) R("MSupp", "Missionsunterst\xFCtzung (h)", h.missionSupport, nx.missionSupportHours, "h");
  const dMin = dd ? lock.noEarly && dd.reg != null ? dd.reg : dd.min : null;
  if (dMin) R("T", lock.noEarly ? "Tage seit letzter Bef\xF6rderung (Sanktion: nur regul\xE4re Zeit)" : "Tage seit letzter Bef\xF6rderung", days, dMin, "d");
  if (lockedUntil) reqs.push({ short: `\u{1F512} bis ${fmtDay$1(lockedUntil)}`, label: `Rangsperre (Sanktion) bis ${fmtDay$1(lockedUntil)}`, met: false, manual: false });
  const manual = nx.extraRequirement && !/^\d+h /.test(nx.extraRequirement) ? nx.extraRequirement : "";
  if (manual) reqs.push({ short: `\u270E ${manual}`, label: `Zus\xE4tzlich pr\xFCfen: ${manual}`, met: false, manual: true });
  const meas = reqs.filter((q) => !q.manual);
  const allMet = meas.every((q) => q.met);
  const onlyDays = !allMet && meas.every((q) => q.met || q.days);
  const status = allMet ? nx.appointment ? "ernennung" : manual ? "pruefen" : "faellig" : onlyDays ? "bald" : "arbeit";
  const lp = input.lastPromotionOn;
  let earliest = null;
  if (lp && dd && dMin != null) {
    earliest = addDays(lp, dMin);
    if (lockedUntil && lockedUntil > earliest) earliest = lockedUntil;
  } else if (lockedUntil) earliest = lockedUntil;
  const regular = lp && dd && dd.reg != null ? addDays(lp, dd.reg) : null;
  return { next: nx.name, reqs, status, appointment: nx.appointment, earliest, regular, lockedUntil, func: nx.func };
}
function fmtDay$1(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
function promotionChip(info) {
  if (info.status === "bald") return info.earliest ? `AB ${fmtDay$1(info.earliest)}` : "BALD";
  return PROMOTION_STATUS_LABEL[info.status];
}
function promotionKindError(kind, input) {
  if (input.sameRank) return "Die Person hat diesen Rang bereits.";
  if (kind !== "regular" && !input.reason.trim()) return kind === "demotion" ? "Bitte eine Begr\xFCndung f\xFCr die Degradierung angeben." : "Bitte eine Begr\xFCndung f\xFCr die au\xDFerordentliche Bef\xF6rderung angeben.";
  if (input.fromKey != null) {
    if (kind === "demotion" && input.toKey > input.fromKey) return "Eine Degradierung geht nur auf einen niedrigeren Rang.";
    if (kind !== "demotion" && input.toKey < input.fromKey) return "F\xFCr einen niedrigeren Rang bitte \u201EDegradierung\u201C w\xE4hlen.";
  }
  return null;
}
function promotionRecordText(kind, input) {
  var _a;
  const label = (_a = input.label) != null ? _a : kind === "demotion" ? "Degradierung" : kind === "extraordinary" ? "Au\xDFerordentliche Bef\xF6rderung" : "Bef\xF6rderung";
  return `${label}: ${input.from} \u2192 ${input.to}${input.reason ? ` \u2013 ${input.reason}` : ""}${input.by ? ` \xB7 durch ${input.by}` : ""}`;
}
function promotionEventType(type) {
  return type === "main_event" || type === "drill";
}
function careerReadiness(input) {
  var _a;
  if (input.current.fixed) return [];
  const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
  const cur = (_a = input.current.sort) != null ? _a : -1;
  return input.rules.filter((r) => {
    var _a2, _b, _c, _d, _e, _f, _g, _h;
    if (r.careerId === input.current.careerId || r.sort <= cur) return false;
    const any = r.minRankKey != null || ((_a2 = r.operationHours) != null ? _a2 : 0) > 0 || ((_b = r.trainingHours) != null ? _b : 0) > 0 || ((_c = r.serviceDays) != null ? _c : 0) > 0;
    if (!any) return false;
    if (r.minRankKey != null && input.rankKey < r.minRankKey) return false;
    if (((_d = r.operationHours) != null ? _d : 0) > 0 && (r.operationAreaId == null ? sum(input.operation) : (_e = input.operation.get(r.operationAreaId)) != null ? _e : 0) < r.operationHours) return false;
    if (((_f = r.trainingHours) != null ? _f : 0) > 0 && (r.trainingAreaId == null ? sum(input.training) : (_g = input.training.get(r.trainingAreaId)) != null ? _g : 0) < r.trainingHours) return false;
    if (((_h = r.serviceDays) != null ? _h : 0) > 0 && input.serviceDays < r.serviceDays) return false;
    return true;
  }).map((r) => r.careerId);
}

const DAY$1 = 864e5;
const DEFAULT_SANCTION_RULES = {
  stages: [{ n: 1, hours: 2, days: 30 }, { n: 2, hours: 12, days: 30 }, { n: 3, hours: 24, days: 30 }],
  roleStages: [{ n: 2, block: true, blockDays: 30, down: true, downDays: 30, downMode: "step", scope: "role" }]
};
const DEFAULT_MATRIX_CONFIG = { points: [1, 2, 3], limit: 5, decayDays: 365, stageDays: 365, escalation: 2 };
const DEFAULT_ABSENCE_ALERT = { streak: 3, count: 5, months: 6, types: ["main_event", "off_duty"] };
const num = (v, d, min = 0, max = 1e5) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};
function roleStageOf(v, n) {
  const r = v && typeof v === "object" ? v : {};
  const d = DEFAULT_SANCTION_RULES.roleStages[0];
  return {
    n: num(r.n, n, 1, 99),
    block: typeof r.block === "boolean" ? r.block : d.block,
    blockDays: num(r.blockDays, d.blockDays, 0, 3650),
    down: typeof r.down === "boolean" ? r.down : d.down,
    downDays: num(r.downDays, d.downDays, 0, 3650),
    downMode: r.downMode === "revoke" ? "revoke" : "step",
    scope: r.scope === "area" ? "area" : "role"
  };
}
function sanctionRulesOf(v) {
  const o = v && typeof v === "object" ? v : {};
  const d = DEFAULT_SANCTION_RULES;
  const stages = Array.isArray(o.stages) ? o.stages.map((x) => ({ n: num(x == null ? void 0 : x.n, 1, 1, 99), hours: num(x == null ? void 0 : x.hours, 0, 0, 999), days: num(x == null ? void 0 : x.days, 30, 0, 3650) })) : d.stages;
  const roleStages = Array.isArray(o.roleStages) ? o.roleStages.map((x) => roleStageOf(x, 2)) : o.role && typeof o.role === "object" ? [roleStageOf({ ...o.role, n: 2 }, 2)] : d.roleStages.map((x) => ({ ...x }));
  return {
    stages: stages.sort((a, b) => a.n - b.n),
    roleStages: roleStages.sort((a, b) => a.n - b.n)
  };
}
function matrixConfigOf(v) {
  const o = v && typeof v === "object" ? v : {};
  const d = DEFAULT_MATRIX_CONFIG;
  const p = Array.isArray(o.points) ? o.points : d.points;
  return {
    points: [num(p[0], 1, 0, 99), num(p[1], 2, 0, 99), num(p[2], 3, 0, 99)],
    limit: num(o.limit, d.limit, 1, 999),
    decayDays: num(o.decayDays, d.decayDays, 1, 3650),
    stageDays: num(o.stageDays, d.stageDays, 1, 3650),
    escalation: num(o.escalation, d.escalation, 1, 99)
  };
}
function absenceAlertOf(v) {
  const o = v && typeof v === "object" ? v : {};
  const d = DEFAULT_ABSENCE_ALERT;
  const all = ["main_event", "off_duty", "drill", "training"];
  return {
    streak: num(o.streak, d.streak, 0, 99),
    count: num(o.count, d.count, 0, 99),
    months: num(o.months, d.months, 1, 60),
    types: Array.isArray(o.types) ? o.types.filter((t) => all.includes(t)) : d.types
  };
}
function stageFor(list, n) {
  let best = null;
  for (const x of [...list].sort((a, b) => a.n - b.n)) if (x.n <= n) best = x;
  return best;
}
function sanctionStage(rules, n) {
  return stageFor(rules.stages, n);
}
function roleSanctionStage(rules, n) {
  return stageFor(rules.roleStages, n);
}
function firstRoleStageN(rules) {
  var _a;
  return (_a = rules.roleStages.filter((x) => x.block || x.down).map((x) => x.n).sort((a, b) => a - b)[0]) != null ? _a : null;
}
function durationEnd(at, d, missionStarts) {
  if (!d) return at;
  if (d.days) return at + d.days * DAY$1;
  const n = d.events || 1;
  const list = missionStarts.filter((t) => t > at).sort((a, b) => a - b);
  return list.length >= n ? list[n - 1] + 6e4 : Infinity;
}
const fmtDate = (ms) => {
  const d = new Date(ms);
  const p = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  return p;
};
function sanctionWindows(input) {
  var _a, _b, _c;
  const R = input.rules;
  const resets = [...input.resets].sort((a, b) => a.at - b.at);
  const abs = [...input.absences].sort((a, b) => a.at - b.at);
  const seg = (ts) => resets.filter((r) => r.at <= ts).length;
  const endOf = (s0, e0) => {
    let e = e0;
    for (const r of resets) if (r.lift && r.at > s0 && r.at < e) e = r.at;
    return e;
  };
  const out = [];
  const cnt = /* @__PURE__ */ new Map();
  const rcnt = /* @__PURE__ */ new Map();
  for (const x of abs) {
    const k = seg(x.at);
    const n = ((_a = cnt.get(k)) != null ? _a : 0) + 1;
    cnt.set(k, n);
    const stg = sanctionStage(R, n);
    if (stg && stg.hours > 0) out.push({ kind: "wait", hours: stg.hours, s: x.at, e: endOf(x.at, x.at + stg.days * DAY$1), src: `${n}\xD7 unentschuldigt (zuletzt ${x.title}, ${x.date})` });
    if (x.roleId == null) continue;
    const kk = `${k}|${x.roleId}`;
    const rn = ((_b = rcnt.get(kk)) != null ? _b : 0) + 1;
    rcnt.set(kk, rn);
    const rs = roleSanctionStage(R, rn);
    if (!rs || !rs.block && !rs.down) continue;
    const area = rs.scope === "area" ? input.areaRoles(x.roleId) : null;
    const roleIds = area ? area.ids : [x.roleId];
    const label = area ? `Bereich ${area.label}` : x.roleName;
    const why = `${rn}\xD7 unentschuldigt als ${x.roleName} (zuletzt ${x.title})`;
    if (rs.block) out.push({ kind: "block", roleIds, label, s: x.at, e: endOf(x.at, x.at + rs.blockDays * DAY$1), src: why });
    if (rs.down) out.push({ kind: "down", mode: rs.downMode, roleIds, label, s: x.at, e: endOf(x.at, x.at + rs.downDays * DAY$1), src: why });
  }
  for (const m of input.manual) {
    if (m.revoked) continue;
    const why = `Sanktion vom ${fmtDate(m.at)}: ${m.why}`;
    const base = { src: why, manualId: m.id };
    if (m.wait) out.push({ kind: "wait", hours: m.wait.hours, s: m.at, e: endOf(m.at, m.at + m.wait.days * DAY$1), ...base });
    if (m.block) out.push({ kind: "block", roleIds: m.block.roleIds, label: m.block.label, s: m.at, e: endOf(m.at, m.at + m.block.days * DAY$1), ...base });
    if (m.ban) out.push({ kind: "ban", s: m.at, e: endOf(m.at, durationEnd(m.at, m.ban, input.missionStarts)), ...base });
    if (m.noup) out.push({ kind: "noup", s: m.at, e: endOf(m.at, durationEnd(m.at, m.noup, input.missionStarts)), ...base });
    if (m.down) out.push({ kind: "down", mode: m.down.mode, roleIds: m.down.roleIds, label: m.down.label, s: m.at, e: endOf(m.at, m.at + m.down.days * DAY$1), ...base });
  }
  const cur = resets.length;
  const roleCounts = /* @__PURE__ */ new Map();
  for (const [kk, n] of rcnt) {
    const [k, role] = kk.split("|");
    if (Number(k) === cur) roleCounts.set(Number(role), n);
  }
  return { list: out, count: (_c = cnt.get(cur)) != null ? _c : 0, total: abs.length, roleCounts };
}
function sanctionAt(list, t) {
  var _a, _b, _c, _d;
  const r = { waitHours: 0, waitSrc: "", block: /* @__PURE__ */ new Map(), down: /* @__PURE__ */ new Map(), ban: null, noup: null };
  for (const w of list) {
    if (!(w.s <= t && t < w.e)) continue;
    if (w.kind === "wait" && ((_a = w.hours) != null ? _a : 0) > r.waitHours) {
      r.waitHours = (_b = w.hours) != null ? _b : 0;
      r.waitSrc = w.src;
    }
    if (w.kind === "ban") r.ban = w;
    if (w.kind === "noup") r.noup = w;
    if (w.kind === "block") for (const id of (_c = w.roleIds) != null ? _c : []) r.block.set(id, w);
    if (w.kind === "down") {
      for (const id of (_d = w.roleIds) != null ? _d : []) if (!r.down.has(id) || w.mode === "revoke") r.down.set(id, w);
    }
  }
  return r;
}
function downCode(code, mode) {
  var _a;
  if (code === "N") return "N";
  if (mode === "revoke") return "-";
  return (_a = { X: "1", 1: "2", 2: "-" }[code]) != null ? _a : code;
}
function sanctionedUnlock(code, roleId, at) {
  var _a;
  if (code === "N") return code;
  if (at.block.has(roleId)) return "N";
  let c = code;
  const d = at.down.get(roleId);
  if (d) c = downCode(c, (_a = d.mode) != null ? _a : "step");
  if (at.noup && (c === "1" || c === "2")) c = "-";
  return c;
}
function nextStageText(rules, count) {
  const n = sanctionStage(rules, count + 1);
  return n && n.hours > 0 ? `Beim n\xE4chsten Fehlen: +${String(n.hours).replace(".", ",")} h Wartezeit f\xFCr ${n.days} Tage` : "Beim n\xE4chsten Fehlen: keine Wartezeit";
}
function roleStageEffectText(st) {
  const ef = [];
  if (st.block) ef.push(`Rollensperre ${st.blockDays} Tage`);
  if (st.down) ef.push(`${st.downMode === "revoke" ? "Freigabe entzogen" : "Herabstufung um eine Stufe"} ${st.downDays} Tage`);
  if (!ef.length) return "keine Wirkung";
  return `${ef.join(", ")}${st.scope === "area" ? " (ganzer Bereich)" : ""}`;
}
function nextRoleStageText(rules, count) {
  const st = roleSanctionStage(rules, count + 1);
  return `Beim n\xE4chsten Fehlen in dieser Rolle: ${st ? roleStageEffectText(st) : "keine Wirkung"}`;
}
function stagePoints(cfg, stage) {
  var _a;
  return (_a = cfg.points[stage - 1]) != null ? _a : 0;
}
function offenseDecay(records, cfg, t) {
  var _a;
  const Y = cfg.decayDays * DAY$1;
  const R = records.filter((r) => !r.revoked && r.at <= t).sort((a, b) => a.at - b.at || a.id - b.id);
  const out = { remaining: /* @__PURE__ */ new Map(), goneAt: /* @__PURE__ */ new Map(), total: 0, next: 0 };
  for (const r of R) out.remaining.set(r.id, stagePoints(cfg, r.stage));
  const q = [];
  let i = 0;
  let clock = 0;
  const addUntil = (T) => {
    var _a2;
    while (i < R.length && R[i].at <= T) {
      if (((_a2 = out.remaining.get(R[i].id)) != null ? _a2 : 0) > 0) q.push(R[i]);
      i++;
    }
  };
  for (let g = 0; g < 5e3; g++) {
    if (!q.length) {
      if (i >= R.length) break;
      clock = R[i].at;
      addUntil(clock);
      if (!q.length) continue;
    }
    const tick = clock + Y;
    if (tick > t) {
      addUntil(t);
      break;
    }
    addUntil(tick);
    const r0 = q[0];
    const left = ((_a = out.remaining.get(r0.id)) != null ? _a : 0) - 1;
    out.remaining.set(r0.id, left);
    if (left <= 0) {
      out.goneAt.set(r0.id, tick);
      q.shift();
    }
    clock = tick;
  }
  out.total = [...out.remaining.values()].reduce((a, b) => a + b, 0);
  out.next = q.length ? clock + Y : 0;
  return out;
}
function offenseStage(records, offenseId, cfg, at) {
  const Y = cfg.stageDays * DAY$1;
  const L = records.filter((r) => !r.revoked && r.at <= at && r.offenseId === offenseId).sort((a, b) => a.at - b.at || a.id - b.id);
  let lvl = 0;
  let k = 0;
  let last = 0;
  for (const r of L) {
    if (last) {
      const dr = Math.floor((r.at - last) / Y);
      if (dr > 0) {
        lvl = Math.max(0, lvl - dr);
        k = 0;
      }
    }
    if (r.stage === lvl) k++;
    else {
      lvl = r.stage;
      k = 1;
    }
    last = r.at;
  }
  if (last) {
    const d2 = Math.floor((at - last) / Y);
    if (d2 > 0) {
      lvl = Math.max(0, lvl - d2);
      k = 0;
    }
  }
  let s0 = Math.max(1, lvl);
  if (lvl >= 1 && k >= cfg.escalation) s0 = Math.min(3, lvl + 1);
  return s0;
}
function sanctionLevelOf(perms, missionZeus = false) {
  let lv = 0;
  for (const l of SANCTION_LEVELS) if (perms.includes(l.permission) && l.level > lv) lv = l.level;
  if (missionZeus && lv < 2) lv = 2;
  return lv;
}
const PENALTY_EFFECTS = [
  { key: "none", text: "nur Akteneintrag" },
  { key: "hE", text: "zieht Einsatzzeit ab" },
  { key: "hA", text: "zieht Ausbildungszeit ab" },
  { key: "degrade", text: "setzt einen niedrigeren Rang" },
  { key: "ban", text: "keine Anmeldung zu Missionen (Tage oder Events)" },
  { key: "noup", text: "Freigaben \u201Eab 1st/2nd UP\u201C gelten als nicht freigeschaltet" },
  { key: "expel", text: "Entlassung" },
  { key: "rlock", text: "Rangsperre bis Datum" },
  { key: "roles", text: "sperrt einzelne Rollen" },
  { key: "ingame", text: "nur im Spiel (Zeus)" }
];
function isPenaltyEffect(v) {
  return PENALTY_EFFECTS.some((p) => p.key === v);
}
function penaltyText(p, names) {
  var _a;
  let t = `${p.code} ${names.penalty(p.code)}`;
  if (p.hours != null) t += `: ${String(Math.round(p.hours * 100) / 100).replace(".", ",")} h${p.areaId != null ? ` ${names.area(p.areaId)}` : ""}`;
  if (p.weeks) t += `: ${p.weeks} Wochen`;
  if (p.noEarly) t += ", keine vorzeitige Bef\xF6rderung bis zur n\xE4chsten Bef\xF6rderung";
  if (p.days) t += `: ${p.days} Tage`;
  if (p.events) t += `: ${p.events} ${p.events === 1 ? "Event" : "Events"}`;
  if ((_a = p.roleIds) == null ? void 0 : _a.length) t += ` (${p.roleIds.map(names.role).join(", ")})`;
  if (p.rankId != null) t += ` \u2192 ${names.rank(p.rankId)}`;
  return t;
}
function offenseMessage(input) {
  const p = input.penalties;
  return `Hallo ${input.name},

hiermit m\xF6chte ich dir mitteilen, dass du ${input.onlyWarning || !p.length ? "eine Verwarnung" : "eine Sanktion"} erhalten hast.
Vergehen: ${input.offense} (Stufe ${input.stage})${input.missionTitle ? ` \u2013 ${input.missionTitle}` : ""}.${input.reason ? `
${input.reason}` : ""}

${p.length ? `Konkret: ${p.join("; ")}.` : "Eine direkte Sanktion (au\xDFer dieser Verwarnung) ist nicht vorgesehen."}

Bei R\xFCckfragen stehe ich dir zur Verf\xFCgung.

Horrido \u2013 Joho!

${input.by.rank ? `${input.by.rank} ` : ""}${input.by.callsign}${input.by.post ? ` \u2013 *${input.by.post} EuDef*` : ""}`;
}
function autoPenaltyParams(auto, input) {
  return auto.map((q) => {
    var _a;
    const p = { code: q.code };
    if (q.frac != null) {
      p.hours = Math.round(input.durationHours * q.frac * 100) / 100;
      p.areaId = q.code === "E2" ? (_a = input.trainingAreaId) != null ? _a : input.mainAreaId : input.mainAreaId;
    }
    if (q.weeks) p.weeks = q.weeks;
    if (q.days) p.days = q.days;
    return p;
  });
}
function absenceAlert(name, events, cfg, now) {
  var _a;
  const from = new Date(now);
  from.setUTCMonth(from.getUTCMonth() - cfg.months);
  const tl = events.filter((e) => cfg.types.includes(e.type)).sort((a, b) => a.at - b.at);
  const isU = (e) => e.state === "unexcused";
  let streak = 0;
  for (let j = tl.length - 1; j >= 0 && isU(tl[j]); j--) streak++;
  const recent = tl.filter((e) => isU(e) && e.at >= from.getTime());
  const msgs = [];
  if (cfg.streak > 0 && streak >= cfg.streak) msgs.push(`${name} hat an ${streak} ${streak === 1 ? "Event" : "Events"} in Folge unentschuldigt gefehlt \u2013 pr\xFCfe die Sanktionen.`);
  if (cfg.count > 0 && recent.length >= cfg.count) msgs.push(`${name} hat an ${recent.length} ${recent.length === 1 ? "Event" : "Events"} in den letzten ${cfg.months} Monaten unentschuldigt gefehlt \u2013 pr\xFCfe die Sanktionen.`);
  if (!msgs.length) return null;
  const lastU = tl.filter(isU).pop();
  return { msgs, signature: `${(_a = lastU == null ? void 0 : lastU.operationId) != null ? _a : ""}|${streak}|${recent.length}`, last: lastU ? `${lastU.title} (${lastU.date})` : "" };
}

async function participationsOf(db, memberIds) {
  if (!memberIds.length) return [];
  const rows = await db.select({
    memberId: participation.memberId,
    operationId: operation.id,
    title: operation.title,
    date: operation.date,
    type: operation.type,
    role: participation.roleName,
    areaId: participation.areaId,
    credit: sql`COALESCE(${participation.creditHours}, ${operation.creditHours})`.mapWith(Number),
    required: aar.feedbackRequired,
    hasAar: aar.id,
    fb: missionFeedback.id
  }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).leftJoin(aar, eq(aar.operationId, operation.id)).leftJoin(missionFeedback, and(eq(missionFeedback.aarId, aar.id), eq(missionFeedback.memberId, participation.memberId))).where(inArray(participation.memberId, memberIds));
  return rows.map((r) => ({ ...r, memberId: r.memberId, held: hoursHeld({ feedbackRequired: !!r.required, submitted: r.fb != null, credit: r.credit }) }));
}
async function trainingsOf(db, memberIds) {
  if (!memberIds.length) return [];
  return db.select({
    memberId: trainingCredit.memberId,
    id: trainingBooking.id,
    title: trainingBooking.title,
    kind: trainingBooking.kind,
    areaId: trainingBooking.areaId,
    hours: trainingBooking.hours,
    by: trainingBooking.trainerName,
    date: trainingBooking.date,
    operationId: trainingBooking.operationId
  }).from(trainingCredit).innerJoin(trainingBooking, eq(trainingBooking.id, trainingCredit.bookingId)).where(inArray(trainingCredit.memberId, memberIds));
}
async function accountsOf(db, memberIds) {
  const master = await loadMaster(db);
  const [parts, trains, legacy, specials] = await Promise.all([
    participationsOf(db, memberIds),
    trainingsOf(db, memberIds),
    memberIds.length ? db.select().from(legacyHours).where(inArray(legacyHours.memberId, memberIds)) : [],
    memberIds.length ? db.select().from(specialTime).where(inArray(specialTime.memberId, memberIds)) : []
  ]);
  const out = /* @__PURE__ */ new Map();
  for (const id of memberIds) {
    out.set(id, hoursAccount({
      areas: master.areas,
      legacy: legacy.filter((l) => l.memberId === id).map((l) => ({ areaId: l.areaId, hours: l.hours })),
      participations: parts.filter((p) => p.memberId === id).map((p) => ({ areaId: p.areaId, credit: p.credit, held: p.held })),
      specials: specials.filter((x) => x.memberId === id).map((x) => ({ kind: x.kind, areaId: x.areaId, hours: x.hours })),
      trainings: trains.filter((t) => t.memberId === id).map((t) => ({ areaId: t.areaId, hours: t.hours }))
    }));
  }
  return { master, accounts: out };
}
async function memberHours(db, memberId, opts = {}) {
  var _a;
  const master = await loadMaster(db);
  const [parts, trains, legacy, specials] = await Promise.all([
    participationsOf(db, [memberId]),
    trainingsOf(db, [memberId]),
    db.select().from(legacyHours).where(eq(legacyHours.memberId, memberId)),
    db.select({ id: specialTime.id, at: specialTime.at, kind: specialTime.kind, areaId: specialTime.areaId, hours: specialTime.hours, reason: specialTime.reason, by: member.callsign }).from(specialTime).leftJoin(member, eq(member.id, specialTime.byId)).where(eq(specialTime.memberId, memberId)).orderBy(asc(specialTime.at))
  ]);
  const acc = hoursAccount({
    areas: master.areas,
    legacy: legacy.map((l) => ({ areaId: l.areaId, hours: l.hours })),
    participations: parts.map((p) => ({ areaId: p.areaId, credit: p.credit, held: p.held })),
    specials: specials.map((x) => ({ kind: x.kind, areaId: x.areaId, hours: x.hours })),
    trainings: trains.map((t) => ({ areaId: t.areaId, hours: t.hours }))
  });
  const areas = master.areas.map((a) => {
    var _a2, _b, _c, _d;
    const h = (_a2 = acc.get(a.id)) != null ? _a2 : { operation: 0, training: 0, held: 0 };
    const mine = parts.filter((p) => p.areaId === a.id);
    const roles = [...new Set(mine.map((p) => p.role))].map((role) => {
      const list = mine.filter((p) => p.role === role).sort((x, y) => y.date.localeCompare(x.date));
      return {
        role,
        count: list.length,
        hours: Math.round(list.reduce((x, p) => x + p.credit, 0) * 100) / 100,
        missions: list.map((p) => ({ operationId: p.operationId, date: p.date, title: p.title, hours: p.credit, held: p.held }))
      };
    }).sort((x, y) => y.count - x.count || x.role.localeCompare(y.role, "de"));
    const trs = trains.filter((t) => t.areaId === a.id).map((t) => ({ id: t.id, title: t.title, kind: t.kind, by: t.by, hours: t.hours, operationId: t.operationId }));
    for (const x of specials.filter((y) => y.kind === "training" && y.areaId === a.id)) trs.push({ id: -x.id, title: x.reason, kind: "special", by: (_b = x.by) != null ? _b : "", hours: x.hours, operationId: null });
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      color: a.color,
      operation: h.operation,
      training: h.training,
      held: h.held,
      legacy: (_d = (_c = legacy.find((l) => l.areaId === a.id)) == null ? void 0 : _c.hours) != null ? _d : 0,
      missions: mine.length,
      roles,
      trainings: trs
    };
  });
  const visitedMap = /* @__PURE__ */ new Map();
  for (const t of trains.filter((x) => x.kind === "training")) {
    const key = t.operationId != null ? `op:${t.operationId}` : `t:${t.title}|${(_a = t.date) != null ? _a : ""}|${t.by}`;
    const v = visitedMap.get(key);
    if (!v) visitedMap.set(key, { title: t.title, areaIds: [t.areaId], by: t.by });
    else if (!v.areaIds.includes(t.areaId)) v.areaIds.push(t.areaId);
  }
  const visited = [...visitedMap.values()];
  return {
    areas,
    totals: {
      /* Ohne Weitergabe gezählt: jede Stunde einmal (die Bereichssummen enthalten weitergegebene Stunden mehrfach) */
      operation: Math.round((legacy.reduce((x, l) => x + l.hours, 0) + parts.filter((p) => !p.held).reduce((x, p) => x + p.credit, 0) + specials.filter((x) => x.kind === "operation").reduce((x, y) => x + y.hours, 0)) * 100) / 100,
      training: Math.round(areas.reduce((x, a) => x + a.training, 0) * 100) / 100,
      held: Math.round(parts.filter((p) => p.held).reduce((x, p) => x + p.credit, 0) * 100) / 100,
      operations: parts.length,
      trainings: visited.length
    },
    held: parts.filter((p) => p.held).map((p) => ({ operationId: p.operationId, title: p.title, hours: p.credit })),
    visited: visited.map((t) => ({ title: t.title, area: t.areaIds.map((id) => {
      var _a2, _b;
      return (_b = (_a2 = master.areas.find((a) => a.id === id)) == null ? void 0 : _a2.name) != null ? _b : "";
    }).filter(Boolean).join(", "), by: t.by })),
    specials: specials.map((x) => {
      var _a2, _b, _c;
      return { id: x.id, at: x.at, kind: x.kind, area: (_b = (_a2 = master.areas.find((a) => a.id === x.areaId)) == null ? void 0 : _a2.code) != null ? _b : "", hours: x.hours, reason: x.reason, by: opts.seeSpecialBy === false ? "" : (_c = x.by) != null ? _c : "" };
    })
  };
}
async function addSpecialTime(db, actor, memberId, input) {
  const reason = input.reason.trim();
  if (!reason) throw new ServiceError("Bitte einen Grund angeben.", 400);
  if (!input.hours || !Number.isFinite(input.hours) || Math.abs(input.hours) > 9999) throw new ServiceError("Bitte Stunden angeben, z. B. +4 oder -2,5.", 400);
  const [a] = await db.select({ id: area.id, code: area.code }).from(area).where(eq(area.id, input.areaId));
  if (!a) throw new ServiceError("Unbekannter Bereich.", 400);
  const [m] = await db.select({ id: member.id }).from(member).where(eq(member.id, memberId));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const hours = Math.round(input.hours * 100) / 100;
  await db.insert(specialTime).values({ memberId, kind: input.kind, areaId: a.id, hours, reason: reason.slice(0, 512), byId: actor.id });
  await db.insert(recordEntry).values({ memberId, date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), kind: "KORREKTUR", text: `Besondere Zeit (${input.kind === "operation" ? "Einsatzzeit" : "Ausbildungszeit"}) ${a.code}: ${hours > 0 ? "+" : ""}${fmtHours(hours)} \u2013 ${reason.slice(0, 400)}`, byId: actor.id, byName: actor.callsign });
  await db.insert(auditLog).values({ actorId: actor.id, action: "member.hours.special", entity: "member", entityId: String(memberId), data: { kind: input.kind, area: a.code, hours, reason } });
  return { text: `${hours > 0 ? "+" : ""}${fmtHours(hours)} ${input.kind === "operation" ? "Einsatzzeit" : "Ausbildungszeit"} ${a.code}` };
}
async function setPromotionDate(db, actor, memberId, day) {
  if (!parseIsoDate(day)) throw new ServiceError("Bitte ein g\xFCltiges Datum angeben.", 400);
  const [m] = await db.select({ old: member.lastPromotionOn }).from(member).where(eq(member.id, memberId));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  await db.update(member).set({ lastPromotionOn: day }).where(eq(member.id, memberId));
  await db.insert(auditLog).values({ actorId: actor.id, action: "member.promotion_date", entity: "member", entityId: String(memberId), data: { from: m.old, to: day } });
}
async function areasAdmin(db) {
  const master = await loadMaster(db);
  const [roleUse, slotUse, partUse, legacyUse, trainUse, specialUse] = await Promise.all([
    db.select({ id: role.areaId, n: sql`count(*)`.mapWith(Number) }).from(role).groupBy(role.areaId),
    db.select({ id: slot.areaId, n: sql`count(*)`.mapWith(Number) }).from(slot).groupBy(slot.areaId),
    db.select({ id: participation.areaId, n: sql`count(distinct ${participation.memberId})`.mapWith(Number) }).from(participation).groupBy(participation.areaId),
    db.select({ id: legacyHours.areaId, n: sql`count(*)`.mapWith(Number) }).from(legacyHours).groupBy(legacyHours.areaId),
    db.select({ id: trainingBooking.areaId, n: sql`count(*)`.mapWith(Number) }).from(trainingBooking).groupBy(trainingBooking.areaId),
    db.select({ id: specialTime.areaId, n: sql`count(*)`.mapWith(Number) }).from(specialTime).groupBy(specialTime.areaId)
  ]);
  const n = (list, id) => {
    var _a, _b;
    return (_b = (_a = list.find((x) => x.id === id)) == null ? void 0 : _a.n) != null ? _b : 0;
  };
  return {
    trainerFactor: await trainerFactor(db),
    areas: master.areas.map((a) => {
      const roles = n(roleUse, a.id);
      const slots = n(slotUse, a.id);
      const members = n(partUse, a.id);
      const other = n(legacyUse, a.id) + n(trainUse, a.id) + n(specialUse, a.id);
      const asTarget = master.areas.filter((b) => b.id !== a.id && b.transfers.some((t) => t.toAreaId === a.id)).length;
      const parts = [
        roles ? `${roles} ${roles === 1 ? "Rolle" : "Rollen"}` : "",
        slots ? `${slots} Slots` : "",
        members ? `${members} Mitgl. mit Eins\xE4tzen` : "",
        other ? `${other} Buchungen` : "",
        asTarget ? `Ziel von ${asTarget} ${asTarget === 1 ? "Regel" : "Regeln"}` : ""
      ].filter(Boolean);
      return { id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers, usage: parts.join(" \xB7 ") || "ungenutzt", free: !parts.length };
    })
  };
}
async function saveAreas(db, actor, input) {
  const issues = areaIssues(input.areas);
  if (issues.length) throw new ServiceError(issues.join(" "), 400);
  if (!(input.trainerFactor >= 0 && input.trainerFactor <= 2)) throw new ServiceError("Bitte einen Ausbilder-Faktor zwischen 0 und 2 angeben, z. B. 0,5.", 400);
  return db.transaction(async (tx) => {
    var _a;
    const cur = await areasAdmin(tx);
    const removed = [...new Set((_a = input.removed) != null ? _a : [])].filter((id) => !input.areas.some((a) => a.id === id));
    for (const id of removed) {
      const a = cur.areas.find((x) => x.id === id);
      if (!a) continue;
      if (!a.free) throw new ServiceError(`Bereich ${a.code} ist in Benutzung (${a.usage}) und kann nicht gel\xF6scht werden.`, 409);
    }
    if (removed.length) await tx.delete(area).where(inArray(area.id, removed));
    const idOf = /* @__PURE__ */ new Map();
    for (const [i, a] of input.areas.entries()) {
      const values = { code: a.code.trim().slice(0, 16), name: a.name.trim().slice(0, 64), color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : "#9AA3B2", sort: i };
      if (a.id != null) {
        if (!cur.areas.some((x) => x.id === a.id)) throw new ServiceError("Unbekannter Bereich.", 400);
        await tx.update(area).set(values).where(eq(area.id, a.id));
        idOf.set(a.id, a.id);
      } else {
        const [res] = await tx.insert(area).values(values);
        idOf.set(-(i + 1), res.insertId);
      }
    }
    const named = [...idOf.values()];
    if (named.length) await tx.delete(areaTransfer).where(inArray(areaTransfer.fromAreaId, named));
    const rows = input.areas.flatMap((a, i) => {
      var _a2;
      const from = (_a2 = a.id) != null ? _a2 : idOf.get(-(i + 1));
      return a.transfers.map((t) => ({ fromAreaId: from, toAreaId: t.toAreaId < 0 ? idOf.get(t.toAreaId) : t.toAreaId, factor: Math.round(t.factor * 1e3) / 1e3 }));
    }).filter((r) => r.toAreaId && r.toAreaId !== r.fromAreaId);
    if (rows.length) await tx.insert(areaTransfer).values(rows);
    const f = trainerFactorOf(input.trainerFactor);
    await tx.insert(setting).values({ key: "trainerFactor", value: f, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: f, updatedById: actor.id } });
    await tx.insert(auditLog).values({ actorId: actor.id, action: "areas.save", entity: "area", data: { areas: input.areas.length, trainerFactor: f } });
  });
}

async function missionAverage(db) {
  const rows = await db.select({ type: operation.type, durationHours: operation.durationHours, offDutyCounted: operation.offDutyCounted }).from(operation);
  return missionStats(rows.map((r) => ({ type: r.type, durationHours: r.durationHours == null ? null : Number(r.durationHours), offDutyCounted: r.offDutyCounted })));
}
function promotionAreas(areas) {
  const by = (code, idx) => {
    var _a, _b, _c, _d;
    return (_d = (_c = (_a = areas.find((a) => a.code.toLowerCase() === code.toLowerCase())) == null ? void 0 : _a.id) != null ? _c : (_b = areas[idx]) == null ? void 0 : _b.id) != null ? _d : null;
  };
  return { ki: by("KI", 0), lead: by("Fhr", 2), platoonLead: by("ZgF", 3), missionSupport: by("MSupp", 8) };
}
async function rankRows(db) {
  const rows = await db.select().from(rank);
  return new Map(rows.map((r) => [r.id, r]));
}
function nextRankRow(r) {
  if (!r) return null;
  return {
    name: r.name,
    kiHours: Number(r.kiHours),
    kiTotalHours: Number(r.kiTotalHours),
    leadHours: Number(r.leadHours),
    platoonLeadHours: Number(r.platoonLeadHours),
    missionSupportHours: Number(r.missionSupportHours),
    minTimeFactor: r.minTimeFactor == null ? null : Number(r.minTimeFactor),
    fixedMinDays: r.fixedMinDays,
    fixedRegularDays: r.fixedRegularDays,
    appointment: r.appointment,
    extraRequirement: r.extraRequirement,
    func: r.func
  };
}
async function rankLocksOf(db, memberIds) {
  if (!memberIds.length) return [];
  return db.select().from(rankLock).where(inArray(rankLock.memberId, memberIds));
}
async function promotionInputs(db, memberIds, now = /* @__PURE__ */ new Date(), ranks) {
  var _a, _b, _c, _d;
  const R = ranks != null ? ranks : await loadRanks(db);
  const [rows, people, { master, accounts }, locks, avg] = await Promise.all([
    rankRows(db),
    memberIds.length ? db.select({ id: member.id, rankId: member.rankId, lastPromotionOn: member.lastPromotionOn }).from(member).where(inArray(member.id, memberIds)) : [],
    accountsOf(db, memberIds),
    rankLocksOf(db, memberIds),
    missionAverage(db)
  ]);
  const areas = promotionAreas(master.areas);
  const parts = memberIds.length ? await db.select({
    memberId: participation.memberId,
    areaId: participation.areaId,
    date: operation.date,
    credit: sql`COALESCE(${participation.creditHours}, ${operation.creditHours})`.mapWith(Number),
    required: aar.feedbackRequired,
    fb: missionFeedback.id
  }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).leftJoin(aar, eq(aar.operationId, operation.id)).leftJoin(missionFeedback, and(eq(missionFeedback.aarId, aar.id), eq(missionFeedback.memberId, participation.memberId))).where(inArray(participation.memberId, memberIds)) : [];
  const out = /* @__PURE__ */ new Map();
  for (const p of people) {
    const acc = accounts.get(p.id);
    const h = (id) => {
      var _a2, _b2;
      return id != null ? (_b2 = (_a2 = acc == null ? void 0 : acc.get(id)) == null ? void 0 : _a2.operation) != null ? _b2 : 0 : 0;
    };
    let step = null;
    if (p.lastPromotionOn) {
      step = 0;
      for (const x of parts.filter((y) => y.memberId === p.id && y.date > p.lastPromotionOn)) {
        if (x.required && x.fb == null) continue;
        step += areas.ki != null ? (_a = distributeHours(master.areas, x.areaId, x.credit).get(areas.ki)) != null ? _a : 0 : 0;
      }
      step = Math.round(step * 100) / 100;
    }
    const cur = p.rankId ? R.byId.get(p.rankId) : null;
    const nx = R.next(p.rankId);
    out.set(p.id, {
      memberId: p.id,
      rankId: p.rankId,
      rank: (_b = cur == null ? void 0 : cur.name) != null ? _b : "\u2014",
      track: (_c = cur == null ? void 0 : cur.trackName) != null ? _c : "\u2014",
      nextRankId: (_d = nx == null ? void 0 : nx.id) != null ? _d : null,
      next: nx ? nextRankRow(rows.get(nx.id)) : null,
      hours: { step, ki: h(areas.ki), lead: h(areas.lead), platoonLead: h(areas.platoonLead), missionSupport: h(areas.missionSupport) },
      lastPromotionOn: p.lastPromotionOn,
      lock: rankLockState(locks.filter((l) => l.memberId === p.id).map((l) => ({ until: l.until.getTime(), noEarly: l.noEarly, lastPromotionOn: l.lastPromotionOn, revoked: !!l.revokedAt })), p.lastPromotionOn, now.getTime())
    });
  }
  return { inputs: out, avg: avg.avg, areas, master };
}
function evaluatePromotion(input, avg, now = /* @__PURE__ */ new Date()) {
  const info = promotionInfo({ next: input.next, hours: input.hours, lastPromotionOn: input.lastPromotionOn, today: today(now), avgMissionHours: avg, lock: input.lock, dayOf: (ms) => berlinDate(new Date(ms)) });
  return { ...info, rank: input.rank, track: input.track, nextRankId: input.nextRankId };
}
async function promote(db, actor, memberId, input, opts = {}) {
  var _a, _b, _c, _d, _e, _f;
  const ranks = await loadRanks(db);
  const [m] = await db.select({ id: member.id, rankId: member.rankId, dischargedOn: member.dischargedOn }).from(member).where(eq(member.id, memberId));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const to = ranks.byId.get(input.toRankId);
  if (!to) throw new ServiceError("Unbekannter Rang.", 400);
  const from = m.rankId ? ranks.byId.get(m.rankId) : null;
  const reason = input.reason.trim();
  if (!opts.skipChecks) {
    const err = promotionKindError(input.kind, { reason, fromKey: (_a = from == null ? void 0 : from.key) != null ? _a : null, toKey: to.key, sameRank: m.rankId === to.id });
    if (err) throw new ServiceError(err, 400);
  } else if (m.rankId === to.id) return null;
  const day = (_b = input.date) != null ? _b : today();
  await db.update(member).set({ rankId: to.id, lastPromotionOn: day }).where(eq(member.id, memberId));
  const by = input.by === void 0 ? actor == null ? void 0 : actor.callsign : input.by;
  await logRecord(
    db,
    memberId,
    input.kind === "demotion" ? "DEGRADIERUNG" : "BEF\xD6RDERUNG",
    promotionRecordText(input.kind, { from: (_c = from == null ? void 0 : from.name) != null ? _c : "\u2014", to: to.name, reason, by: by != null ? by : void 0, label: input.label }),
    actor,
    day
  );
  if (actor) await db.insert(auditLog).values({ actorId: actor.id, action: "member.rank", entity: "member", entityId: String(memberId), data: { from: (_d = from == null ? void 0 : from.id) != null ? _d : null, to: to.id, kind: input.kind } });
  return { from: (_e = from == null ? void 0 : from.name) != null ? _e : "\u2014", to: to.name, fromRankId: (_f = from == null ? void 0 : from.id) != null ? _f : null };
}
async function planPromotion(db, actor, memberId, input) {
  var _a;
  const ranks = await loadRanks(db);
  const [m] = await db.select({ rankId: member.rankId }).from(member).where(eq(member.id, memberId));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const to = ranks.byId.get(input.toRankId);
  if (!to) throw new ServiceError("Unbekannter Rang.", 400);
  const from = m.rankId ? ranks.byId.get(m.rankId) : null;
  const err = promotionKindError(input.kind, { reason: input.reason, fromKey: (_a = from == null ? void 0 : from.key) != null ? _a : null, toKey: to.key, sameRank: m.rankId === to.id });
  if (err) throw new ServiceError(err, 400);
  const [open] = await db.select({ id: promotionPlan.id }).from(promotionPlan).where(and(eq(promotionPlan.memberId, memberId), eq(promotionPlan.status, "planned")));
  if (open) throw new ServiceError("F\xFCr diese Person ist schon eine Rang\xE4nderung vorgemerkt \u2013 erst zur\xFCckziehen.", 409);
  await db.insert(promotionPlan).values({ memberId, toRankId: to.id, kind: input.kind, reason: input.reason.trim().slice(0, 512), createdById: actor.id });
  return { to: to.name };
}
async function withdrawPlan(db, actor, planId) {
  const res = await db.update(promotionPlan).set({ status: "withdrawn" }).where(and(eq(promotionPlan.id, planId), eq(promotionPlan.status, "planned")));
  if (!res[0].affectedRows) throw new ServiceError("Keine offene Vormerkung gefunden.", 404);
  await db.insert(auditLog).values({ actorId: actor.id, action: "promotion.withdraw", entity: "promotion_plan", entityId: String(planId), data: {} });
}
async function pronouncePlan(db, actor, planId, where, opts = {}) {
  var _a, _b, _c, _d;
  const [q] = await db.select({ id: promotionPlan.id, memberId: promotionPlan.memberId, toRankId: promotionPlan.toRankId, kind: promotionPlan.kind, reason: promotionPlan.reason, status: promotionPlan.status, by: member.callsign }).from(promotionPlan).leftJoin(member, eq(member.id, promotionPlan.createdById)).where(eq(promotionPlan.id, planId));
  if (!q || q.status !== "planned") throw new ServiceError("Keine offene Vormerkung gefunden.", 404);
  const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
  const res = await promote(db, null, q.memberId, {
    toRankId: q.toRankId,
    kind: q.kind,
    reason: `${q.reason ? `${q.reason} \u2013 ` : ""}vorgemerkt von ${(_b = q.by) != null ? _b : "\u2014"}, ausgesprochen ${where} durch ${actor.callsign}`,
    date: (_c = opts.date) != null ? _c : today(now),
    by: null
  }, { skipChecks: true });
  await db.update(promotionPlan).set({ status: "pronounced", pronouncedAt: now, pronouncedById: actor.id, pronouncedOperationId: (_d = opts.operationId) != null ? _d : null }).where(eq(promotionPlan.id, planId));
  await db.insert(auditLog).values({ actorId: actor.id, action: "promotion.pronounce", entity: "promotion_plan", entityId: String(planId), data: { where } });
  return res;
}
async function requestPromotion(db, actor, operationId, memberId, toRankId) {
  const [dup] = await db.select({ id: promotionRequest.id }).from(promotionRequest).where(and(eq(promotionRequest.operationId, operationId), eq(promotionRequest.memberId, memberId), eq(promotionRequest.toRankId, toRankId), eq(promotionRequest.status, "pending")));
  if (dup) return null;
  const [m] = await db.select({ rankId: member.rankId }).from(member).where(eq(member.id, memberId));
  if (!m || m.rankId === toRankId) return null;
  const [res] = await db.insert(promotionRequest).values({ operationId, memberId, fromRankId: m.rankId, toRankId, proposedById: actor.id });
  return res.insertId;
}
async function decidePromotion(db, actor, requestId, approve, reason, now = /* @__PURE__ */ new Date()) {
  var _a;
  const [q] = await db.select({ id: promotionRequest.id, memberId: promotionRequest.memberId, toRankId: promotionRequest.toRankId, status: promotionRequest.status, title: operation.title }).from(promotionRequest).leftJoin(operation, eq(operation.id, promotionRequest.operationId)).where(eq(promotionRequest.id, requestId));
  if (!q || q.status !== "pending") throw new ServiceError("Kein offener Vorschlag gefunden.", 404);
  const why = reason.trim().slice(0, 512);
  await db.update(promotionRequest).set({ status: approve ? "approved" : "rejected", decidedById: actor.id, decidedAt: now, decisionReason: why }).where(eq(promotionRequest.id, requestId));
  if (approve) {
    await promote(db, null, q.memberId, {
      toRankId: q.toRankId,
      kind: "regular",
      reason: `vorgeschlagen im AAR \u201E${(_a = q.title) != null ? _a : "Einsatz"}\u201C, freigegeben durch ${actor.callsign}${why ? ` \u2013 ${why}` : ""}`,
      date: today(now),
      by: null
    }, { skipChecks: true });
  }
  await db.insert(auditLog).values({ actorId: actor.id, action: approve ? "promotion.approve" : "promotion.reject", entity: "promotion_request", entityId: String(requestId), data: { reason: why } });
}
const fmtDay = (d) => {
  if (!d) return "";
  const iso = typeof d === "string" ? d : berlinDate(d);
  const [y, m, dd] = iso.split("-");
  return `${dd}.${m}.${y}`;
};
async function promotionRequests(db, opts = {}) {
  const ranks = await loadRanks(db);
  const where = [opts.operationId ? eq(promotionRequest.operationId, opts.operationId) : void 0, opts.pendingOnly ? eq(promotionRequest.status, "pending") : void 0].filter(Boolean);
  const proposer = sql`(select callsign from member p where p.id = ${promotionRequest.proposedById})`;
  const decider = sql`(select callsign from member d where d.id = ${promotionRequest.decidedById})`;
  const rows = await db.select({
    id: promotionRequest.id,
    operationId: promotionRequest.operationId,
    event: operation.title,
    missionId: operation.missionId,
    memberId: promotionRequest.memberId,
    name: member.callsign,
    fromRankId: promotionRequest.fromRankId,
    toRankId: promotionRequest.toRankId,
    status: promotionRequest.status,
    by: proposer,
    at: promotionRequest.proposedAt,
    decidedBy: decider,
    decidedAt: promotionRequest.decidedAt,
    reason: promotionRequest.decisionReason
  }).from(promotionRequest).innerJoin(member, eq(member.id, promotionRequest.memberId)).leftJoin(operation, eq(operation.id, promotionRequest.operationId)).where(where.length ? and(...where) : void 0).orderBy(desc(promotionRequest.proposedAt), desc(promotionRequest.id));
  return rows.map((r) => {
    var _a, _b, _c, _d, _e, _f, _g;
    return {
      id: r.id,
      operationId: r.operationId,
      event: (_a = r.event) != null ? _a : "",
      memberId: r.memberId,
      name: r.name,
      from: r.fromRankId ? (_c = (_b = ranks.byId.get(r.fromRankId)) == null ? void 0 : _b.name) != null ? _c : "\u2014" : "\u2014",
      to: (_e = (_d = ranks.byId.get(r.toRankId)) == null ? void 0 : _d.name) != null ? _e : "\u2014",
      status: r.status,
      by: (_f = r.by) != null ? _f : "\u2014",
      at: fmtDay(r.at),
      decision: r.status === "pending" ? "" : `${r.status === "approved" ? "Freigegeben" : "Abgelehnt"} von ${(_g = r.decidedBy) != null ? _g : "\u2014"} am ${fmtDay(r.decidedAt)}${r.reason ? ` \u2013 ${r.reason}` : ""}`
    };
  });
}
async function promotionPlans(db, opts = {}) {
  const ranks = await loadRanks(db);
  const by = sql`(select callsign from member c where c.id = ${promotionPlan.createdById})`;
  const rows = await db.select({
    id: promotionPlan.id,
    memberId: promotionPlan.memberId,
    name: member.callsign,
    rankId: member.rankId,
    toRankId: promotionPlan.toRankId,
    kind: promotionPlan.kind,
    reason: promotionPlan.reason,
    by,
    createdAt: promotionPlan.createdAt
  }).from(promotionPlan).innerJoin(member, eq(member.id, promotionPlan.memberId)).where(and(eq(promotionPlan.status, "planned"), isNull(member.dischargedOn), opts.memberId ? eq(promotionPlan.memberId, opts.memberId) : void 0)).orderBy(asc(promotionPlan.createdAt));
  return rows.map((r) => {
    var _a, _b, _c, _d, _e;
    return {
      id: r.id,
      memberId: r.memberId,
      name: r.name,
      from: r.rankId ? (_b = (_a = ranks.byId.get(r.rankId)) == null ? void 0 : _a.name) != null ? _b : "\u2014" : "\u2014",
      to: (_d = (_c = ranks.byId.get(r.toRankId)) == null ? void 0 : _c.name) != null ? _d : "\u2014",
      kind: r.kind,
      reason: r.reason,
      by: (_e = r.by) != null ? _e : "\u2014",
      created: fmtDay(r.createdAt)
    };
  });
}
async function careerRules(db, ranks) {
  const R = ranks != null ? ranks : await loadRanks(db);
  const [rules, careers] = await Promise.all([
    db.select().from(careerRule),
    db.select({ id: career.id, name: career.name, sort: career.sort }).from(career)
  ]);
  return rules.map((r) => {
    var _a, _b, _c, _d;
    return {
      careerId: r.careerId,
      sort: (_b = (_a = careers.find((c) => c.id === r.careerId)) == null ? void 0 : _a.sort) != null ? _b : 0,
      minRankId: r.minRankId,
      minRankKey: r.minRankId ? (_d = (_c = R.byId.get(r.minRankId)) == null ? void 0 : _c.key) != null ? _d : null : null,
      operationHours: r.operationHours == null ? null : Number(r.operationHours),
      operationAreaId: r.operationAreaId,
      trainingHours: r.trainingHours == null ? null : Number(r.trainingHours),
      trainingAreaId: r.trainingAreaId,
      serviceDays: r.serviceDays
    };
  });
}
async function careerReadyMap(db, memberIds, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d;
  const ranks = await loadRanks(db);
  const [rules, careers, people, { accounts }] = await Promise.all([
    careerRules(db, ranks),
    db.select({ id: career.id, name: career.name, sort: career.sort }).from(career),
    memberIds.length ? db.select({ id: member.id, careerId: member.careerId, rankId: member.rankId, joinedOn: member.joinedOn, dischargedOn: member.dischargedOn }).from(member).where(inArray(member.id, memberIds)) : [],
    accountsOf(db, memberIds)
  ]);
  const out = /* @__PURE__ */ new Map();
  const day = today(now);
  for (const p of people) {
    if (p.dischargedOn) continue;
    const cur = careers.find((c) => c.id === p.careerId);
    const acc = (_a = accounts.get(p.id)) != null ? _a : /* @__PURE__ */ new Map();
    const ids = careerReadiness({
      current: { careerId: p.careerId, sort: (_b = cur == null ? void 0 : cur.sort) != null ? _b : null, fixed: (cur == null ? void 0 : cur.name) === "Anw\xE4rter" || (cur == null ? void 0 : cur.name) === "Reservist" },
      rankKey: p.rankId ? (_d = (_c = ranks.byId.get(p.rankId)) == null ? void 0 : _c.key) != null ? _d : -1 : -1,
      operation: new Map([...acc.entries()].map(([k, v]) => [k, v.operation])),
      training: new Map([...acc.entries()].map(([k, v]) => [k, v.training])),
      serviceDays: p.joinedOn ? Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${p.joinedOn}T00:00:00Z`)) / 864e5) : 0,
      rules
    });
    if (ids.length) out.set(p.id, ids.map((id) => {
      var _a2, _b2;
      return { id, name: (_b2 = (_a2 = careers.find((c) => c.id === id)) == null ? void 0 : _a2.name) != null ? _b2 : "" };
    }));
  }
  return out;
}

const perms = (v) => v.permissions;
const SYSTEM = "System (Matrix)";
const DAY = 864e5;
const SETTING_RULES = "sancRules";
const SETTING_MATRIX = "mxCfg";
const SETTING_ALERT = "absAlert";
async function sanctionSettings(db) {
  const rows = await db.select().from(setting).where(inArray(setting.key, [SETTING_RULES, SETTING_MATRIX, SETTING_ALERT]));
  const v = (k) => {
    var _a;
    return (_a = rows.find((r) => r.key === k)) == null ? void 0 : _a.value;
  };
  return { rules: sanctionRulesOf(v(SETTING_RULES)), matrix: matrixConfigOf(v(SETTING_MATRIX)), alert: absenceAlertOf(v(SETTING_ALERT)) };
}
async function saveSetting(db, actorId, key, value) {
  await db.insert(setting).values({ key, value, updatedById: actorId }).onDuplicateKeyUpdate({ set: { value, updatedById: actorId } });
}
async function loadMatrix(db) {
  const [levels, penalties, offenses, stages, stagePens] = await Promise.all([
    db.select().from(sanctionLevel).orderBy(desc(sanctionLevel.level)),
    db.select().from(penalty).orderBy(asc(penalty.sort), asc(penalty.id)),
    db.select().from(offense).orderBy(asc(offense.sort), asc(offense.id)),
    db.select().from(offenseStage$1),
    db.select().from(offenseStagePenalty)
  ]);
  const penaltyById = new Map(penalties.map((p) => [p.id, p]));
  const levelById = new Map(levels.map((l) => [l.id, l]));
  return {
    levels: levels.map((l) => ({ id: l.id, key: l.key, name: l.name, level: l.level })),
    penalties: penalties.map((p) => ({ id: p.id, code: p.code, name: p.name, effect: isPenaltyEffect(p.effect) ? p.effect : "none" })),
    offenses: offenses.map((o) => ({
      id: o.id,
      key: o.key,
      name: o.name,
      autoSource: o.autoSource,
      stages: [1, 2, 3].map((n) => {
        var _a, _b, _c, _d, _e, _f, _g;
        const st = stages.find((x) => x.offenseId === o.id && x.stage === n);
        const lv = st ? levelById.get(st.levelId) : void 0;
        const pens = stagePens.filter((x) => x.offenseId === o.id && x.stage === n);
        return {
          stage: n,
          exists: !!st,
          levelId: (_a = st == null ? void 0 : st.levelId) != null ? _a : null,
          levelKey: (_b = lv == null ? void 0 : lv.key) != null ? _b : "kpf",
          levelName: (_c = lv == null ? void 0 : lv.name) != null ? _c : "Kompanief\xFChrung",
          level: (_d = lv == null ? void 0 : lv.level) != null ? _d : 4,
          minText: (_e = st == null ? void 0 : st.minText) != null ? _e : "",
          maxText: (_f = st == null ? void 0 : st.maxText) != null ? _f : "",
          midText: (_g = st == null ? void 0 : st.midText) != null ? _g : "",
          allowed: pens.map((x) => {
            var _a2;
            return (_a2 = penaltyById.get(x.penaltyId)) == null ? void 0 : _a2.code;
          }).filter((c) => !!c),
          auto: pens.filter((x) => x.automatic).map((x) => {
            var _a2, _b2, _c2;
            return { code: (_b2 = (_a2 = penaltyById.get(x.penaltyId)) == null ? void 0 : _a2.code) != null ? _b2 : "", ...(_c2 = x.params) != null ? _c2 : {} };
          }).filter((x) => x.code)
        };
      })
    }))
  };
}
async function missionStarts(db) {
  const [ms, ops] = await Promise.all([
    db.select({ at: mission.startsAt }).from(mission).where(inArray(mission.status, ["published", "ended"])),
    db.select({ at: operation.startsAt, date: operation.date }).from(operation).where(isNull(operation.missionId))
  ]);
  return [.../* @__PURE__ */ new Set([...ms.map((m) => m.at.getTime()), ...ops.map((o) => {
    var _a;
    return ((_a = o.at) != null ? _a : berlinDateTimeToUtc(o.date, "19:00")).getTime();
  })])].sort((a, b) => a - b);
}
const opStart = (o) => {
  var _a;
  return ((_a = o.startsAt) != null ? _a : berlinDateTimeToUtc(o.date, "19:00")).getTime();
};
async function sanctionStates(db, memberIds, opts = {}) {
  var _a;
  const out = /* @__PURE__ */ new Map();
  const ids = [...new Set(memberIds)];
  if (!ids.length) return out;
  const master = (_a = opts.master) != null ? _a : await loadMaster(db);
  const [{ rules }, abs, resets, manual] = await Promise.all([
    sanctionSettings(db),
    db.select({ memberId: absence.memberId, roleId: absence.roleId, kind: absence.kind, title: operation.title, date: operation.date, startsAt: operation.startsAt }).from(absence).innerJoin(aar, eq(aar.id, absence.aarId)).innerJoin(operation, eq(operation.id, aar.operationId)).where(and(inArray(absence.memberId, ids), eq(absence.status, "unexcused"))),
    db.select({ id: sanctionReset.id, memberId: sanctionReset.memberId, at: sanctionReset.at, lift: sanctionReset.lift, by: member.callsign }).from(sanctionReset).leftJoin(member, eq(member.id, sanctionReset.byId)).where(inArray(sanctionReset.memberId, ids)),
    db.select({ id: sanctionManual.id, memberId: sanctionManual.memberId, at: sanctionManual.at, reason: sanctionManual.reason, revokedAt: sanctionManual.revokedAt, offenseRecordId: sanctionManual.offenseRecordId, by: member.callsign }).from(sanctionManual).leftJoin(member, eq(member.id, sanctionManual.byId)).where(inArray(sanctionManual.memberId, ids))
  ]);
  const effects = manual.length ? await db.select().from(sanctionEffect).where(inArray(sanctionEffect.sanctionId, manual.map((m) => m.id))) : [];
  const effectRoles = effects.length ? await db.select().from(sanctionEffectRole).where(inArray(sanctionEffectRole.effectId, effects.map((e) => e.id))) : [];
  const needStarts = effects.some((e) => (e.kind === "ban" || e.kind === "noup") && e.events);
  const starts = needStarts ? await missionStarts(db) : [];
  const areaRoles = (roleId) => {
    var _a2, _b, _c;
    const a = (_a2 = master.roles.get(roleId)) == null ? void 0 : _a2.areaId;
    if (a == null) return { ids: [roleId], label: master.roleName(roleId) };
    return { ids: master.roleList.filter((r) => r.areaId === a).map((r) => r.id), label: (_c = (_b = master.areas.find((x) => x.id === a)) == null ? void 0 : _b.name) != null ? _c : master.roleName(roleId) };
  };
  for (const id of ids) {
    const absences = abs.filter((a) => a.memberId === id).map((a) => ({
      at: opStart(a),
      title: a.title,
      date: formatGermanDate(a.date),
      roleId: a.kind === "drill" ? null : a.roleId,
      roleName: a.roleId ? master.roleName(a.roleId) : ""
    }));
    const rs = resets.filter((r) => r.memberId === id).map((r) => {
      var _a2;
      return { id: r.id, at: r.at.getTime(), lift: r.lift, by: (_a2 = r.by) != null ? _a2 : "\u2014" };
    }).sort((a, b) => a.at - b.at);
    const man = manual.filter((m) => m.memberId === id).map((m) => {
      var _a2, _b, _c, _d, _e, _f;
      const fx = effects.filter((e) => e.sanctionId === m.id);
      const rolesOf = (eid) => effectRoles.filter((r) => r.effectId === eid).map((r) => r.roleId);
      const one = (k) => fx.find((e) => e.kind === k);
      const w = one("wait");
      const b = one("block");
      const d = one("down");
      const ban = one("ban");
      const nu = one("noup");
      const label = (eid) => rolesOf(eid).map(master.roleName).join(", ");
      return {
        id: m.id,
        at: m.at.getTime(),
        why: m.reason,
        by: (_a2 = m.by) != null ? _a2 : "\u2014",
        revoked: !!m.revokedAt,
        offenseRecordId: m.offenseRecordId,
        wait: w ? { hours: (_b = w.hours) != null ? _b : 0, days: (_c = w.days) != null ? _c : 0 } : null,
        block: b ? { roleIds: rolesOf(b.id), days: (_d = b.days) != null ? _d : 0, label: label(b.id) } : null,
        down: d ? { roleIds: rolesOf(d.id), days: (_e = d.days) != null ? _e : 0, mode: (_f = d.downMode) != null ? _f : "step", label: label(d.id) } : null,
        ban: ban ? { days: ban.days, events: ban.events } : null,
        noup: nu ? { days: nu.days, events: nu.events } : null
      };
    });
    out.set(id, { state: sanctionWindows({ absences, resets: rs, manual: man, rules, areaRoles, missionStarts: starts }), absences, resets: rs, manual: man });
  }
  return out;
}
async function sanctionAdjusters(db, memberIds, at, master) {
  const states = await sanctionStates(db, memberIds, { master });
  const out = /* @__PURE__ */ new Map();
  for (const [id, st] of states) {
    const A = sanctionAt(st.state.list, at.getTime());
    if (!A.block.size && !A.down.size && !A.noup) continue;
    out.set(id, (roleId, code) => sanctionedUnlock(code, roleId, A));
  }
  return out;
}
async function sanctionGateInput(db, memberId, m, master) {
  var _a, _b, _c, _d, _e, _f;
  const st = (await sanctionStates(db, [memberId], { master })).get(memberId);
  if (!st) return {};
  const atStart = sanctionAt(st.state.list, m.startsAt.getTime());
  const openAt = (_b = (_a = m.signupOpensAt) != null ? _a : m.publishedAt) == null ? void 0 : _b.getTime();
  const atOpen = openAt != null ? sanctionAt(st.state.list, openAt) : null;
  return {
    banUntil: atStart.ban ? new Date(Number.isFinite(atStart.ban.e) ? atStart.ban.e : 864e13) : null,
    banSrc: (_d = (_c = atStart.ban) == null ? void 0 : _c.src) != null ? _d : "",
    waitHours: (_e = atOpen == null ? void 0 : atOpen.waitHours) != null ? _e : 0,
    waitSrc: (_f = atOpen == null ? void 0 : atOpen.waitSrc) != null ? _f : ""
  };
}
function gateText(g, fmt) {
  var _a;
  if (g.why === "left") return "Du bist entlassen und kannst dich nicht mehr anmelden.";
  if (g.why === "ban") return `Event-Sperre${g.src ? ` (${g.src})` : ""}: F\xFCr diese Mission kannst du dich nicht anmelden.`;
  if (g.why === "wait" && g.until) return `Sanktion: Du kannst dich erst ab ${fmt(g.until)} Uhr slotten (+${String((_a = g.hours) != null ? _a : 0).replace(".", ",")} h nach \xD6ffnung der Anmeldung${g.src ? ` \u2013 ${g.src}` : ""}).`;
  return "";
}
async function insertManual(db, actorId, memberId, reason, fx, offenseRecordId = null) {
  var _a, _b, _c, _d;
  const [res] = await db.insert(sanctionManual).values({ memberId, byId: actorId, reason: reason.slice(0, 1024), offenseRecordId });
  const id = res.insertId;
  const add = async (kind, v, roleIds = []) => {
    var _a2, _b2, _c2, _d2;
    const [r] = await db.insert(sanctionEffect).values({ sanctionId: id, kind, hours: (_a2 = v.hours) != null ? _a2 : null, days: (_b2 = v.days) != null ? _b2 : null, events: (_c2 = v.events) != null ? _c2 : null, downMode: (_d2 = v.downMode) != null ? _d2 : null });
    const eid = r.insertId;
    if (roleIds.length) await db.insert(sanctionEffectRole).values([...new Set(roleIds)].map((roleId) => ({ effectId: eid, roleId })));
  };
  if (fx.wait) await add("wait", { hours: fx.wait.hours, days: fx.wait.days });
  if (fx.block) await add("block", { days: fx.block.days }, fx.block.roleIds);
  if (fx.down) await add("down", { days: fx.down.days, downMode: fx.down.mode }, fx.down.roleIds);
  if (fx.ban) await add("ban", { days: (_a = fx.ban.days) != null ? _a : null, events: (_b = fx.ban.events) != null ? _b : null });
  if (fx.noup) await add("noup", { days: (_c = fx.noup.days) != null ? _c : null, events: (_d = fx.noup.events) != null ? _d : null });
  return id;
}
const fmtNum = (n) => String(n).replace(".", ",");
async function addRecordEntry(db, v, memberId, input, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError("In die eigene Dienstakte kann man nichts eintragen.", 403);
  const P = perms(v);
  const text = input.text.trim();
  if (!text) throw new ServiceError("Bitte einen Text eingeben.", 400);
  const fx = input.kind === "SANKTION" ? (_a = input.effects) != null ? _a : null : null;
  const any = !!(fx && (fx.wait || fx.block || fx.down));
  if (any && !P.includes("person.sanction")) throw new ServiceError("Sanktionen mit Wirkung braucht \u201ESanktionen verh\xE4ngen & Z\xE4hler zur\xFCcksetzen\u201C.", 403);
  if (!P.includes("person.records") && !(any && P.includes("person.sanction"))) throw new ServiceError("Keine Berechtigung.", 403);
  const ef = [];
  if (any) {
    const master = await loadMaster(db);
    const roleOk = (ids) => ids.length && ids.every((id) => master.roles.has(id));
    if (fx.wait && !(fx.wait.hours > 0 && fx.wait.days > 0)) throw new ServiceError("Wartezeit: Stunden und Tage angeben.", 400);
    if (fx.block && !(roleOk(fx.block.roleIds) && fx.block.days > 0)) throw new ServiceError("Rollensperre: Rolle(n) und Tage angeben.", 400);
    if (fx.down && !(roleOk(fx.down.roleIds) && fx.down.days > 0)) throw new ServiceError("Herabstufung: Rolle(n) und Tage angeben.", 400);
    if (fx.wait) ef.push(`Wartezeit +${fmtNum(fx.wait.hours)} h f\xFCr ${fx.wait.days} Tage`);
    if (fx.block) ef.push(`Rollensperre ${fx.block.roleIds.map(master.roleName).join(", ")} f\xFCr ${fx.block.days} Tage`);
    if (fx.down) ef.push(`Herabstufung ${fx.down.roleIds.map(master.roleName).join(", ")}${fx.down.mode === "revoke" ? " (entzogen)" : " (eine Stufe)"} f\xFCr ${fx.down.days} Tage`);
  }
  if (input.kind === "ENTLASSUNG") {
    if (!P.includes("person.records")) throw new ServiceError("Keine Berechtigung.", 403);
    const ok = await dischargeMember(db, v, memberId, text, { date: input.date }, now);
    if (!ok) throw new ServiceError("Die Person ist bereits entlassen.", 409);
    return { text: "Entlassen \u2013 aus kommenden Missionen ausgetragen und als entlassen markiert." };
  }
  let txt = `${input.kind === "SANKTION" ? "Sanktion \u2013 " : ""}${text}${input.kind === "SANKTION" && ((_b = input.measure) == null ? void 0 : _b.trim()) ? ` \u2013 Ma\xDFnahme: ${input.measure.trim()}` : ""}`;
  if (any) {
    await insertManual(db, v.id, memberId, text, fx);
    txt += ` \u2013 Wirkung: ${ef.join(", ")}`;
  }
  await logRecord(db, memberId, input.kind, `${txt} \xB7 durch ${v.callsign}`, v, input.date);
  await db.insert(auditLog).values({ actorId: v.id, action: "member.record", entity: "member", entityId: String(memberId), data: { kind: input.kind, effects: any } });
  return { text: any ? "Sanktion verh\xE4ngt und in der Dienstakte eingetragen." : "In der Dienstakte eingetragen." };
}
async function resetCounter(db, v, memberId, lift, now = /* @__PURE__ */ new Date()) {
  if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError("Den eigenen Z\xE4hler kann man nicht zur\xFCcksetzen.", 403);
  if (!perms(v).includes("person.sanction")) throw new ServiceError("Keine Berechtigung.", 403);
  await db.insert(sanctionReset).values({ memberId, byId: v.id, lift, at: now });
  await logRecord(db, memberId, "SANKTION", `Z\xE4hler f\xFCr unentschuldigtes Fehlen zur\xFCckgesetzt${lift ? " \u2013 laufende Sanktionen aufgehoben" : ""} \xB7 durch ${v.callsign}`, v);
}
async function recordsOf(db, memberIds) {
  if (!memberIds.length) return [];
  return db.select().from(offenseRecord).where(inArray(offenseRecord.memberId, memberIds));
}
const recInput = (r) => ({ id: r.id, offenseId: r.offenseId, stage: r.stage, at: r.at.getTime(), revoked: !!r.revokedAt });
async function isZeusOf(db, memberId, ref) {
  var _a, _b, _c;
  let missionId = (_a = ref.missionId) != null ? _a : null;
  if (!missionId && ref.operationId) {
    const z = await db.select({ id: operationZeus.memberId }).from(operationZeus).where(eq(operationZeus.operationId, ref.operationId));
    if (z.some((x) => x.id === memberId)) return true;
    missionId = (_c = (_b = (await db.select({ id: operation.missionId }).from(operation).where(eq(operation.id, ref.operationId)))[0]) == null ? void 0 : _b.id) != null ? _c : null;
  }
  if (!missionId) return false;
  const st = await loadMissionState(db, missionId);
  return !!(st == null ? void 0 : st.zeusIds.includes(memberId));
}
async function penaltyNames(db) {
  const [matrix, master, ranks] = await Promise.all([loadMatrix(db), loadMaster(db), loadRanks(db)]);
  return {
    matrix,
    master,
    ranks,
    names: {
      penalty: (c) => {
        var _a, _b;
        return (_b = (_a = matrix.penalties.find((p) => p.code === c)) == null ? void 0 : _a.name) != null ? _b : c;
      },
      area: (id) => {
        var _a, _b;
        return (_b = (_a = master.areas.find((a) => a.id === id)) == null ? void 0 : _a.name) != null ? _b : "";
      },
      role: (id) => master.roleName(id),
      rank: (id) => {
        var _a, _b;
        return (_b = (_a = ranks.byId.get(id)) == null ? void 0 : _a.name) != null ? _b : "\u2014";
      }
    }
  };
}
async function matrixProposal(db, v, memberId, offenseId, ref = {}, now = /* @__PURE__ */ new Date()) {
  var _a;
  const [{ matrix: cfg }, matrix, recs] = await Promise.all([sanctionSettings(db), loadMatrix(db), recordsOf(db, [memberId])]);
  const o = matrix.offenses.find((x) => x.id === offenseId);
  if (!o) throw new ServiceError("Unbekanntes Vergehen.", 400);
  const R = recs.map(recInput);
  const stage = offenseStage(R, o.id, cfg, now.getTime());
  const st = (_a = o.stages[stage - 1]) != null ? _a : o.stages[0];
  const cur = offenseDecay(R, cfg, now.getTime()).total;
  const add = stagePoints(cfg, stage);
  const mine = sanctionLevelOf(perms(v), await isZeusOf(db, v.id, ref));
  return { offense: o, stage, cfg: st, points: cur, add, limit: cfg.limit, may: mine >= st.level, myLevel: mine };
}
async function imposeOffense(db, v, memberId, input, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
  if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError("Sich selbst kann man nicht sanktionieren.", 403);
  const [m] = await db.select({ id: member.id, rankId: member.rankId }).from(member).where(eq(member.id, memberId));
  if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
  const p = await matrixProposal(db, v, memberId, input.offenseId, input, now);
  if (!p.may) throw new ServiceError(`F\xFCr Stufe ${p.stage} braucht es mindestens die Ebene \u201E${p.cfg.levelName}\u201C.`, 403);
  if (!input.penalties.length) throw new ServiceError("Bitte mindestens eine Strafe w\xE4hlen (oder Verwarnung).", 400);
  const { matrix, master, ranks, names } = await penaltyNames(db);
  const pens = input.penalties.map((x) => ({ ...x }));
  for (const q of pens) {
    if (!p.cfg.allowed.includes(q.code)) throw new ServiceError(`${q.code} ist f\xFCr diese Stufe nicht vorgesehen.`, 400);
    const eff = (_b = (_a = matrix.penalties.find((x) => x.code === q.code)) == null ? void 0 : _a.effect) != null ? _b : "none";
    if (eff === "hE" || eff === "hA") {
      if (!(q.hours != null && q.hours > 0)) throw new ServiceError(`${q.code}: Stunden angeben.`, 400);
      if (q.areaId == null || !master.areas.some((a) => a.id === q.areaId)) q.areaId = (_d = (_c = master.areas[0]) == null ? void 0 : _c.id) != null ? _d : null;
    }
    if (eff === "ban" || eff === "noup" || eff === "roles") {
      if (!(((_e = q.days) != null ? _e : 0) > 0 || eff !== "roles" && ((_f = q.events) != null ? _f : 0) > 0)) throw new ServiceError(`${q.code}: Dauer angeben.`, 400);
      if (eff === "roles" && !(((_g = q.roleIds) == null ? void 0 : _g.length) && q.roleIds.every((id) => master.roles.has(id)))) throw new ServiceError(`${q.code}: Rolle(n) w\xE4hlen.`, 400);
    }
    if (eff === "rlock" && !(((_h = q.weeks) != null ? _h : 0) > 0 || q.noEarly)) throw new ServiceError(`${q.code}: Wochen angeben.`, 400);
    if (eff === "degrade") {
      const cur = m.rankId ? ranks.byId.get(m.rankId) : null;
      const to = q.rankId ? ranks.byId.get(q.rankId) : null;
      if (!cur || !to || !lowerRank(cur, to)) throw new ServiceError(`${q.code}: kein niedrigerer Rang.`, 400);
    }
  }
  const why = input.reason.trim().slice(0, 1024);
  const [res] = await db.insert(offenseRecord).values({
    memberId,
    offenseId: p.offense.id,
    stage: p.stage,
    at: now,
    byId: v.id,
    byName: v.callsign,
    reason: why,
    missionId: (_i = input.missionId) != null ? _i : null,
    operationId: (_j = input.operationId) != null ? _j : null
  });
  const recordId = res.insertId;
  await applyPenalties(db, v, v.callsign, memberId, recordId, p.offense.name, pens, now);
  await logRecord(db, memberId, "SANKTION", `Matrix: ${p.offense.name} \u2013 Stufe ${p.stage} (+${p.add} Punkte): ${pens.map((x) => penaltyText(x, names)).join("; ")}${why ? ` \u2013 ${why}` : ""} \xB7 durch ${v.callsign}`, v);
  await db.insert(auditLog).values({ actorId: v.id, action: "offense.impose", entity: "offense_record", entityId: String(recordId), data: { memberId, offense: p.offense.key, stage: p.stage } });
  return { recordId, stage: p.stage, message: await offenseMessageOf(db, memberId, recordId) };
}
function lowerRank(cur, to) {
  return to.trackId === cur.trackId ? to.sort < cur.sort : to.trackSort < cur.trackSort && to.key < cur.key;
}
async function changeCareer(db, actor, memberId, fromId, toId, why, by) {
  const rows = await db.select({ id: career.id, name: career.name }).from(career);
  const name = (id) => {
    var _a, _b;
    return (_b = (_a = rows.find((c) => c.id === id)) == null ? void 0 : _a.name) != null ? _b : "\u2013";
  };
  await db.update(member).set({ careerId: toId }).where(eq(member.id, memberId));
  await logRecord(db, memberId, "LAUFBAHN", `Laufbahnwechsel: ${name(fromId)} \u2192 ${name(toId)} (${why}) \xB7 durch ${by}`, actor);
  return true;
}
async function applyPenalties(db, actor, byName, memberId, recordId, offName, pens, now) {
  var _a, _b, _c, _d, _e, _f, _g;
  const matrix = await loadMatrix(db);
  for (const q of pens) {
    const pen = matrix.penalties.find((x) => x.code === q.code);
    if (!pen) continue;
    const effects = {};
    const eff = pen.effect;
    if ((eff === "hE" || eff === "hA") && q.hours && q.areaId != null) {
      const [r] = await db.insert(specialTime).values({ memberId, kind: eff === "hA" ? "training" : "operation", areaId: q.areaId, hours: -Math.abs(q.hours), reason: `Sanktion ${q.code} \u2013 ${offName}`.slice(0, 512), byId: (_a = actor == null ? void 0 : actor.id) != null ? _a : null, offenseRecordId: recordId, at: now });
      effects.specialTimeId = r.insertId;
    }
    if (eff === "rlock") {
      const [mm] = await db.select({ lp: member.lastPromotionOn }).from(member).where(eq(member.id, memberId));
      const [r] = await db.insert(rankLock).values({ memberId, at: now, until: new Date(now.getTime() + ((_b = q.weeks) != null ? _b : 0) * 7 * DAY), noEarly: !!q.noEarly, lastPromotionOn: (_c = mm == null ? void 0 : mm.lp) != null ? _c : null, offenseRecordId: recordId });
      effects.rankLockId = r.insertId;
    }
    if (eff === "ban" || eff === "noup" || eff === "roles") {
      const dur = q.events ? { events: q.events } : { days: q.days || 7 };
      effects.sanctionId = await insertManual(db, (_d = actor == null ? void 0 : actor.id) != null ? _d : null, memberId, `${offName} (${q.code})`, {
        ban: eff === "ban" ? dur : null,
        noup: eff === "noup" ? dur : null,
        block: eff === "roles" ? { roleIds: (_e = q.roleIds) != null ? _e : [], days: q.days || 7 } : null
      }, recordId);
    }
    if (eff === "expel") {
      effects.expel = await dischargeMember(db, actor, memberId, `Sanktion ${q.code} \u2013 ${offName}`, { by: byName }, now);
    }
    if (eff === "degrade" && q.rankId) {
      const [mm] = await db.select({ rankId: member.rankId, lp: member.lastPromotionOn, careerId: member.careerId }).from(member).where(eq(member.id, memberId));
      if (mm && mm.rankId !== q.rankId) {
        await promote(db, actor, memberId, { toRankId: q.rankId, kind: "demotion", reason: `Sanktion ${q.code} \u2013 ${offName}`, by: byName, date: today(now) }, { skipChecks: true });
        const toCareer = (_g = (_f = (await loadRanks(db)).byId.get(q.rankId)) == null ? void 0 : _f.careerId) != null ? _g : null;
        const career = toCareer != null && toCareer !== mm.careerId ? await changeCareer(db, actor, memberId, mm.careerId, toCareer, `Sanktion ${q.code} \u2013 ${offName}`, byName) : null;
        effects.degrade = { fromRankId: mm.rankId, toRankId: q.rankId, lastPromotionOn: mm.lp, ...career ? { fromCareerId: mm.careerId, toCareerId: toCareer } : {} };
      }
    }
    await db.insert(offenseRecordPenalty).values({ recordId, penaltyId: pen.id, params: { ...q }, effects });
  }
}
async function revokeOffense(db, v, memberId, recordId, opts = {}, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f;
  const [rec] = await db.select().from(offenseRecord).where(and(eq(offenseRecord.id, recordId), eq(offenseRecord.memberId, memberId)));
  if (!rec) throw new ServiceError("Eintrag nicht gefunden.", 404);
  if (rec.revokedAt) return;
  const matrix = await loadMatrix(db);
  const o = matrix.offenses.find((x) => x.id === rec.offenseId);
  const offName = (_a = o == null ? void 0 : o.name) != null ? _a : "Sanktion";
  if (!opts.system) {
    if (!v) throw new ServiceError("Keine Berechtigung.", 403);
    if (ownDossierLocked(v.id === memberId, v.isSuperuser)) throw new ServiceError("Eine eigene Sanktion kann niemand selbst zur\xFCcknehmen.", 403);
    if (rec.imported) throw new ServiceError("Importierte Eintr\xE4ge kann man nicht zur\xFCcknehmen.", 409);
    const need = (_c = (_b = o == null ? void 0 : o.stages[rec.stage - 1]) == null ? void 0 : _b.level) != null ? _c : 4;
    if (sanctionLevelOf(perms(v), await isZeusOf(db, v.id, rec)) < need) throw new ServiceError("F\xFCr die R\xFCcknahme braucht es mindestens die Ebene dieser Stufe.", 403);
  }
  const by = opts.system ? "System" : v.callsign;
  const actor = opts.system ? null : v;
  const pens = await db.select().from(offenseRecordPenalty).where(eq(offenseRecordPenalty.recordId, recordId));
  await db.update(offenseRecord).set({ revokedAt: now, revokedById: (_d = actor == null ? void 0 : actor.id) != null ? _d : null }).where(eq(offenseRecord.id, recordId));
  const specials = await db.select().from(specialTime).where(and(eq(specialTime.offenseRecordId, recordId), sql`${specialTime.hours} < 0`));
  for (const x of specials) {
    await db.insert(specialTime).values({ memberId, kind: x.kind, areaId: x.areaId, hours: -Number(x.hours), reason: `R\xFCcknahme Sanktion \u2013 ${offName}`.slice(0, 512), byId: (_e = actor == null ? void 0 : actor.id) != null ? _e : null, offenseRecordId: recordId, at: now });
  }
  await db.update(sanctionManual).set({ revokedAt: now }).where(and(eq(sanctionManual.offenseRecordId, recordId), isNull(sanctionManual.revokedAt)));
  await db.update(rankLock).set({ revokedAt: now }).where(and(eq(rankLock.offenseRecordId, recordId), isNull(rankLock.revokedAt)));
  for (const p of pens) {
    const fx = (_f = p.effects) != null ? _f : {};
    if (fx.expel) await reinstateMember(db, actor, memberId, by);
    const dg = fx.degrade;
    if (dg) {
      const [mm] = await db.select({ rankId: member.rankId }).from(member).where(eq(member.id, memberId));
      const ranks = await loadRanks(db);
      const name = (id) => {
        var _a2, _b2;
        return id ? (_b2 = (_a2 = ranks.byId.get(id)) == null ? void 0 : _a2.name) != null ? _b2 : "\u2014" : "\u2014";
      };
      if ((mm == null ? void 0 : mm.rankId) === dg.toRankId && dg.fromRankId) {
        await promote(db, actor, memberId, { toRankId: dg.fromRankId, kind: "regular", reason: `R\xFCcknahme Sanktion \u2013 ${offName}`, label: "R\xFCcknahme der Degradierung", by, date: today(now) }, { skipChecks: true });
        await db.update(member).set({ lastPromotionOn: dg.lastPromotionOn }).where(eq(member.id, memberId));
        if (dg.toCareerId != null && dg.fromCareerId != null) {
          const [now2] = await db.select({ careerId: member.careerId }).from(member).where(eq(member.id, memberId));
          if ((now2 == null ? void 0 : now2.careerId) === dg.toCareerId) await changeCareer(db, actor, memberId, dg.toCareerId, dg.fromCareerId, `R\xFCcknahme Sanktion \u2013 ${offName}`, by);
        }
      } else {
        await logRecord(db, memberId, "SANKTION", `Degradierung nicht zur\xFCckgenommen: Rang wurde seitdem ge\xE4ndert (${name(dg.fromRankId)} \u2192 ${name(dg.toRankId)} \u2192 ${name(mm == null ? void 0 : mm.rankId)}) \u2013 bitte von Hand pr\xFCfen \xB7 durch ${by}`, actor, void 0, rec.operationId);
      }
    }
  }
  await logRecord(db, memberId, "SANKTION", `Sanktion zur\xFCckgenommen: ${offName} (Stufe ${rec.stage}) \xB7 durch ${by}`, actor, void 0, rec.operationId);
  if (actor) await db.insert(auditLog).values({ actorId: actor.id, action: "offense.revoke", entity: "offense_record", entityId: String(recordId), data: { memberId } });
}
async function offenseMessageOf(db, memberId, recordId) {
  var _a, _b, _c, _d, _e, _f;
  const [rec] = await db.select({
    id: offenseRecord.id,
    offenseId: offenseRecord.offenseId,
    stage: offenseRecord.stage,
    reason: offenseRecord.reason,
    byId: offenseRecord.byId,
    byName: offenseRecord.byName,
    missionTitle: mission.title,
    missionStart: mission.startsAt,
    opTitle: operation.title,
    opDate: operation.date
  }).from(offenseRecord).leftJoin(mission, eq(mission.id, offenseRecord.missionId)).leftJoin(operation, eq(operation.id, offenseRecord.operationId)).where(and(eq(offenseRecord.id, recordId), eq(offenseRecord.memberId, memberId)));
  if (!rec) return "";
  const { matrix, names, ranks } = await penaltyNames(db);
  const [who] = await db.select({ callsign: member.callsign }).from(member).where(eq(member.id, memberId));
  const pens = await db.select({ code: penalty.code, params: offenseRecordPenalty.params }).from(offenseRecordPenalty).innerJoin(penalty, eq(penalty.id, offenseRecordPenalty.penaltyId)).where(eq(offenseRecordPenalty.recordId, recordId));
  let by = { callsign: rec.byName || "\u2014" };
  if (rec.byId) {
    const [b] = await db.select({ callsign: member.callsign, rankId: member.rankId }).from(member).where(eq(member.id, rec.byId));
    const [post$1] = await db.select({ name: post.name }).from(memberPost).innerJoin(post, eq(post.id, memberPost.postId)).where(eq(memberPost.memberId, rec.byId)).orderBy(asc(post.sort)).limit(1);
    if (b) by = { callsign: b.callsign, rank: b.rankId ? (_b = (_a = ranks.byId.get(b.rankId)) == null ? void 0 : _a.name) != null ? _b : null : null, post: (_c = post$1 == null ? void 0 : post$1.name) != null ? _c : null };
  }
  const title = rec.missionTitle ? `${rec.missionTitle} (${formatGermanDate(berlinDate(rec.missionStart))})` : rec.opTitle ? `${rec.opTitle} (${formatGermanDate(rec.opDate)})` : null;
  const list = pens.map((p) => {
    var _a2;
    return { ...(_a2 = p.params) != null ? _a2 : {}, code: p.code };
  });
  return offenseMessage({
    name: (_d = who == null ? void 0 : who.callsign) != null ? _d : "",
    offense: (_f = (_e = matrix.offenses.find((o) => o.id === rec.offenseId)) == null ? void 0 : _e.name) != null ? _f : "Vergehen",
    stage: rec.stage,
    missionTitle: title,
    reason: rec.reason,
    penalties: list.filter((p) => p.code !== "VW").map((p) => penaltyText(p, names)),
    onlyWarning: list.length > 0 && list.every((p) => p.code === "VW"),
    by
  });
}
async function syncAutoOffense(db, operationId, memberId, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e;
  const [op] = await db.select({ id: operation.id, type: operation.type, title: operation.title, date: operation.date, startsAt: operation.startsAt, endsAt: operation.endsAt, duration: operation.durationHours, missionId: operation.missionId }).from(operation).where(eq(operation.id, operationId));
  if (!op) return;
  const [a] = await db.select({ status: absence.status }).from(absence).innerJoin(aar, eq(aar.id, absence.aarId)).where(and(eq(aar.operationId, operationId), eq(absence.memberId, memberId)));
  const auto = await db.select({ id: offenseRecord.id }).from(offenseRecord).where(and(eq(offenseRecord.memberId, memberId), eq(offenseRecord.operationId, operationId), isNull(offenseRecord.byId), eq(offenseRecord.byName, SYSTEM), isNull(offenseRecord.revokedAt)));
  if ((a == null ? void 0 : a.status) !== "unexcused") {
    for (const r of auto) await revokeOffense(db, null, memberId, r.id, { system: true }, now);
    return;
  }
  if (auto.length) return;
  const source = op.type === "drill" ? "drill_absence" : op.type === "training" ? "training_absence" : null;
  if (!source) return;
  const [matrix, { matrix: cfg }, recs, master] = await Promise.all([loadMatrix(db), sanctionSettings(db), recordsOf(db, [memberId]), loadMaster(db)]);
  const o = matrix.offenses.find((x) => x.autoSource === source);
  if (!o) return;
  const stage = offenseStage(recs.map(recInput), o.id, cfg, now.getTime());
  const st = (_a = o.stages[stage - 1]) != null ? _a : o.stages[0];
  const dur = op.duration != null && Number(op.duration) > 0 ? Number(op.duration) : op.startsAt && op.endsAt ? Math.max(0, (op.endsAt.getTime() - op.startsAt.getTime()) / 36e5) || 4 : 4;
  const trainingArea = op.missionId ? (_c = (_b = (await db.select({ areaId: missionTraining.areaId }).from(missionTraining).where(eq(missionTraining.missionId, op.missionId)))[0]) == null ? void 0 : _b.areaId) != null ? _c : null : null;
  const pens = autoPenaltyParams(st.auto, { durationHours: dur, trainingAreaId: trainingArea, mainAreaId: (_e = (_d = master.areas[0]) == null ? void 0 : _d.id) != null ? _e : 0 });
  const mtitle = `${op.title} (${formatGermanDate(op.date)})`;
  const [res] = await db.insert(offenseRecord).values({
    memberId,
    offenseId: o.id,
    stage,
    at: now,
    byId: null,
    byName: SYSTEM,
    reason: `Automatisch: unentschuldigt gefehlt bei ${mtitle}`,
    operationId,
    missionId: op.missionId
  });
  const recordId = res.insertId;
  await applyPenalties(db, null, SYSTEM, memberId, recordId, o.name, pens, now);
  const { names } = await penaltyNames(db);
  await logRecord(db, memberId, "SANKTION", `Matrix: ${o.name} \u2013 Stufe ${stage} (+${stagePoints(cfg, stage)} Punkte)${pens.length ? ` \u2013 ${pens.map((p) => penaltyText(p, names)).join("; ")}` : ""} \xB7 automatisch`, null, void 0, operationId);
}
async function syncAutoOffensesOf(db, operationId, memberIds, now = /* @__PURE__ */ new Date()) {
  for (const id of [...new Set(memberIds)]) await syncAutoOffense(db, operationId, id, now);
}
async function absenceAlerts(db, now = /* @__PURE__ */ new Date()) {
  const { alert } = await sanctionSettings(db);
  if (!alert.types.length) return [];
  const members = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn)));
  const ops = await db.select({ id: operation.id, type: operation.type, title: operation.title, date: operation.date, startsAt: operation.startsAt }).from(operation).where(inArray(operation.type, alert.types));
  if (!ops.length) return [];
  const opIds = ops.map((o) => o.id);
  const [parts, abs, acks] = await Promise.all([
    db.select({ memberId: participation.memberId, operationId: participation.operationId }).from(participation).where(inArray(participation.operationId, opIds)),
    db.select({ memberId: absence.memberId, operationId: aar.operationId, status: absence.status }).from(absence).innerJoin(aar, eq(aar.id, absence.aarId)).where(inArray(aar.operationId, opIds)),
    db.select().from(absenceAck)
  ]);
  const opById = new Map(ops.map((o) => [o.id, o]));
  const out = [];
  for (const m of members) {
    const ev = /* @__PURE__ */ new Map();
    const add = (opId, state) => {
      const o = opById.get(opId);
      if (!o) return;
      ev.set(opId, { operationId: o.id, at: opStart(o), title: o.title, date: formatGermanDate(o.date), type: o.type, state });
    };
    for (const p of parts) if (p.memberId === m.id) add(p.operationId, "present");
    for (const a of abs) if (a.memberId === m.id) add(a.operationId, a.status);
    const res = absenceAlert(m.callsign, [...ev.values()], alert, now.getTime());
    if (!res) continue;
    if (acks.some((x) => x.memberId === m.id && x.signature === res.signature)) continue;
    out.push({ memberId: m.id, name: m.callsign, ...res });
  }
  return out;
}
async function ackAbsenceAlert(db, actor, memberId, signature) {
  await db.insert(absenceAck).values({ memberId, signature: signature.slice(0, 128), ackedById: actor.id }).onDuplicateKeyUpdate({ set: { ackedById: actor.id } });
}
function seesAbsenceAlerts(p) {
  return p.includes("person.sanction") || ["sanc.kpf", "sanc.stv", "sanc.zeus", "sanc.zgf"].some((k) => p.includes(k));
}
async function decayOffenses(db, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const { matrix: cfg } = await sanctionSettings(db);
  const open = await db.select({ memberId: offenseRecord.memberId }).from(offenseRecord).where(and(isNull(offenseRecord.revokedAt), isNull(offenseRecord.decayedAt))).groupBy(offenseRecord.memberId);
  if (!open.length) return 0;
  const [matrix, recs] = await Promise.all([loadMatrix(db), recordsOf(db, open.map((o) => o.memberId))]);
  let n = 0;
  for (const { memberId } of open) {
    const mine = recs.filter((r) => r.memberId === memberId);
    const d = offenseDecay(mine.map(recInput), cfg, now.getTime());
    for (const r of mine) {
      const gone = d.goneAt.get(r.id);
      if (r.revokedAt || r.decayedAt || gone == null) continue;
      await db.update(offenseRecord).set({ decayedAt: new Date(gone) }).where(and(eq(offenseRecord.id, r.id), isNull(offenseRecord.decayedAt)));
      const name = (_b = (_a = matrix.offenses.find((o) => o.id === r.offenseId)) == null ? void 0 : _a.name) != null ? _b : "Vergehen";
      await logRecord(db, memberId, "SANKTION", `Sanktionspunkte abgebaut: ${name} (Stufe ${r.stage}) vom ${formatGermanDate(berlinDate(r.at))} \xB7 automatisch`, null, berlinDate(new Date(gone)), r.operationId);
      n++;
    }
  }
  return n;
}
const fmtD = (ms) => Number.isFinite(ms) ? formatGermanDate(berlinDate(new Date(ms))) : "auf Weiteres";
async function sanctionBox(db, memberId, now = /* @__PURE__ */ new Date()) {
  const master = await loadMaster(db);
  const [st, { rules }] = await Promise.all([sanctionStates(db, [memberId], { master }), sanctionSettings(db)]);
  const S = st.get(memberId);
  const t = now.getTime();
  let act = S.state.list.filter((w) => w.s <= t && t < w.e);
  act = act.filter((w) => w.kind !== "wait" || !act.some((o) => {
    var _a, _b, _c, _d;
    return o !== w && o.kind === "wait" && ((_a = o.hours) != null ? _a : 0) >= ((_b = w.hours) != null ? _b : 0) && o.e >= w.e && (((_c = o.hours) != null ? _c : 0) > ((_d = w.hours) != null ? _d : 0) || o.e > w.e || act.indexOf(o) < act.indexOf(w));
  }));
  const active = act.sort((a, b) => a.e - b.e).map((w) => {
    var _a;
    return {
      kind: w.kind,
      text: w.kind === "wait" ? `Wartezeit: +${fmtNum((_a = w.hours) != null ? _a : 0)} h nach \xD6ffnung der Anmeldung` : w.kind === "block" ? `Rollensperre: ${w.label}` : w.kind === "down" ? `Herabstufung: ${w.label}${w.mode === "revoke" ? " (Freigabe entzogen)" : " (eine Stufe)"}` : w.kind === "ban" ? "Event-Sperre: keine Anmeldung zu Missionen" : "Sperrung Uptiering: 1st/2nd UP gelten als nicht freigeschaltet",
      until: Number.isFinite(w.e) ? `bis ${fmtD(w.e)}` : "bis gen\xFCgend Events stattgefunden haben",
      src: w.src
    };
  });
  const first = firstRoleStageN(rules);
  const roles = [...S.state.roleCounts.entries()].map(([id, n]) => ({ role: master.roleName(id), n, danger: first != null && n >= first, next: nextRoleStageText(rules, n) })).sort((a, b) => a.role.localeCompare(b.role, "de"));
  const hist = [
    ...S.resets.map((r) => ({ ts: r.at, text: `Z\xE4hler zur\xFCckgesetzt${r.lift ? ", laufende Sanktionen aufgehoben" : ""} \xB7 durch ${r.by}` })),
    ...S.manual.filter((m) => !m.offenseRecordId).map((m) => {
      const ef = [];
      if (m.wait) ef.push(`Wartezeit +${fmtNum(m.wait.hours)} h f\xFCr ${m.wait.days} Tage`);
      if (m.block) ef.push(`Rollensperre ${m.block.label} f\xFCr ${m.block.days} Tage`);
      if (m.down) ef.push(`Herabstufung ${m.down.label} f\xFCr ${m.down.days} Tage`);
      return { ts: m.at, text: `Sanktion: ${m.why}${ef.length ? ` \u2013 ${ef.join(", ")}` : ""} \xB7 durch ${m.by}${m.revoked ? " (zur\xFCckgenommen)" : ""}` };
    })
  ].sort((a, b) => b.ts - a.ts).map((h) => ({ date: fmtD(h.ts), text: h.text }));
  const c = S.state.count;
  return {
    active,
    count: `${c} ${c === 1 ? "unentschuldigtes Fehlen" : "unentschuldigte Fehlen"}${S.state.total !== c ? ` seit dem letzten Zur\xFCcksetzen (insgesamt ${S.state.total})` : ""}`,
    countValue: c,
    stage: nextStageText(rules, c),
    roles,
    hist,
    absences: S.absences
  };
}
async function matrixBox(db, v, memberId, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f;
  const [{ matrix: cfg }, matrix, recs] = await Promise.all([sanctionSettings(db), loadMatrix(db), recordsOf(db, [memberId])]);
  const { names } = await penaltyNames(db);
  const d = offenseDecay(recs.map(recInput), cfg, now.getTime());
  const pens = recs.length ? await db.select({ recordId: offenseRecordPenalty.recordId, code: penalty.code, params: offenseRecordPenalty.params }).from(offenseRecordPenalty).innerJoin(penalty, eq(penalty.id, offenseRecordPenalty.penaltyId)).where(inArray(offenseRecordPenalty.recordId, recs.map((r) => r.id))) : [];
  const zeusOf = /* @__PURE__ */ new Map();
  const self = ownDossierLocked(v.id === memberId, v.isSuperuser);
  const rows = [];
  for (const r of [...recs].sort((a, b) => b.at.getTime() - a.at.getTime() || b.id - a.id)) {
    const o = matrix.offenses.find((x) => x.id === r.offenseId);
    const full = stagePoints(cfg, r.stage);
    const rem = (_a = d.remaining.get(r.id)) != null ? _a : full;
    const k = `${(_b = r.missionId) != null ? _b : ""}|${(_c = r.operationId) != null ? _c : ""}`;
    if (!zeusOf.has(k)) zeusOf.set(k, await isZeusOf(db, v.id, r));
    const need = (_e = (_d = o == null ? void 0 : o.stages[r.stage - 1]) == null ? void 0 : _d.level) != null ? _e : 4;
    const list = pens.filter((p) => p.recordId === r.id).map((p) => {
      var _a2;
      return { ...(_a2 = p.params) != null ? _a2 : {}, code: p.code };
    });
    rows.push({
      id: r.id,
      date: fmtD(r.at.getTime()),
      name: (_f = o == null ? void 0 : o.name) != null ? _f : "Vergehen",
      stage: `Stufe ${r.stage} \xB7 ${full} P.`,
      penalties: list.length ? list.map((p) => penaltyText(p, names)).join("; ") : r.imported ? "Import ohne Strafangabe" : "\u2014",
      by: r.byName || "\u2014",
      why: r.reason,
      state: r.revokedAt ? "ZUR\xDCCKGENOMMEN" : rem > 0 ? `AKTIV \xB7 noch ${rem} / ${full} P.` : `ABGEBAUT${d.goneAt.get(r.id) ? ` ${fmtD(d.goneAt.get(r.id))}` : ""}`,
      active: !r.revokedAt && rem > 0,
      canMessage: !r.imported,
      canRevoke: !self && !r.revokedAt && !r.imported && sanctionLevelOf(perms(v), zeusOf.get(k)) >= need
    });
  }
  return {
    rows,
    points: d.total,
    head: `${d.total} ${d.total === 1 ? "Punkt" : "Punkte"} \xB7 Warnung ab ${cfg.limit}${d.next ? ` \xB7 n\xE4chster Abbau ${fmtD(d.next)}` : ""}`,
    warn: d.total >= cfg.limit,
    limit: cfg.limit,
    rule: `Stufe 1 = ${cfg.points[0]}, Stufe 2 = ${cfg.points[1]}, Stufe 3 = ${cfg.points[2]} Punkte \xB7 Abbau: 1 Punkt je ${cfg.decayDays} Tage, \xE4ltester Eintrag zuerst \xB7 je Vergehen eine Stufe zur\xFCck nach ${cfg.stageDays} Tagen ohne erneutes gleiches Vergehen \xB7 ${cfg.escalation}\xD7 dieselbe Stufe eines Vergehens \u2192 n\xE4chste Stufe`
  };
}
async function matrixFormData(db, v, memberId, now = /* @__PURE__ */ new Date()) {
  const [matrix, master, ranks, recs, { matrix: cfg }] = await Promise.all([loadMatrix(db), loadMaster(db), loadRanks(db), recordsOf(db, [memberId]), sanctionSettings(db)]);
  const [m] = await db.select({ rankId: member.rankId }).from(member).where(eq(member.id, memberId));
  const cur = (m == null ? void 0 : m.rankId) ? ranks.byId.get(m.rankId) : null;
  const lower = cur ? [...ranks.byId.values()].filter((r) => lowerRank(cur, r)).sort((a, b) => Number(b.trackId === cur.trackId) - Number(a.trackId === cur.trackId) || b.trackSort - a.trackSort || b.sort - a.sort).map((r) => ({ id: r.id, name: r.name, track: r.trackName, careerChange: r.careerId !== cur.careerId })) : [];
  const [upcoming, past] = await Promise.all([
    db.select({ id: mission.id, title: mission.title, startsAt: mission.startsAt }).from(mission).where(and(eq(mission.status, "published"), sql`${mission.startsAt} > ${now}`)).orderBy(asc(mission.startsAt)).limit(20),
    db.select({ id: operation.id, title: operation.title, date: operation.date }).from(operation).orderBy(desc(operation.date), desc(operation.id)).limit(12)
  ]);
  const R = recs.map(recInput);
  const zeusMissions = new Set((await db.select({ id: missionZeus.missionId }).from(missionZeus).where(eq(missionZeus.memberId, v.id))).map((x) => x.id));
  return {
    myLevel: sanctionLevelOf(perms(v)),
    anyZeus: zeusMissions.size > 0,
    points: offenseDecay(R, cfg, now.getTime()).total,
    limit: cfg.limit,
    pointsPerStage: cfg.points,
    offenses: matrix.offenses.map((o) => ({ id: o.id, name: o.name, auto: !!o.autoSource, stage: offenseStage(R, o.id, cfg, now.getTime()), stages: o.stages })),
    penalties: matrix.penalties,
    missions: [
      ...upcoming.map((x) => ({ value: `m:${x.id}`, label: `${x.title} \xB7 ${formatGermanDate(berlinDate(x.startsAt))}` })),
      ...past.map((x) => ({ value: `o:${x.id}`, label: `${x.title} \xB7 ${formatGermanDate(x.date)} (vergangen)` }))
    ],
    areas: master.areas.map((a) => ({ id: a.id, name: a.name })),
    roles: master.roleList.filter((r) => !r.disabled).map((r) => ({ id: r.id, name: r.name })),
    lowerRanks: lower
  };
}
async function absenceRecordRows(db, memberId) {
  const rows = await db.select({ id: absence.id, status: absence.status, reason: absence.reason, roleLabel: absence.roleLabel, roleId: absence.roleId, title: operation.title, date: operation.date, operationId: operation.id, by: member.callsign }).from(absence).innerJoin(aar, eq(aar.id, absence.aarId)).innerJoin(operation, eq(operation.id, aar.operationId)).leftJoin(member, eq(member.id, absence.byId)).where(and(eq(absence.memberId, memberId), eq(absence.status, "unexcused")));
  return rows.map((r) => ({
    id: -r.id,
    date: r.date,
    kind: "FEHLEN",
    text: `Unentschuldigt gefehlt: ${r.title}${r.roleLabel ? ` (${r.roleLabel})` : ""}${r.reason ? ` \u2013 ${r.reason}` : ""}${r.by ? ` \xB7 erfasst durch ${r.by}` : ""}`,
    operationId: r.operationId
  }));
}
async function mayOpenMatrix(db, v) {
  if (sanctionLevelOf(perms(v)) > 0 || perms(v).includes("person.sanctions")) return true;
  return (await db.select({ id: missionZeus.missionId }).from(missionZeus).where(eq(missionZeus.memberId, v.id)).limit(1)).length > 0;
}

async function loadMaster(db) {
  const [roles, areas, transfers, rules, targets, limits, limitRoles, dlcs] = await Promise.all([
    db.select().from(role).orderBy(asc(role.sort), asc(role.name)),
    db.select().from(area).orderBy(asc(area.sort)),
    db.select().from(areaTransfer),
    db.select().from(unlockRule).orderBy(asc(unlockRule.sort)),
    db.select().from(unlockRuleTarget),
    db.select().from(slotLimit).orderBy(asc(slotLimit.sort)),
    db.select().from(slotLimitRole),
    db.select().from(catalogDlc).orderBy(asc(catalogDlc.sort))
  ]);
  const roleList = roles.map((r) => ({ id: r.id, name: r.name, slug: r.slug, areaId: r.areaId, hint: r.hint, baseUnlock: r.baseUnlock, disabled: r.disabled, sort: r.sort }));
  const roleMap = new Map(roleList.map((r) => [r.id, r]));
  const areaRows = areas.map((a) => ({
    id: a.id,
    code: a.code,
    name: a.name,
    color: a.color,
    transfers: transfers.filter((t) => t.fromAreaId === a.id).map((t) => ({ toAreaId: t.toAreaId, factor: Number(t.factor) }))
  }));
  const areaMap = new Map(areaRows.map((a) => [a.id, a]));
  return {
    roles: roleMap,
    roleList,
    areas: areaRows,
    rules: rules.map((r) => ({ id: r.id, ifRoleId: r.ifRoleId, ifLevels: parseLevels(r.ifLevels), thenLevel: r.thenLevel, thenRoleIds: targets.filter((t) => t.ruleId === r.id).map((t) => t.roleId) })),
    limits: limits.map((l) => ({ id: l.id, scope: l.scope, perRole: l.perRole, min: l.min, max: l.max, note: l.note, roleIds: limitRoles.filter((x) => x.limitId === l.id).map((x) => x.roleId) })),
    dlcs: new Map(dlcs.map((d) => [d.id, d.name])),
    baseRoleIds: new Set(roleList.filter((r) => r.baseUnlock && !r.disabled).map((r) => r.id)),
    roleName: (id) => {
      var _a, _b;
      return (_b = (_a = roleMap.get(id)) == null ? void 0 : _a.name) != null ? _b : "Unbekannte Rolle";
    },
    roleMatch: (id, re) => {
      var _a, _b;
      return [(_a = roleMap.get(id)) == null ? void 0 : _a.name, (_b = roleMap.get(id)) == null ? void 0 : _b.slug].some((x) => x !== void 0 && re.test(x));
    },
    areaName: (id) => {
      var _a, _b;
      return (_b = (_a = areaMap.get(id)) == null ? void 0 : _a.code) != null ? _b : "\u2013";
    }
  };
}
async function loadUnlockCodes(db, master, memberIds, opts = {}) {
  const ids = [...new Set(memberIds)];
  const [rows, adjust] = await Promise.all([
    ids.length ? db.select().from(unlock).where(inArray(unlock.memberId, ids)) : [],
    opts.at && ids.length ? sanctionAdjusters(db, ids, opts.at, master) : /* @__PURE__ */ new Map()
  ]);
  const own = /* @__PURE__ */ new Map();
  for (const r of rows) {
    if (!own.has(r.memberId)) own.set(r.memberId, /* @__PURE__ */ new Map());
    own.get(r.memberId).set(r.roleId, r.level);
  }
  const cache = /* @__PURE__ */ new Map();
  return (memberId, roleId) => {
    var _a;
    const k = `${memberId}:${roleId}`;
    let c = cache.get(k);
    if (!c) {
      const ctx = { own: (_a = own.get(memberId)) != null ? _a : /* @__PURE__ */ new Map(), baseRoleIds: master.baseRoleIds, rules: master.rules, adjust: adjust.get(memberId) };
      c = deriveUnlock(ctx, roleId).code;
      cache.set(k, c);
    }
    return c;
  };
}
function approvalContext(master) {
  return { limits: master.limits, roleName: master.roleName, areaName: master.areaName, stdArea: (id) => {
    var _a, _b;
    return (_b = (_a = master.roles.get(id)) == null ? void 0 : _a.areaId) != null ? _b : 0;
  } };
}
async function loadMissionState(db, missionId) {
  var _a;
  const [m] = await db.select().from(mission).where(eq(mission.id, missionId));
  if (!m) return null;
  const [groups, assignments, zeus, ups, dlcs, signups, approval] = await Promise.all([
    loadSlotList(db, { missionId }),
    db.select().from(slotAssignment).where(eq(slotAssignment.missionId, missionId)),
    db.select().from(missionZeus).where(eq(missionZeus.missionId, missionId)).orderBy(asc(missionZeus.position)),
    db.select().from(missionUptier).where(eq(missionUptier.missionId, missionId)).orderBy(asc(missionUptier.stage)),
    db.select().from(missionDlc).where(eq(missionDlc.missionId, missionId)),
    db.select().from(signup).where(eq(signup.missionId, missionId)),
    db.select().from(missionApproval).where(eq(missionApproval.missionId, missionId))
  ]);
  const ref = m.sourceTeamSetId ? await loadSlotList(db, { teamSetId: m.sourceTeamSetId }) : null;
  const slotIdOf = /* @__PURE__ */ new Map();
  const keyOfSlot = /* @__PURE__ */ new Map();
  for (const g of groups) {
    g.slots.forEach((x, i) => {
      slotIdOf.set(slotKey(g.key, i), x.id);
      keyOfSlot.set(x.id, slotKey(g.key, i));
    });
  }
  const rows = [];
  const assignment = {};
  for (const a of assignments) {
    const key = keyOfSlot.get(a.slotId);
    if (!key) continue;
    assignment[key] = a.memberId;
    rows.push({ key, slotId: a.slotId, memberId: a.memberId, zeusConfirmed: !!a.zeusConfirmedAt, random: a.random });
  }
  const fixedOnZeus = groups.flatMap((g) => g.slots).filter((x) => x.fixedMemberId);
  const zeusRoleIds = fixedOnZeus.length ? new Set((await db.select({ id: role.id, name: role.name, slug: role.slug }).from(role).where(inArray(role.id, [...new Set(fixedOnZeus.map((x) => x.roleId))]))).filter((r) => /zeus/i.test(r.name) || /zeus/i.test(r.slug)).map((r) => r.id)) : /* @__PURE__ */ new Set();
  const zeusIds = [.../* @__PURE__ */ new Set([...zeus.map((z2) => z2.memberId), ...fixedOnZeus.filter((x) => zeusRoleIds.has(x.roleId)).map((x) => x.fixedMemberId)])];
  const day = berlinDate(m.startsAt);
  const leaves = await db.select({ memberId: leave.memberId, fromOn: leave.fromOn, toOn: leave.toOn, status: leave.status }).from(leave).where(eq(leave.status, "approved"));
  const onLeave = new Set(leaves.filter((l) => isOnLeave([l], day)).map((l) => l.memberId));
  return {
    m,
    groups,
    assignment,
    assignments: rows,
    slotIdOf,
    keyOfSlot,
    zeusIds,
    ups: ups.map((u) => u.at),
    dlcIds: dlcs.map((d) => d.dlcId),
    signups: new Map(signups.map((x) => [x.memberId, { status: x.status, comment: x.comment }])),
    onLeave,
    approval: (_a = approval[0]) != null ? _a : null,
    ref
  };
}
function signupOf(st, memberId) {
  var _a, _b;
  return (_b = (_a = st.signups.get(memberId)) == null ? void 0 : _a.status) != null ? _b : st.onLeave.has(memberId) ? "leave" : null;
}
function missionPending(st, master) {
  var _a, _b;
  const issues = approvalIssues(st.groups, st.m.limitsOverridden, st.ref, approvalContext(master));
  return pendingState(issues, (_b = (_a = st.approval) == null ? void 0 : _a.approvedKeys) != null ? _b : null);
}
async function buildSlotting(db, st, master, extraMembers = [], now = /* @__PURE__ */ new Date()) {
  const members = [...Object.values(st.assignment), ...extraMembers, ...st.groups.flatMap((g) => g.slots.map((x) => x.fixedMemberId).filter((x) => !!x))];
  const codeOf = await loadUnlockCodes(db, master, members, { at: st.m.startsAt });
  return new Slotting({
    groups: st.groups,
    assignment: st.assignment,
    zeusConfirmed: new Set(st.assignments.filter((a) => a.zeusConfirmed).map((a) => a.key)),
    upsPassed: upsPassed(st.ups, now),
    codeOf,
    signupOf: (id) => signupOf(st, id),
    isBaseRole: (id) => master.baseRoleIds.has(id)
  });
}
function canManageMission(st, viewer) {
  return viewer.permissions.includes("mission.manage") || st.zeusIds.includes(viewer.memberId) || st.m.builderId === viewer.memberId;
}
function canEditParticipation(st, viewer) {
  return canManageMission(st, viewer) || viewer.permissions.includes("mission.create");
}
async function lastRejection(db, missionId) {
  const [r] = await db.select({ reason: missionRejection.reason, at: missionRejection.rejectedAt, by: member.callsign }).from(missionRejection).leftJoin(member, eq(member.id, missionRejection.rejectedById)).where(eq(missionRejection.missionId, missionId)).orderBy(desc(missionRejection.id)).limit(1);
  return r != null ? r : null;
}
async function memberNames(db, ids) {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return /* @__PURE__ */ new Map();
  const rows = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, uniq));
  return new Map(rows.map((r) => [r.id, r.callsign]));
}

async function trainerFactor(db) {
  const [r] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, "trainerFactor"));
  return trainerFactorOf(r == null ? void 0 : r.value);
}
async function pendingAars(db, opts = {}) {
  var _a;
  const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
  const rows = await db.select({ id: mission.id, title: mission.title, type: mission.type, startsAt: mission.startsAt, endsAt: mission.endsAt, zeusId: missionZeus.memberId }).from(mission).leftJoin(missionZeus, and(eq(missionZeus.missionId, mission.id), eq(missionZeus.position, 1))).leftJoin(operation, eq(operation.missionId, mission.id)).where(and(eq(mission.status, "published"), lte(mission.endsAt, now), isNull(operation.id))).orderBy(asc(mission.endsAt));
  return rows.filter((r) => opts.hauptzeusId == null || r.zeusId === opts.hauptzeusId).map((r) => {
    const d = aarDueState(r.type, r.endsAt, now);
    return { id: r.id, title: r.title, type: r.type, typeLabel: eventTypeLabel(r.type), endsAt: r.endsAt, deadline: d.deadline, overdue: d.overdue, msLeft: d.msLeft };
  });
}
async function aarBlock(db, memberId, now = /* @__PURE__ */ new Date()) {
  var _a;
  return (_a = (await pendingAars(db, { hauptzeusId: memberId, now })).find((x) => x.overdue)) != null ? _a : null;
}
async function drillCandidates(db, st) {
  const people = await db.select({ id: member.id, exempt: career.exemptFromDrills }).from(member).leftJoin(career, eq(career.id, member.careerId)).where(and(eq(member.kind, "person"), isNull(member.dischargedOn)));
  const req = await db.select().from(drillAbsenceRequest).where(eq(drillAbsenceRequest.missionId, st.m.id));
  return people.map((p) => {
    var _a, _b, _c, _d;
    return {
      memberId: p.id,
      exempt: !!p.exempt,
      signup: (_b = (_a = st.signups.get(p.id)) == null ? void 0 : _a.status) != null ? _b : null,
      comment: (_d = (_c = st.signups.get(p.id)) == null ? void 0 : _c.comment) != null ? _d : "",
      onLeave: st.onLeave.has(p.id),
      request: (() => {
        const r = req.find((x) => x.memberId === p.id);
        return r ? { status: r.status, decisionReason: r.decisionReason } : null;
      })()
    };
  });
}
const hm = (d) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
function slotLabelOf(st, key, roleName) {
  const g = st.groups.find((x) => x.key === key.slice(0, key.lastIndexOf(":")));
  const sl = g == null ? void 0 : g.slots[Number(key.slice(key.lastIndexOf(":") + 1))];
  return g && sl ? `${groupShortName(g.name)} \u2013 ${roleName(sl.roleId)}` : "";
}
async function aarPromotionData(db, memberIds, now) {
  const { inputs, avg, areas } = await promotionInputs(db, memberIds, now);
  return { avg, today: berlinDate(now), areas, inputs: [...inputs.values()].filter((i) => i.next) };
}
async function aarForm(db, missionId, v, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d;
  const st = await loadMissionState(db, missionId);
  if (!st) return null;
  const may = canManageMission(st, { memberId: v.id, permissions: v.permissions });
  const [op] = await db.select({ id: operation.id }).from(operation).where(eq(operation.missionId, missionId));
  const master = await loadMaster(db);
  const members = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign));
  const planned = Object.entries(st.assignment).map(([key, memberId]) => {
    const g = st.groups.find((x) => x.key === key.slice(0, key.lastIndexOf(":")));
    const sl = g.slots[Number(key.slice(key.lastIndexOf(":") + 1))];
    return { key, slotId: sl.id, memberId, roleId: sl.roleId, roleLabel: slotLabelOf(st, key, master.roleName) };
  });
  const plans = await db.select({ id: promotionPlan.id, memberId: promotionPlan.memberId, toRank: rank.name, by: member.callsign }).from(promotionPlan).innerJoin(rank, eq(rank.id, promotionPlan.toRankId)).leftJoin(member, eq(member.id, promotionPlan.createdById)).where(eq(promotionPlan.status, "planned"));
  const due = aarDueState(st.m.type, st.m.endsAt, now);
  return {
    missionId,
    type: st.m.type,
    title: st.m.title,
    open: due.due && !op && st.m.status === "published",
    published: !!op,
    operationId: (_a = op == null ? void 0 : op.id) != null ? _a : null,
    mayEdit: may,
    deadline: due.deadline,
    overdue: due.overdue,
    defaults: { start: hm(st.m.startsAt), end: hm(aarDefaultEnd(st.m, st.m.abortHours)) },
    /* Vorzeitig beendet bzw. abgebrochen (Vorschlag aus „Mission beenden“, im AAR änderbar) */
    end: {
      early: !!st.m.plannedEndsAt,
      plannedEnd: st.m.plannedEndsAt ? hm(st.m.plannedEndsAt) : hm(st.m.endsAt),
      actualEnd: hm(st.m.endsAt),
      aborted: !!st.m.abortedAt,
      reason: st.m.abortReason,
      hours: st.m.abortHours,
      options: abortHoursFor(st.m.type).map((x) => ({ key: x.key, label: x.label, hint: x.hint })),
      kiAreaId: promotionAreas(master.areas).ki
    },
    trainerFactor: await trainerFactor(db),
    trainerId: st.m.type === "training" ? (_d = (_c = (_b = (await db.select({ id: missionTraining.trainerId }).from(missionTraining).where(eq(missionTraining.missionId, missionId)))[0]) == null ? void 0 : _b.id) != null ? _c : st.zeusIds[0]) != null ? _d : null : null,
    members,
    planned,
    /* Slots für „Nachslotten“ und Umsetzen; ausgeschaltete Gruppen gehören nicht zur Mission */
    groups: st.groups.filter((g) => g.mode !== "off").map((g) => ({
      id: g.id,
      name: g.name,
      slots: g.slots.map((x, i) => ({ slotId: x.id, key: slotKey(g.key, i), roleId: x.roleId, areaId: x.areaId, label: `${groupShortName(g.name)} \u2013 ${master.roleName(x.roleId)}` }))
    })),
    roles: master.roleList.filter((r) => !r.disabled).map((r) => ({ id: r.id, name: r.name, areaId: r.areaId })),
    areas: master.areas.map((a) => ({ id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers })),
    drill: st.m.type === "drill" ? await drillCandidates(db, st) : [],
    plans: plans.map((p) => {
      var _a2;
      return { id: p.id, memberId: p.memberId, toRank: p.toRank, by: (_a2 = p.by) != null ? _a2 : "" };
    }),
    /* Wer die Mission leitet, darf Beförderungen immer aussprechen und vorschlagen (GR-05) */
    canPronounce: v.permissions.includes("promo.propose") || may,
    canPropose: v.permissions.includes("promo.propose") || may,
    promo: promotionEventType(st.m.type) ? await aarPromotionData(db, members.map((x) => x.id), now) : null
  };
}
const round2 = (n) => Math.round(n * 100) / 100;
async function publishAar(db, v, missionId, input, now = /* @__PURE__ */ new Date()) {
  return db.transaction(async (tx) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    const [row] = await tx.select({ id: mission.id }).from(mission).where(eq(mission.id, missionId)).for("update");
    if (!row) throw new ServiceError("Mission nicht gefunden.", 404);
    const st = await loadMissionState(tx, missionId);
    if (!canManageMission(st, { memberId: v.id, permissions: v.permissions })) throw new ServiceError("Den AAR schreiben Hauptzeus, Missionsbauer und \u201EAlle Missionen verwalten\u201C.", 403);
    if (st.m.status !== "published") throw new ServiceError("Die Mission ist nicht ver\xF6ffentlicht oder schon archiviert.", 409);
    if (now < st.m.endsAt) throw new ServiceError("Der AAR \xF6ffnet erst nach Missionsende.", 409);
    const [dupe] = await tx.select({ id: operation.id }).from(operation).where(eq(operation.missionId, missionId));
    if (dupe) throw new ServiceError("F\xFCr diese Mission gibt es schon einen AAR.", 409);
    const master = await loadMaster(tx);
    const type = st.m.type;
    const day = berlinDate(st.m.startsAt);
    let win;
    try {
      win = aarWindow(day, input.start, input.end);
    } catch {
      throw new ServiceError("Bitte Beginn und Ende als Uhrzeit eintragen.", 400);
    }
    const abortOpts = abortHoursFor(type).map((x) => x.key);
    const abort = input.abort ? { hours: input.abort.hours, reason: input.abort.reason.trim().slice(0, 512) } : null;
    if (abort && abortOpts.length && (!abort.hours || !abortOpts.includes(abort.hours))) throw new ServiceError("Abgebrochen: Bitte w\xE4hlen, wie die Stunden gutgeschrieben werden.", 400);
    if (abort && !abortOpts.length) abort.hours = "none";
    const c = aarCredit(type, input.start, input.end, input.factor, false, (_a = abort == null ? void 0 : abort.hours) != null ? _a : null);
    const kiArea = (abort == null ? void 0 : abort.hours) === "core_inf" ? promotionAreas(master.areas).ki : null;
    const tf = await trainerFactor(tx);
    const slotById = /* @__PURE__ */ new Map();
    for (const g of st.groups) g.slots.forEach((x, i) => slotById.set(x.id, { key: slotKey(g.key, i), groupId: g.id, roleId: x.roleId, areaId: x.areaId }));
    const memberIds = [...new Set(input.seats.map((x) => x.memberId))];
    if (memberIds.length !== input.seats.length) throw new ServiceError("Eine Person steht doppelt in der Anwesenheit.", 400);
    const usedSlots = /* @__PURE__ */ new Set();
    const known = memberIds.length ? await tx.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, memberIds)) : [];
    if (known.length !== memberIds.length) throw new ServiceError("Unbekanntes Mitglied in der Anwesenheit.", 400);
    for (const x of input.seats) {
      if (x.slotId != null) {
        if (!slotById.has(x.slotId)) throw new ServiceError("Unbekannter Slot in der Anwesenheit.", 400);
        if (usedSlots.has(x.slotId)) throw new ServiceError("Ein Slot ist doppelt besetzt.", 400);
        usedSlots.add(x.slotId);
      } else if (!x.newSlot || !st.groups.some((g) => g.id === x.newSlot.groupId) || !master.roles.has(x.newSlot.roleId)) {
        throw new ServiceError("Neuer Slot: Gruppe und Rolle w\xE4hlen.", 400);
      }
      if (x.areaId != null && !master.areas.some((a) => a.id === x.areaId)) throw new ServiceError("Unbekannter Bereich.", 400);
    }
    for (const q of input.extraTraining) {
      if (!master.areas.some((a) => a.id === q.areaId) || !(q.hours > 0)) throw new ServiceError("Zus\xE4tzliche Ausbildungszeit: Bereich und Stunden angeben.", 400);
    }
    const present = new Set(memberIds);
    const planned = Object.entries(st.assignment).map(([key, memberId]) => {
      const g = st.groups.find((x) => x.key === key.slice(0, key.lastIndexOf(":")));
      return { key, memberId, roleId: g.slots[Number(key.slice(key.lastIndexOf(":") + 1))].roleId, roleLabel: slotLabelOf(st, key, master.roleName) };
    });
    const plannedSet = new Set(planned.map((p) => p.memberId));
    const defaults = aarAbsentees({ type, present, planned, members: type === "drill" ? await drillCandidates(tx, st) : [] });
    const absences = defaults.map((d) => {
      const o = input.absences.find((a) => a.memberId === d.memberId);
      if (!o || d.status === "open") return d;
      return { ...d, status: o.status, reason: o.reason.trim().slice(0, 512) };
    });
    const names = new Map(known.map((k) => [k.id, k.callsign]));
    const allNames = new Map((await tx.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, [.../* @__PURE__ */ new Set([...plannedSet, ...st.zeusIds, ...absences.map((a) => a.memberId), v.id])]))).map((r) => [r.id, r.callsign]));
    for (const [k, n] of names) allNames.set(k, n);
    const nameOf = (id) => {
      var _a2;
      return (_a2 = allNames.get(id)) != null ? _a2 : "Ehemaliges Mitglied";
    };
    const [map] = st.m.mapId ? await tx.select({ name: catalogMap.name }).from(catalogMap).where(eq(catalogMap.id, st.m.mapId)) : [];
    const [opRes] = await tx.insert(operation).values({
      eventNo: st.m.eventNo,
      missionId,
      type,
      title: abort ? `${st.m.title} (abgebrochen)`.slice(0, 255) : st.m.title,
      date: day,
      startsAt: win.startsAt,
      endsAt: win.endsAt,
      mapName: (_b = map == null ? void 0 : map.name) != null ? _b : st.m.mapName,
      creditHours: c.operationCredit,
      durationHours: c.duration,
      offDutyCounted: false,
      builderId: st.m.builderId
    });
    const operationId = opRes.insertId;
    if (st.zeusIds.length) await tx.insert(operationZeus).values(st.zeusIds.map((id, i) => ({ operationId, position: i + 1, memberId: id, displayName: nameOf(id) })));
    const notes = [];
    const partial = [];
    const seatInfo = input.seats.map((x) => {
      var _a2, _b2, _c2, _d2;
      const sl = x.slotId != null ? slotById.get(x.slotId) : null;
      const roleId = sl ? sl.roleId : x.newSlot.roleId;
      const areaId = (_d2 = (_c2 = (_a2 = kiArea != null ? kiArea : x.areaId) != null ? _a2 : sl == null ? void 0 : sl.areaId) != null ? _c2 : (_b2 = master.roles.get(roleId)) == null ? void 0 : _b2.areaId) != null ? _d2 : master.areas[0].id;
      const timed = !!(x.from || x.to);
      const cr = timed ? partCredit(input.start, input.end, x.from, x.to, c.factor) : c.credit;
      if (timed && cr !== c.credit) partial.push(`${nameOf(x.memberId)} ${x.from || input.start}\u2013${x.to || input.end} (${fmtHours(cr)})`);
      return { ...x, roleId, areaId, credit: cr, timed: timed && cr !== c.credit };
    });
    if (seatInfo.length) {
      await tx.insert(participation).values(seatInfo.map((x) => ({
        operationId,
        memberId: x.memberId,
        roleId: x.roleId,
        roleName: master.roleName(x.roleId),
        areaId: x.areaId,
        creditHours: type === "training" ? null : x.timed ? x.credit : null,
        arrivedAt: attendanceInstant(day, input.start, x.from),
        leftAt: attendanceInstant(day, input.start, x.to),
        partial: x.timed
      })));
    }
    const trainerId = type === "training" ? (await tx.select({ id: missionTraining.trainerId, areaId: missionTraining.areaId }).from(missionTraining).where(eq(missionTraining.missionId, missionId)))[0] : void 0;
    const trBy = type === "training" ? (_d = (_c = trainerId == null ? void 0 : trainerId.id) != null ? _c : st.zeusIds[0]) != null ? _d : null : (_e = st.zeusIds[0]) != null ? _e : null;
    const trArea = (_f = trainerId == null ? void 0 : trainerId.areaId) != null ? _f : master.areas[0].id;
    const book = async (title, kind, areaId, hours, members) => {
      if (!(hours > 0) || !members.length) return;
      const [b] = await tx.insert(trainingBooking).values({ title, kind, areaId, trainerId: trBy, trainerName: trBy ? nameOf(trBy) : "", hours, date: day, operationId });
      await tx.insert(trainingCredit).values(members.map((m) => ({ bookingId: b.insertId, memberId: m })));
    };
    if (abort) notes.push(`Mission abgebrochen${abort.reason ? `: ${abort.reason}` : ""}${abortOpts.length && abort.hours ? ` \xB7 Stunden: ${abortHoursLabel(abort.hours)}` : ""}`);
    if (type === "training" && (abort == null ? void 0 : abort.hours) === "none") {
      notes.push("Ausbildung abgebrochen: keine Ausbildungszeit gutgeschrieben");
    } else if (type === "training") {
      const byHours = /* @__PURE__ */ new Map();
      for (const x of seatInfo) if (x.memberId !== trBy) byHours.set(x.credit, [...(_g = byHours.get(x.credit)) != null ? _g : [], x.memberId]);
      for (const [h, ms] of byHours) await book(st.m.title, "training", trArea, h, ms);
      const trH = round2(c.credit * tf);
      if (trBy) await book(`${st.m.title} (Ausbilder)`, "trainer", trArea, trH, [trBy]);
      notes.push(`Ausbildung: ${fmtHours(c.credit)} Ausbildungszeit im Bereich ${(_i = (_h = master.areas.find((a) => a.id === trArea)) == null ? void 0 : _h.name) != null ? _i : ""} f\xFCr alle Teilnehmer, der Ausbilder (${trBy ? nameOf(trBy) : "\u2014"}) erh\xE4lt ${fmtHours(trH)} (Faktor ${String(tf).replace(".", ",")}) \u2013 keine Einsatzzeit`);
    }
    const extra = type === "drill" || type === "training" ? input.extraTraining : [];
    const suffix = type === "training" ? " (zus\xE4tzlich)" : " (Man\xF6ver)";
    for (const q of extra) await book(st.m.title + suffix, "extra", q.areaId, round2(q.hours), seatInfo.map((x) => x.memberId));
    if (extra.length) notes.push(`Zus\xE4tzliche Ausbildungszeit f\xFCr alle Teilnehmer: ${extra.map((q) => {
      var _a2, _b2;
      return `${fmtHours(q.hours)} ${(_b2 = (_a2 = master.areas.find((a) => a.id === q.areaId)) == null ? void 0 : _a2.name) != null ? _b2 : ""}`;
    }).join(", ")}`);
    if (type === "off_duty") notes.push("Offduty: keine Zeiten gutgeschrieben (Freigabe in der Nachbearbeitung m\xF6glich)");
    else if ((abort == null ? void 0 : abort.hours) === "none") notes.push("Keine Einsatzzeit gutgeschrieben (abgebrochen)");
    else if (c.factor !== 1) notes.push(`Faktor ${String(c.factor).replace(".", ",")} auf die Missionszeit gutgeschrieben (${fmtHours(c.credit)})`);
    if (partial.length) notes.push(`Anteilige Einsatzzeit: ${partial.join(", ")}`);
    if (promotionEventType(type) && input.pronounce.length) {
      const plans = await tx.select({ id: promotionPlan.id, memberId: promotionPlan.memberId }).from(promotionPlan).where(and(inArray(promotionPlan.id, input.pronounce), eq(promotionPlan.status, "planned")));
      for (const p of plans.filter((x) => present.has(x.memberId))) {
        const r = await pronouncePlan(tx, v, p.id, `bei \u201E${st.m.title}\u201C`, { operationId, date: day, now });
        if (r) notes.push(`Bef\xF6rderung ausgesprochen: ${nameOf(p.memberId)} \u2192 ${r.to}`);
      }
    }
    const propose = [...new Set((_j = input.propose) != null ? _j : [])].filter((id) => present.has(id));
    if (promotionEventType(type) && propose.length) {
      const ranks = await loadRanks(tx);
      const people = await tx.select({ id: member.id, rankId: member.rankId }).from(member).where(inArray(member.id, propose));
      for (const p of people) {
        const nx = ranks.next(p.rankId);
        if (!nx) continue;
        if (await requestPromotion(tx, v, operationId, p.id, nx.id)) notes.push(`Bef\xF6rderung vorgeschlagen: ${nameOf(p.id)} \u2192 ${nx.name}`);
      }
    }
    const nU = absences.filter((a) => a.status === "unexcused").length;
    const nO = absences.filter((a) => a.status === "open").length;
    if (absences.length) notes.push(`Fehlen erfasst: ${nU} unentschuldigt, ${absences.length - nU - nO} entschuldigt${nO ? `, ${nO} Abmeldung(en) noch offen` : ""}`);
    const [aarRes] = await tx.insert(aar).values({
      operationId,
      status: "final",
      result: input.result,
      summary: input.summary.trim() || null,
      creditStart: win.startsAt,
      creditEnd: win.endsAt,
      creditFactor: type === "off_duty" || (abort == null ? void 0 : abort.hours) === "none" ? 1 : c.factor,
      notes,
      extraTraining: extra.length ? extra : null,
      feedbackRequired: true,
      abortHours: (_k = abort == null ? void 0 : abort.hours) != null ? _k : null,
      abortReason: (_l = abort == null ? void 0 : abort.reason) != null ? _l : "",
      authorId: v.id,
      finalizedAt: now
    });
    const aarId = aarRes.insertId;
    const tl = input.timeline.filter((t) => t.text.trim());
    if (tl.length) await tx.insert(aarTimeline).values(tl.map((t, i) => ({ aarId, time: t.time.slice(0, 5), text: t.text.trim().slice(0, 512), sort: i })));
    if (absences.length) {
      await tx.insert(absence).values(absences.map((a) => ({
        aarId,
        memberId: a.memberId,
        status: a.status,
        reason: a.reason.slice(0, 512),
        roleId: a.roleId,
        roleLabel: a.roleLabel.slice(0, 128),
        kind: a.kind,
        byId: v.id
      })));
    }
    await syncAutoOffensesOf(tx, operationId, absences.filter((a) => a.status === "unexcused").map((a) => a.memberId), now);
    const codeOf = await loadUnlockCodes(tx, master, [...plannedSet], { at: st.m.startsAt });
    const zeusConfirmed = new Set(st.assignments.filter((a) => a.zeusConfirmed).map((a) => a.key));
    const absOf = new Map(absences.map((a) => [a.memberId, a.status]));
    const seatBySlot = new Map(seatInfo.filter((x) => x.slotId != null).map((x) => [x.slotId, x]));
    const slotRows = [];
    st.groups.forEach((g, gi) => {
      const hasPeople = g.slots.some((x, i) => st.assignment[slotKey(g.key, i)] != null || seatBySlot.has(x.id)) || seatInfo.some((x) => {
        var _a2;
        return ((_a2 = x.newSlot) == null ? void 0 : _a2.groupId) === g.id;
      });
      if (g.mode === "off" && !hasPeople) return;
      const base = { aarId, groupName: g.name, groupSide: g.side, groupSort: gi };
      let n = 0;
      g.slots.forEach((x, i) => {
        var _a2;
        const key = slotKey(g.key, i);
        const orig = (_a2 = st.assignment[key]) != null ? _a2 : null;
        const seat = seatBySlot.get(x.id);
        const code = orig != null ? x.fixedMemberId === orig || zeusConfirmed.has(key) ? "X" : codeOf(orig, x.roleId) : null;
        const level = code === "X" || code === "1" || code === "2" ? code : null;
        const row2 = { ...base, squadKey: x.squadKey, roleId: x.roleId, roleName: master.roleName(x.roleId), areaId: x.areaId, buddyTeam: x.buddyTeam, sort: n++ };
        if (seat) {
          const same = orig === seat.memberId;
          slotRows.push({
            ...row2,
            areaId: seat.areaId,
            memberId: seat.memberId,
            unlockLevel: same ? level : null,
            change: same ? null : plannedSet.has(seat.memberId) ? "at" : "after",
            fromDisplayName: orig != null && !same ? nameOf(orig) : ""
          });
        } else if (orig != null && !present.has(orig)) {
          const a = absOf.get(orig);
          slotRows.push({ ...row2, memberId: orig, unlockLevel: level, noShow: true, absence: a === "excused" || a === "unexcused" ? a : null });
        } else {
          slotRows.push(row2);
        }
      });
      for (const x of seatInfo.filter((y) => {
        var _a2;
        return ((_a2 = y.newSlot) == null ? void 0 : _a2.groupId) === g.id;
      })) {
        slotRows.push({ ...base, squadKey: "", roleId: x.roleId, roleName: master.roleName(x.roleId), areaId: x.areaId, memberId: x.memberId, change: "new", sort: n++ });
      }
    });
    if (slotRows.length) await tx.insert(aarSlot).values(slotRows);
    await tx.update(mission).set({ status: "ended" }).where(eq(mission.id, missionId));
    await tx.insert(auditLog).values({ actorId: v.id, action: "aar.publish", entity: "operation", entityId: String(operationId), data: { missionId, attendees: seatInfo.length, absences: absences.length, abort: (_m = abort == null ? void 0 : abort.hours) != null ? _m : null } });
    return { operationId };
  });
}

export { PENALTY_EFFECTS as $, ABSENCE_LABELS as A, loadSlotList as B, loadPresets as C, savePreset as D, saveSlotList as E, canManageMission as F, slotKey as G, groupCategory as H, groupShortName as I, normalizeCondition as J, loadMissionState as K, missionPending as L, gateText as M, drillLiable as N, canEditParticipation as O, buildSlotting as P, memberNames as Q, canEndEarly as R, abortHoursFor as S, endInstant as T, sanctionGateInput as U, slotGate as V, checkLimits as W, cloneGroups as X, missionAverage as Y, sanctionSettings as Z, loadMatrix as _, areasAdmin as a, saveSetting as a0, absenceAlertOf as a1, SETTING_ALERT as a2, matrixConfigOf as a3, SETTING_MATRIX as a4, sanctionRulesOf as a5, SETTING_RULES as a6, decayOffenses as a7, revokeOffense as a8, addSpecialTime as a9, upsPassed as aA, plannedHours as aB, signupOf as aC, conditionLabel as aD, hasUnlock as aE, firmness as aF, BUDDY_TEAMS as aG, lockReason as aH, hoursText as aI, SIDES as aJ, lastRejection as aK, EVENT_TYPES as aL, pronouncePlan as aM, withdrawPlan as aN, decidePromotion as aO, seesAbsenceAlerts as aP, ackAbsenceAlert as aQ, absenceAlerts as aR, setPromotionDate as aa, absenceRecordRows as ab, memberHours as ac, promotionChip as ad, promotionPlans as ae, sanctionBox as af, matrixBox as ag, sanctionLevelOf as ah, offenseMessageOf as ai, mayOpenMatrix as aj, matrixFormData as ak, matrixProposal as al, imposeOffense as am, planPromotion as an, promote as ao, addRecordEntry as ap, resetCounter as aq, aarForm as ar, publishAar as as, aarBlock as at, pendingState as au, approvalIssues as av, approvalContext as aw, nextEventNo as ax, missionRequiredErrors as ay, missionDates as az, feedbackSummary as b, careerReadyMap as c, feedbackEditable as d, promotionRequests as e, feedbackEditUntil as f, promotionEventType as g, promotionInputs as h, evaluatePromotion as i, abortHoursLabel as j, aarResultLabel as k, loadMaster as l, eventTypeLabel as m, syncAutoOffense as n, fmtHours as o, pendingAars as p, aarCredit as q, aarWindow as r, saveAreas as s, partCredit as t, attendanceInstant as u, trainerFactorOf as v, trainerFactor as w, requestPromotion as x, missingRatings as y, hoursHeld as z };
//# sourceMappingURL=aar.mjs.map
