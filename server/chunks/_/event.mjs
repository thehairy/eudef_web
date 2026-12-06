import { l as loadMaster, A as ABSENCE_LABELS, f as feedbackEditUntil, b as feedbackSummary, d as feedbackEditable, e as promotionRequests, g as promotionEventType, h as promotionInputs, i as evaluatePromotion, j as abortHoursLabel, k as aarResultLabel, m as eventTypeLabel, n as syncAutoOffense, o as fmtHours, q as aarCredit, r as aarWindow, t as partCredit, u as attendanceInstant, v as trainerFactorOf, w as trainerFactor, x as requestPromotion, y as missingRatings, z as hoursHeld } from './aar.mjs';
import { S as ServiceError } from './member-admin.mjs';
import { l as loadRanks, h as insigniaOf } from './people.mjs';
import { O as operation, G as participation, N as aar, M as missionFeedback, a7 as operationZeus, ao as aarSlot, an as aarTimeline, Z as absence, m as member, ap as eventEdit, I as trainingBooking, al as drillAbsenceRequest, P as trainingCredit, q as recordEntry, a4 as missionTraining, A as rank, aq as personFeedback } from './db.mjs';
import { sql, eq, and, isNull, asc, desc, inArray } from 'drizzle-orm';

const hm = (d) => d ? new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d) : "";
const round2 = (n) => Math.round(n * 100) / 100;
async function eventRights(db, operationId, v) {
  const zeus = (await db.select({ memberId: operationZeus.memberId }).from(operationZeus).where(eq(operationZeus.operationId, operationId))).map((z) => z.memberId);
  const [op] = await db.select({ builderId: operation.builderId }).from(operation).where(eq(operation.id, operationId));
  const lead = v.permissions.includes("mission.manage") || zeus.includes(v.id) || (op == null ? void 0 : op.builderId) === v.id;
  return { zeus, lead, edit: v.permissions.includes("event.edit") };
}
async function pendingFeedback(db, memberId) {
  const fbFor = (aarId) => and(eq(missionFeedback.aarId, aarId), eq(missionFeedback.memberId, memberId));
  const [parts, zeus] = await Promise.all([
    db.select({ operationId: operation.id, title: operation.title, date: operation.date, credit: sql`COALESCE(${participation.creditHours}, ${operation.creditHours})`.mapWith(Number), type: operation.type }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).innerJoin(aar, and(eq(aar.operationId, operation.id), eq(aar.feedbackRequired, true))).leftJoin(missionFeedback, fbFor(aar.id)).where(and(eq(participation.memberId, memberId), isNull(missionFeedback.id))),
    db.select({ operationId: operation.id, title: operation.title, date: operation.date }).from(operationZeus).innerJoin(operation, eq(operation.id, operationZeus.operationId)).innerJoin(aar, and(eq(aar.operationId, operation.id), eq(aar.feedbackRequired, true))).leftJoin(missionFeedback, fbFor(aar.id)).where(and(eq(operationZeus.memberId, memberId), isNull(missionFeedback.id)))
  ]);
  const out = /* @__PURE__ */ new Map();
  for (const p of parts) out.set(p.operationId, { operationId: p.operationId, title: p.title, date: p.date, hours: p.type === "training" ? 0 : p.credit });
  for (const z of zeus) if (!out.has(z.operationId)) out.set(z.operationId, { ...z, hours: 0 });
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date));
}
async function eventView(db, operationId, v, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p;
  const [op] = await db.select().from(operation).where(eq(operation.id, operationId));
  if (!op) return null;
  const [aar$1] = await db.select().from(aar).where(eq(aar.operationId, operationId));
  const rights = await eventRights(db, operationId, v);
  const master = await loadMaster(db);
  const ranks = await loadRanks(db);
  const [zeusRows, parts, slots, timeline, absences, feedback, edits, trainings] = await Promise.all([
    db.select({ position: operationZeus.position, memberId: operationZeus.memberId, name: operationZeus.displayName }).from(operationZeus).where(eq(operationZeus.operationId, operationId)).orderBy(asc(operationZeus.position)),
    db.select().from(participation).where(eq(participation.operationId, operationId)),
    aar$1 ? db.select().from(aarSlot).where(eq(aarSlot.aarId, aar$1.id)).orderBy(asc(aarSlot.groupSort), asc(aarSlot.sort), asc(aarSlot.id)) : [],
    aar$1 ? db.select().from(aarTimeline).where(eq(aarTimeline.aarId, aar$1.id)).orderBy(asc(aarTimeline.sort)) : [],
    aar$1 ? db.select().from(absence).where(eq(absence.aarId, aar$1.id)) : [],
    aar$1 ? db.select().from(missionFeedback).where(eq(missionFeedback.aarId, aar$1.id)) : [],
    db.select({ id: eventEdit.id, at: eventEdit.at, text: eventEdit.text, by: member.callsign }).from(eventEdit).leftJoin(member, eq(member.id, eventEdit.byId)).where(eq(eventEdit.operationId, operationId)).orderBy(desc(eventEdit.id)),
    db.select({ id: trainingBooking.id, kind: trainingBooking.kind, areaId: trainingBooking.areaId, hours: trainingBooking.hours }).from(trainingBooking).where(eq(trainingBooking.operationId, operationId))
  ]);
  const ids = /* @__PURE__ */ new Set();
  for (const p of parts) if (p.memberId) ids.add(p.memberId);
  for (const x of slots) if (x.memberId) ids.add(x.memberId);
  for (const a of absences) ids.add(a.memberId);
  for (const z of zeusRows) if (z.memberId) ids.add(z.memberId);
  for (const f of feedback) for (const id of [f.memberId, f.bestMemberId, f.worstMemberId]) if (id) ids.add(id);
  if (op.builderId) ids.add(op.builderId);
  const people = ids.size ? await db.select({ id: member.id, callsign: member.callsign, rankId: member.rankId }).from(member).where(inArray(member.id, [...ids])) : [];
  const person = new Map(people.map((p) => {
    var _a2;
    const r = p.rankId ? ranks.byId.get(p.rankId) : null;
    return [p.id, { id: p.id, callsign: p.callsign, rank: (_a2 = r == null ? void 0 : r.abbr) != null ? _a2 : "", insignia: r ? insigniaOf(r) : null }];
  }));
  const nameOf = (id, fallback = "Ehemaliges Mitglied") => {
    var _a2, _b2;
    return id ? (_b2 = (_a2 = person.get(id)) == null ? void 0 : _a2.callsign) != null ? _b2 : fallback : fallback;
  };
  const fbBy = new Map(feedback.map((f) => [f.memberId, f]));
  const required = !!(aar$1 == null ? void 0 : aar$1.feedbackRequired);
  const credit = (p) => {
    var _a2;
    return (_a2 = p.creditHours) != null ? _a2 : op.creditHours;
  };
  const heldOf = (memberId) => {
    const p = parts.find((x) => x.memberId === memberId);
    return !!p && hoursHeld({ feedbackRequired: required, submitted: fbBy.has(memberId), credit: credit(p) });
  };
  const absOf = new Map(absences.map((a) => [a.memberId, a]));
  const groups = [];
  for (const x of slots) {
    let g = groups.at(-1);
    if (!g || g.name !== x.groupName) groups.push(g = { name: x.groupName, side: x.groupSide, slots: [] });
    const a = x.memberId ? absOf.get(x.memberId) : void 0;
    const absent = x.noShow || !!a && !parts.some((p) => p.memberId === x.memberId);
    g.slots.push({
      id: x.id,
      role: x.roleName,
      area: master.areaName((_a = x.areaId) != null ? _a : 0),
      member: x.memberId ? (_b = person.get(x.memberId)) != null ? _b : null : null,
      name: x.memberId ? nameOf(x.memberId) : x.displayName,
      filled: !!x.memberId || !!x.displayName,
      absent,
      absence: absent ? a ? ABSENCE_LABELS[a.status] : x.absence === "excused" ? "Entschuldigt" : x.absence === "unexcused" ? "Unentschuldigt" : "Nicht erschienen" : "",
      absenceStatus: absent ? (_d = (_c = a == null ? void 0 : a.status) != null ? _c : x.absence) != null ? _d : null : null,
      tag: x.change === "after" ? "NACHGESLOTTET" : x.change === "at" ? "UMGESETZT" : x.change === "new" ? "NEUER SLOT" : "",
      from: x.fromDisplayName,
      code: (_e = x.unlockLevel) != null ? _e : "",
      buddyTeam: x.buddyTeam,
      held: !absent && heldOf(x.memberId)
    });
  }
  const canAbs = rights.lead || rights.edit;
  const seeReasons = canAbs || v.permissions.includes("signup.offConfirm");
  const absenceRows = absences.map((a) => ({
    memberId: a.memberId,
    name: nameOf(a.memberId),
    status: a.status,
    label: ABSENCE_LABELS[a.status],
    kind: a.kind,
    info: a.kind === "slot" ? `Geslottet als ${a.roleLabel || "\u2014"}` : "Man\xF6ver-Pflicht",
    reason: seeReasons || a.memberId === v.id ? a.reason : "",
    by: nameOf(a.byId, ""),
    at: a.at
  })).sort((x, y) => x.name.localeCompare(y.name, "de"));
  let openRequests = [];
  if (op.missionId && absences.some((a) => a.status === "open")) {
    openRequests = (await db.select({ memberId: drillAbsenceRequest.memberId }).from(drillAbsenceRequest).where(and(eq(drillAbsenceRequest.missionId, op.missionId), eq(drillAbsenceRequest.status, "pending")))).map((r) => r.memberId);
  }
  const zeusIds = zeusRows.map((z) => z.memberId).filter((x) => !!x);
  const participants = [.../* @__PURE__ */ new Set([...parts.map((p) => p.memberId).filter((x) => !!x), ...zeusIds])];
  const mine = participants.includes(v.id);
  const myPart = parts.find((p) => p.memberId === v.id);
  const myFb = fbBy.get(v.id);
  const editUntil = feedbackEditUntil(op.date);
  const withNames = v.permissions.includes("feedback.view");
  const seeWorst = v.permissions.includes("feedback.worst");
  const sum = feedbackSummary(feedback);
  const fbView = required ? {
    required: true,
    mine,
    asZeus: zeusIds.includes(v.id),
    submitted: myFb ? {
      at: myFb.submittedAt,
      editedAt: myFb.editedAt,
      mission: myFb.ratingMission,
      zeus: myFb.ratingZeus,
      team: myFb.ratingTeam,
      lead: myFb.ratingLead,
      best: myFb.bestMemberId,
      bestWhy: myFb.bestReason,
      worst: myFb.worstMemberId,
      worstWhy: myFb.worstReason,
      good: (_f = myFb.commentGood) != null ? _f : "",
      change: (_g = myFb.commentChange) != null ? _g : "",
      other: (_h = myFb.commentOther) != null ? _h : "",
      held: myFb.held
    } : null,
    editable: feedbackEditable(op.date, now),
    editUntil,
    heldHours: myPart && !myFb ? heldOf(v.id) ? credit(myPart) : 0 : 0,
    myCredit: myPart ? credit(myPart) : 0,
    offDutyOff: op.type === "off_duty" && !op.offDutyCounted,
    others: participants.filter((id) => id !== v.id).map((id) => ({ id, callsign: nameOf(id) })).sort((a, b) => a.callsign.localeCompare(b.callsign, "de")),
    results: {
      count: sum.count,
      avg: sum.avg,
      best: sum.best.map((b) => ({ name: nameOf(b.memberId), n: b.n })),
      worst: seeWorst ? sum.worst.map((b) => ({ name: nameOf(b.memberId), n: b.n })) : [],
      worstReasons: seeWorst ? feedback.filter((f) => f.worstMemberId).map((f) => ({ who: withNames ? nameOf(f.memberId) : "Anonym", target: nameOf(f.worstMemberId), why: f.worstReason })) : [],
      withNames,
      seeWorst,
      outstanding: withNames ? participants.filter((id) => !fbBy.has(id)).map((id) => nameOf(id)).sort((a, b) => a.localeCompare(b, "de")) : [],
      outstandingCount: participants.filter((id) => !fbBy.has(id)).length,
      /** Einzelne Abgaben zum Löschen (nur Superuser) */
      entries: v.isSuperuser ? feedback.map((f) => ({ id: f.id, name: nameOf(f.memberId), at: f.submittedAt })).sort((a, b) => a.name.localeCompare(b.name, "de")) : [],
      texts: feedback.filter((f) => f.commentGood || f.commentChange || f.commentOther || withNames && f.bestReason).map((f) => {
        var _a2, _b2, _c2;
        return {
          who: withNames ? nameOf(f.memberId) : "Anonym",
          good: (_a2 = f.commentGood) != null ? _a2 : "",
          change: (_b2 = f.commentChange) != null ? _b2 : "",
          other: (_c2 = f.commentOther) != null ? _c2 : "",
          why: withNames && f.bestMemberId ? `Bester Spieler: ${nameOf(f.bestMemberId)}${f.bestReason ? ` \u2013 ${f.bestReason}` : ""}` : ""
        };
      })
    }
  } : { required: false, mine, results: null };
  const start = hm((_j = (_i = op.startsAt) != null ? _i : aar$1 == null ? void 0 : aar$1.creditStart) != null ? _j : null) || "19:00";
  const end = hm((_l = (_k = op.endsAt) != null ? _k : aar$1 == null ? void 0 : aar$1.creditEnd) != null ? _l : null) || "23:00";
  const factor = aar$1 ? Number(aar$1.creditFactor) : op.durationHours ? round2(op.creditHours / op.durationHours) || 1 : 1;
  const editData = rights.edit ? {
    start,
    end,
    factor: String(factor).replace(".", ","),
    offDutyCounted: op.offDutyCounted,
    canOffDuty: v.permissions.includes("event.offduty"),
    extraTraining: ((_m = aar$1 == null ? void 0 : aar$1.extraTraining) != null ? _m : []).map((q) => ({ areaId: q.areaId, hours: q.hours })),
    notes: ((_n = aar$1 == null ? void 0 : aar$1.notes) != null ? _n : []).join("\n"),
    rows: parts.filter((p) => p.memberId).map((p) => ({
      memberId: p.memberId,
      name: nameOf(p.memberId),
      roleId: p.roleId,
      role: p.roleName,
      areaId: p.areaId,
      from: hm(p.arrivedAt),
      to: hm(p.leftAt),
      credit: credit(p)
    })).sort((a, b) => a.name.localeCompare(b.name, "de")),
    members: await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign)),
    roles: master.roleList.filter((r) => !r.disabled).map((r) => ({ id: r.id, name: r.name, areaId: r.areaId })),
    areas: master.areas.map((a) => ({ id: a.id, code: a.code, name: a.name }))
  } : null;
  const trainingHours = trainings.filter((t) => t.kind !== "trainer").reduce((a, t) => Math.max(a, t.hours), 0);
  const canApprove = v.permissions.includes("promo.approve");
  const promoRequests = (await promotionRequests(db, { operationId })).filter((q) => canApprove || v.permissions.includes("promo.direct") || rights.lead || q.memberId === v.id).map((q) => ({ ...q, canDecide: canApprove && q.status === "pending" }));
  let promoEdit = null;
  if (editData && promotionEventType(op.type) && v.permissions.includes("promo.propose")) {
    const { inputs, avg } = await promotionInputs(db, editData.rows.map((r) => r.memberId), now, ranks);
    const label = { faellig: "f\xE4llig", ernennung: "Ernennung m\xF6glich", pruefen: "pr\xFCfen", arbeit: "Voraussetzungen noch offen", ende: "Endrang" };
    promoEdit = {
      ranks: ranks.list.map((r) => ({ id: r.id, name: r.name, track: r.trackName })),
      info: Object.fromEntries([...inputs.values()].map((i) => {
        const e = evaluatePromotion(i, avg, now);
        const st = e.status === "bald" ? `ab ${e.earliest ? e.earliest.split("-").reverse().join(".") : "\u2014"}` : label[e.status];
        return [i.memberId, { rank: i.rank, nextRankId: e.nextRankId, hint: e.next ? `Regul\xE4r n\xE4chster Rang: ${e.next} (${st})` : "Endrang erreicht." }];
      }))
    };
  }
  return {
    id: op.id,
    viewerId: v.id,
    missionId: op.missionId,
    eventNo: op.eventNo,
    type: op.type,
    typeLabel: eventTypeLabel(op.type),
    title: op.title,
    date: op.date,
    startsAt: op.startsAt,
    endsAt: op.endsAt,
    time: op.startsAt && op.endsAt ? `${hm(op.startsAt)}\u2013${hm(op.endsAt)} Uhr` : "",
    map: op.mapName,
    zeus: zeusRows.map((z) => ({ id: z.memberId, callsign: z.memberId ? nameOf(z.memberId, z.name) : z.name })),
    builder: op.builderId ? nameOf(op.builderId) : op.builderName,
    credit: op.creditHours,
    trainingHours,
    offDutyCounted: op.offDutyCounted,
    hasAar: !!aar$1,
    result: aarResultLabel(aar$1 == null ? void 0 : aar$1.result),
    /** Abgebrochen: Stundenregel und Grund (leer = nicht abgebrochen) */
    abort: (aar$1 == null ? void 0 : aar$1.abortHours) ? { hours: aar$1.abortHours, hoursLabel: abortHoursLabel(aar$1.abortHours), reason: aar$1.abortReason } : null,
    summary: (_o = aar$1 == null ? void 0 : aar$1.summary) != null ? _o : "",
    notes: (_p = aar$1 == null ? void 0 : aar$1.notes) != null ? _p : [],
    timeline: timeline.map((t) => ({ time: t.time, text: t.text })),
    participantCount: parts.length,
    groups,
    absences: absenceRows,
    openRequests,
    feedback: fbView,
    edits: edits.map((e) => {
      var _a2;
      return { id: e.id, at: e.at, by: (_a2 = e.by) != null ? _a2 : "", text: e.text };
    }),
    perms: { lead: rights.lead, edit: rights.edit, absences: canAbs, personFeedback: true, decideOff: v.permissions.includes("signup.offConfirm") || rights.lead, delete: !!v.isSuperuser },
    editData,
    promoEdit,
    promotions: { list: promoRequests, notApprover: !canApprove, propose: promotionEventType(op.type) },
    memberOptions: canAbs ? await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign)) : []
  };
}
async function submitFeedback(db, v, operationId, input, now = /* @__PURE__ */ new Date()) {
  const [op] = await db.select({ id: operation.id, date: operation.date }).from(operation).where(eq(operation.id, operationId));
  if (!op) throw new ServiceError("Event nicht gefunden.", 404);
  const [aar$1] = await db.select({ id: aar.id, required: aar.feedbackRequired }).from(aar).where(eq(aar.operationId, operationId));
  if (!(aar$1 == null ? void 0 : aar$1.required)) throw new ServiceError("F\xFCr dieses Event gibt es kein Feedback.", 409);
  const zeus = (await db.select({ memberId: operationZeus.memberId }).from(operationZeus).where(eq(operationZeus.operationId, operationId))).map((z) => z.memberId);
  const parts = await db.select({ memberId: participation.memberId, credit: sql`COALESCE(${participation.creditHours}, ${operation.creditHours})`.mapWith(Number) }).from(participation).innerJoin(operation, eq(operation.id, participation.operationId)).where(eq(participation.operationId, operationId));
  const asZeus = zeus.includes(v.id);
  const mine = parts.find((p) => p.memberId === v.id);
  if (!mine && !asZeus) throw new ServiceError("Feedback geben nur Teilnehmer dieses Events.", 403);
  const miss = missingRatings(input, asZeus);
  if (miss.length) throw new ServiceError(`Bitte noch ausf\xFCllen: ${miss.join(", ")}.`, 400);
  const others = new Set([...parts.map((p) => p.memberId), ...zeus].filter((x) => !!x && x !== v.id));
  if (input.best && !others.has(input.best) || input.worst && !others.has(input.worst)) throw new ServiceError("Bester bzw. schlechtester Spieler muss Teilnehmer sein.", 400);
  const [old] = await db.select({ id: missionFeedback.id }).from(missionFeedback).where(and(eq(missionFeedback.aarId, aar$1.id), eq(missionFeedback.memberId, v.id)));
  if (old && !feedbackEditable(op.date, now)) throw new ServiceError("Die Frist zum Bearbeiten ist abgelaufen.", 409);
  const values = {
    ratingMission: input.mission,
    ratingZeus: asZeus ? null : input.zeus,
    ratingTeam: input.team,
    ratingLead: input.lead,
    bestMemberId: input.best || null,
    bestReason: input.best ? input.bestWhy.trim().slice(0, 512) : "",
    worstMemberId: input.worst || null,
    worstReason: input.worst ? input.worstWhy.trim().slice(0, 512) : "",
    commentGood: input.good.trim() || null,
    commentChange: input.change.trim() || null,
    commentOther: input.other.trim() || null
  };
  if (old) {
    await db.update(missionFeedback).set({ ...values, editedAt: now }).where(eq(missionFeedback.id, old.id));
    return { edited: true };
  }
  await db.insert(missionFeedback).values({ ...values, aarId: aar$1.id, memberId: v.id, asZeus, held: !!mine && mine.credit > 0, submittedAt: now });
  return { edited: false };
}
async function givePersonFeedback(db, v, toMemberId, input) {
  if (toMemberId === v.id) throw new ServiceError("Feedback an dich selbst geht nicht.", 400);
  const text = input.text.trim();
  if (!text) throw new ServiceError("Bitte kurz schreiben, worum es geht.", 400);
  const [to] = await db.select({ id: member.id }).from(member).where(eq(member.id, toMemberId));
  if (!to) throw new ServiceError("Mitglied nicht gefunden.", 404);
  let aarId = null;
  let title = "";
  if (input.operationId) {
    const [x] = await db.select({ aarId: aar.id, title: operation.title }).from(operation).leftJoin(aar, eq(aar.operationId, operation.id)).where(eq(operation.id, input.operationId));
    if (!x) throw new ServiceError("Event nicht gefunden.", 404);
    aarId = x.aarId;
    title = x.title;
  }
  await db.insert(personFeedback).values({ toMemberId, fromMemberId: v.id, kind: input.kind, text: text.slice(0, 2e3), aarId, missionTitle: title });
}
async function personFeedbackOf(db, v, memberId) {
  if (memberId !== v.id && !v.permissions.includes("feedback.view")) return null;
  return db.select({
    id: personFeedback.id,
    at: personFeedback.at,
    kind: personFeedback.kind,
    text: personFeedback.text,
    fromId: personFeedback.fromMemberId,
    from: member.callsign,
    title: personFeedback.missionTitle,
    operationId: aar.operationId
  }).from(personFeedback).leftJoin(member, eq(member.id, personFeedback.fromMemberId)).leftJoin(aar, eq(aar.id, personFeedback.aarId)).where(eq(personFeedback.toMemberId, memberId)).orderBy(desc(personFeedback.at), desc(personFeedback.id));
}
async function requireAbsenceRights(db, operationId, v) {
  const r = await eventRights(db, operationId, v);
  if (!r.lead && !r.edit) throw new ServiceError("Fehlen \xE4ndern d\xFCrfen Zeus, Missionsbauer und \u201EEvents nachbearbeiten\u201C.", 403);
  const [aar$1] = await db.select({ id: aar.id }).from(aar).where(eq(aar.operationId, operationId));
  if (!aar$1) throw new ServiceError("F\xFCr dieses Event gibt es keinen AAR.", 409);
  return aar$1.id;
}
async function editLog(db, operationId, v, text) {
  await db.insert(eventEdit).values({ operationId, byId: v.id, text });
}
const nameOfId = async (db, id) => {
  var _a, _b;
  return (_b = (_a = (await db.select({ c: member.callsign }).from(member).where(eq(member.id, id)))[0]) == null ? void 0 : _a.c) != null ? _b : "Mitglied";
};
async function setAbsence(db, v, operationId, input) {
  const aarId = await requireAbsenceRights(db, operationId, v);
  const [cur] = await db.select().from(absence).where(and(eq(absence.aarId, aarId), eq(absence.memberId, input.memberId)));
  const name = await nameOfId(db, input.memberId);
  const reason = input.reason.trim().slice(0, 512);
  if (cur) {
    await db.update(absence).set({ status: input.status, reason, byId: v.id }).where(and(eq(absence.aarId, aarId), eq(absence.memberId, input.memberId)));
    await editLog(db, operationId, v, `Fehlen von ${name}: ${ABSENCE_LABELS[cur.status]} \u2192 ${ABSENCE_LABELS[input.status]}${reason ? ` (\u201E${reason}\u201C)` : ""}`);
    await syncAutoOffense(db, operationId, input.memberId);
    return;
  }
  await db.transaction(async (tx) => {
    var _a, _b;
    const [op] = await tx.select().from(operation).where(eq(operation.id, operationId)).for("update");
    if (!op) throw new ServiceError("Event nicht gefunden.", 404);
    const [part] = await tx.select().from(participation).where(and(eq(participation.operationId, operationId), eq(participation.memberId, input.memberId)));
    let roleLabel = "";
    if (part) {
      roleLabel = part.roleName;
      await tx.delete(participation).where(eq(participation.id, part.id));
      const bookings = await tx.select({ id: trainingBooking.id }).from(trainingBooking).where(eq(trainingBooking.operationId, operationId));
      if (bookings.length) await tx.delete(trainingCredit).where(and(eq(trainingCredit.memberId, input.memberId), inArray(trainingCredit.bookingId, bookings.map((b) => b.id))));
      const credit = (_a = part.creditHours) != null ? _a : op.type === "training" ? 0 : op.creditHours;
      await tx.insert(recordEntry).values({ memberId: input.memberId, date: op.date, kind: "SONSTIGES", text: `Teilnahme an \u201E${op.title}\u201C ausgetragen: nicht erschienen (${ABSENCE_LABELS[input.status]}, \u2212${fmtHours(credit)})`, byId: v.id, byName: v.callsign, operationId });
    }
    await tx.update(aarSlot).set({ noShow: true, absence: input.status }).where(and(eq(aarSlot.aarId, aarId), eq(aarSlot.memberId, input.memberId)));
    await tx.insert(absence).values({ aarId, memberId: input.memberId, status: input.status, reason, kind: "slot", roleId: (_b = part == null ? void 0 : part.roleId) != null ? _b : null, roleLabel: roleLabel.slice(0, 128), byId: v.id });
    await editLog(tx, operationId, v, `Fehlen nachgetragen: ${name}${part ? " (war als Teilnehmer gebucht, ausgetragen)" : ""} (${ABSENCE_LABELS[input.status]}${reason ? `, \u201E${reason}\u201C` : ""})`);
    await syncAutoOffense(tx, operationId, input.memberId);
  });
}
async function deleteAbsence(db, v, operationId, memberId) {
  var _a;
  const aarId = await requireAbsenceRights(db, operationId, v);
  const res = await db.delete(absence).where(and(eq(absence.aarId, aarId), eq(absence.memberId, memberId)));
  if (!((_a = res[0]) == null ? void 0 : _a.affectedRows)) throw new ServiceError("Kein Fehlen-Eintrag.", 404);
  await editLog(db, operationId, v, `Fehlen von ${await nameOfId(db, memberId)} gel\xF6scht (Fehleintrag)`);
  await syncAutoOffense(db, operationId, memberId);
}
async function attendAbsence(db, v, operationId, memberId) {
  const aarId = await requireAbsenceRights(db, operationId, v);
  return db.transaction(async (tx) => {
    var _a, _b;
    const [op] = await tx.select().from(operation).where(eq(operation.id, operationId)).for("update");
    const [cur] = await tx.select().from(absence).where(and(eq(absence.aarId, aarId), eq(absence.memberId, memberId)));
    if (!op || !cur) throw new ServiceError("Kein Fehlen-Eintrag.", 404);
    const [part] = await tx.select({ id: participation.id }).from(participation).where(and(eq(participation.operationId, operationId), eq(participation.memberId, memberId)));
    if (part) throw new ServiceError("Die Person ist schon als Teilnehmer gebucht.", 409);
    const master = await loadMaster(tx);
    const role = cur.roleId ? master.roles.get(cur.roleId) : void 0;
    const roleName = (_a = role == null ? void 0 : role.name) != null ? _a : cur.roleLabel.split(" \u2013 ").at(-1) || "Sch\xFCtze";
    const areaId = (_b = role == null ? void 0 : role.areaId) != null ? _b : master.areas[0].id;
    await tx.insert(participation).values({ operationId, memberId, roleId: role ? cur.roleId : null, roleName: roleName.slice(0, 64), areaId, creditHours: null, partial: false });
    await tx.delete(absence).where(and(eq(absence.aarId, aarId), eq(absence.memberId, memberId)));
    await tx.update(aarSlot).set({ noShow: false, absence: null }).where(and(eq(aarSlot.aarId, aarId), eq(aarSlot.memberId, memberId)));
    const bookings = await tx.select({ id: trainingBooking.id, kind: trainingBooking.kind, hours: trainingBooking.hours }).from(trainingBooking).where(eq(trainingBooking.operationId, operationId));
    const full = bookings.filter((b) => b.kind === "training").sort((a, b) => b.hours - a.hours)[0];
    for (const b of [...full ? [full] : [], ...bookings.filter((x) => x.kind === "extra")]) await tx.insert(trainingCredit).values({ bookingId: b.id, memberId });
    const credit = op.type === "training" ? 0 : op.creditHours;
    const name = await nameOfId(tx, memberId);
    await tx.insert(recordEntry).values({ memberId, date: op.date, kind: "SONSTIGES", text: `Teilnahme an \u201E${op.title}\u201C nachgetragen als ${roleName} (+${fmtHours(credit)})`, byId: v.id, byName: v.callsign, operationId });
    await editLog(tx, operationId, v, `Fehlen von ${name}: ${ABSENCE_LABELS[cur.status]} \u2192 doch teilgenommen (${roleName}, +${fmtHours(credit)})`);
    await syncAutoOffense(tx, operationId, memberId);
  });
}
async function decideOpenAbsence(db, v, operationId, input, now = /* @__PURE__ */ new Date()) {
  const r = await eventRights(db, operationId, v);
  if (!r.lead && !v.permissions.includes("signup.offConfirm")) throw new ServiceError("Nur mit \u201EMan\xF6ver-Abmeldungen einsehen & best\xE4tigen\u201C.", 403);
  if (!input.approve && !input.reason.trim()) throw new ServiceError("Bitte eine Begr\xFCndung angeben.", 400);
  const [op] = await db.select({ missionId: operation.missionId }).from(operation).where(eq(operation.id, operationId));
  const [aar$1] = await db.select({ id: aar.id }).from(aar).where(eq(aar.operationId, operationId));
  if (!aar$1) throw new ServiceError("Kein AAR.", 409);
  const [cur] = await db.select().from(absence).where(and(eq(absence.aarId, aar$1.id), eq(absence.memberId, input.memberId)));
  if (!cur || cur.status !== "open") throw new ServiceError("Keine offene Abmeldung.", 409);
  if (op == null ? void 0 : op.missionId) {
    await db.update(drillAbsenceRequest).set({ status: input.approve ? "approved" : "rejected", decidedById: v.id, decidedAt: now, decisionReason: input.reason.trim().slice(0, 512) }).where(and(eq(drillAbsenceRequest.missionId, op.missionId), eq(drillAbsenceRequest.memberId, input.memberId)));
  }
  await db.update(absence).set({
    status: input.approve ? "excused" : "unexcused",
    reason: input.approve ? cur.reason : `Abmeldung abgelehnt: ${input.reason.trim()}`.slice(0, 512),
    byId: v.id
  }).where(and(eq(absence.aarId, aar$1.id), eq(absence.memberId, input.memberId)));
  await editLog(db, operationId, v, `Abmeldung von ${await nameOfId(db, input.memberId)} ${input.approve ? "best\xE4tigt (entschuldigt)" : `abgelehnt (unentschuldigt): ${input.reason.trim()}`}`);
  await syncAutoOffense(db, operationId, input.memberId, now);
}
async function editEvent(db, v, operationId, input, now = /* @__PURE__ */ new Date()) {
  if (!v.permissions.includes("event.edit")) throw new ServiceError("Nachbearbeiten nur mit \u201EEvents nachbearbeiten\u201C.", 403);
  return db.transaction(async (tx) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w;
    const [op] = await tx.select().from(operation).where(eq(operation.id, operationId)).for("update");
    if (!op) throw new ServiceError("Event nicht gefunden.", 404);
    const [aar$1] = await tx.select().from(aar).where(eq(aar.operationId, operationId));
    const master = await loadMaster(tx);
    const type = op.type;
    const isOd = type === "off_duty";
    const counted = isOd ? v.permissions.includes("event.offduty") ? input.offDutyCounted : op.offDutyCounted : false;
    const c = aarCredit(type, input.start, input.end, input.factor, counted, (_a = aar$1 == null ? void 0 : aar$1.abortHours) != null ? _a : null);
    if (!c.duration) throw new ServiceError("Bitte Beginn und Ende als Uhrzeit eintragen.", 400);
    const ids = input.rows.map((r) => r.memberId);
    if (new Set(ids).size !== ids.length) throw new ServiceError("Eine Person steht doppelt in der Teilnehmerliste.", 400);
    for (const r of input.rows) if (!master.areas.some((a) => a.id === r.areaId)) throw new ServiceError("Unbekannter Bereich.", 400);
    for (const q of input.extraTraining) if (!master.areas.some((a) => a.id === q.areaId) || !(q.hours > 0)) throw new ServiceError("Zus\xE4tzliche Ausbildungszeit: Bereich und Stunden angeben.", 400);
    const old = await tx.select().from(participation).where(eq(participation.operationId, operationId));
    const names = new Map((ids.length || old.length ? await tx.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, [.../* @__PURE__ */ new Set([...ids, ...old.map((o) => o.memberId).filter((x) => !!x)])])) : []).map((r) => [r.id, r.callsign]));
    for (const id of ids) if (!names.has(id)) throw new ServiceError("Unbekanntes Mitglied.", 400);
    const nameOf = (id) => {
      var _a2;
      return (_a2 = names.get(id)) != null ? _a2 : "Ehemaliges Mitglied";
    };
    const oldCredit = (p) => {
      var _a2;
      return (_a2 = p.creditHours) != null ? _a2 : op.creditHours;
    };
    const oldTime = op.startsAt && op.endsAt ? `${hm(op.startsAt)}\u2013${hm(op.endsAt)}` : "";
    const log = [];
    const day = op.date;
    const win = (() => {
      try {
        return aarWindow(day, input.start, input.end);
      } catch {
        throw new ServiceError("Bitte Beginn und Ende als Uhrzeit eintragen.", 400);
      }
    })();
    if (`${input.start}\u2013${input.end}` !== oldTime) log.push(`Missionszeit ${oldTime || "\u2014"} \u2192 ${input.start}\u2013${input.end}`);
    if (isOd && counted !== op.offDutyCounted) log.push(counted ? "Offduty-Zeiten gewertet" : "Offduty-Zeiten nicht mehr gewertet");
    if (c.operationCredit !== op.creditHours && type !== "training") log.push(`Gutschrift ${fmtHours(op.creditHours)} \u2192 ${fmtHours(c.operationCredit)} pro Teilnehmer`);
    await tx.update(operation).set({ startsAt: win.startsAt, endsAt: win.endsAt, creditHours: c.operationCredit, durationHours: c.duration, offDutyCounted: counted }).where(eq(operation.id, operationId));
    const byId = new Map(old.filter((o) => o.memberId).map((o) => [o.memberId, o]));
    const credits = /* @__PURE__ */ new Map();
    for (const r of input.rows) {
      const timed = !!(r.from || r.to);
      const cr = timed ? partCredit(input.start, input.end, r.from, r.to, c.factor) : c.credit;
      credits.set(r.memberId, cr);
      const o = byId.get(r.memberId);
      const roleName = (_c = r.roleId ? (_b = master.roles.get(r.roleId)) == null ? void 0 : _b.name : null) != null ? _c : r.role.trim() || "Sch\xFCtze";
      const values = {
        roleId: r.roleId && master.roles.has(r.roleId) ? r.roleId : null,
        roleName: roleName.slice(0, 64),
        areaId: r.areaId,
        creditHours: type === "training" ? null : timed && cr !== c.credit ? cr : null,
        arrivedAt: attendanceInstant(day, input.start, r.from),
        leftAt: attendanceInstant(day, input.start, r.to),
        partial: timed && cr !== c.credit
      };
      if (!o) {
        await tx.insert(participation).values({ operationId, memberId: r.memberId, ...values });
        if (aar$1) await tx.delete(absence).where(and(eq(absence.aarId, aar$1.id), eq(absence.memberId, r.memberId)));
        await tx.insert(recordEntry).values({ memberId: r.memberId, date: day, kind: "SONSTIGES", text: `Teilnahme an \u201E${op.title}\u201C nachgetragen als ${roleName} (+${fmtHours(cr)})`, byId: v.id, byName: v.callsign, operationId });
        log.push(`+ ${nameOf(r.memberId)} (${roleName})`);
        continue;
      }
      await tx.update(participation).set(values).where(eq(participation.id, o.id));
      const ch = [];
      if (o.roleName !== values.roleName) ch.push(`${o.roleName} \u2192 ${values.roleName}`);
      if (o.areaId !== r.areaId) ch.push(`Bereich ${master.areaName(o.areaId)} \u2192 ${master.areaName(r.areaId)}`);
      if (hm(o.arrivedAt) !== r.from || hm(o.leftAt) !== r.to) ch.push(timed ? `anwesend ${r.from || input.start}\u2013${r.to || input.end}` : "volle Zeit");
      if (ch.length) log.push(`${nameOf(r.memberId)}: ${ch.join(", ")}`);
      const before = type === "training" ? 0 : oldCredit(o);
      const after = type === "training" ? 0 : (_d = values.creditHours) != null ? _d : c.operationCredit;
      if (before !== after) await tx.insert(recordEntry).values({ memberId: r.memberId, date: day, kind: "SONSTIGES", text: `Einsatzzeit \u201E${op.title}\u201C korrigiert: ${fmtHours(before)} \u2192 ${fmtHours(after)}`, byId: v.id, byName: v.callsign, operationId });
    }
    const absences = (_e = input.absences) != null ? _e : [];
    for (const a of absences) {
      if (ids.includes(a.memberId) || !old.some((o) => o.memberId === a.memberId)) throw new ServiceError("Als fehlend markieren geht nur bei ausgetragenen Teilnehmern.", 400);
    }
    if (absences.length && !aar$1) throw new ServiceError("F\xFCr dieses Event gibt es keinen AAR, Fehlen kann nicht erfasst werden.", 400);
    for (const o of old) {
      if (!o.memberId || ids.includes(o.memberId)) continue;
      await tx.delete(participation).where(eq(participation.id, o.id));
      const minus = `\u2212${fmtHours(type === "training" ? 0 : oldCredit(o))}`;
      const a = absences.find((x) => x.memberId === o.memberId);
      if (a && aar$1) {
        const reason = a.reason.trim().slice(0, 512);
        const values = { status: a.status, reason, roleId: o.roleId, roleLabel: o.roleName.slice(0, 128), kind: "slot", byId: v.id };
        const [cur] = await tx.select({ id: absence.id }).from(absence).where(and(eq(absence.aarId, aar$1.id), eq(absence.memberId, o.memberId)));
        if (cur) await tx.update(absence).set(values).where(eq(absence.id, cur.id));
        else await tx.insert(absence).values({ aarId: aar$1.id, memberId: o.memberId, ...values });
        await tx.update(aarSlot).set({ noShow: true, absence: a.status }).where(and(eq(aarSlot.aarId, aar$1.id), eq(aarSlot.memberId, o.memberId)));
        await tx.insert(recordEntry).values({ memberId: o.memberId, date: day, kind: "SONSTIGES", text: `Teilnahme an \u201E${op.title}\u201C ausgetragen, nicht erschienen (${ABSENCE_LABELS[a.status]}, ${minus})`, byId: v.id, byName: v.callsign, operationId });
        log.push(`\u2212 ${nameOf(o.memberId)} (fehlte: ${ABSENCE_LABELS[a.status]}${reason ? `, \u201E${reason}\u201C` : ""})`);
        continue;
      }
      await tx.insert(recordEntry).values({ memberId: o.memberId, date: day, kind: "SONSTIGES", text: `Teilnahme an \u201E${op.title}\u201C ausgetragen (${minus})`, byId: v.id, byName: v.callsign, operationId });
      log.push(`\u2212 ${nameOf(o.memberId)}`);
    }
    const hasExtra = type === "drill" || type === "training";
    const oldExtra = JSON.stringify((_f = aar$1 == null ? void 0 : aar$1.extraTraining) != null ? _f : []);
    const newExtra = hasExtra ? input.extraTraining.map((q) => ({ areaId: q.areaId, hours: round2(q.hours) })) : [];
    if (hasExtra && oldExtra !== JSON.stringify(newExtra)) log.push(`Zus\xE4tzliche Ausbildungszeit: ${((_g = aar$1 == null ? void 0 : aar$1.extraTraining) != null ? _g : []).map((q) => `${fmtHours(q.hours)} ${master.areaName(q.areaId)}`).join(", ") || "keine"} \u2192 ${newExtra.map((q) => `${fmtHours(q.hours)} ${master.areaName(q.areaId)}`).join(", ") || "keine"}`);
    if (hasExtra) {
      const bookings = await tx.select().from(trainingBooking).where(eq(trainingBooking.operationId, operationId));
      const trainer = bookings.find((b) => b.kind === "trainer");
      const any = bookings[0];
      const trainerId = type === "training" ? op.missionId ? (_k = (_j = (_i = (_h = (await tx.select({ id: missionTraining.trainerId }).from(missionTraining).where(eq(missionTraining.missionId, op.missionId)))[0]) == null ? void 0 : _h.id) != null ? _i : trainer == null ? void 0 : trainer.trainerId) != null ? _j : any == null ? void 0 : any.trainerId) != null ? _k : null : (_m = (_l = trainer == null ? void 0 : trainer.trainerId) != null ? _l : any == null ? void 0 : any.trainerId) != null ? _m : null : (_n = any == null ? void 0 : any.trainerId) != null ? _n : null;
      const trArea = type === "training" ? (_r = (_q = op.missionId ? (_o = (await tx.select({ a: missionTraining.areaId }).from(missionTraining).where(eq(missionTraining.missionId, op.missionId)))[0]) == null ? void 0 : _o.a : void 0) != null ? _q : (_p = bookings.find((b) => b.kind === "training")) == null ? void 0 : _p.areaId) != null ? _r : master.areas[0].id : master.areas[0].id;
      if (bookings.length) await tx.delete(trainingBooking).where(eq(trainingBooking.operationId, operationId));
      const trName = trainerId ? (_s = names.get(trainerId)) != null ? _s : await nameOfId(tx, trainerId) : "";
      const book = async (title, kind, areaId, hours, members) => {
        if (!(hours > 0) || !members.length) return;
        const [b] = await tx.insert(trainingBooking).values({ title, kind, areaId, trainerId, trainerName: trName, hours, date: day, operationId });
        await tx.insert(trainingCredit).values(members.map((m) => ({ bookingId: b.insertId, memberId: m })));
      };
      if (type === "training") {
        const byHours = /* @__PURE__ */ new Map();
        for (const r of input.rows) if (r.memberId !== trainerId) byHours.set(credits.get(r.memberId), [...(_t = byHours.get(credits.get(r.memberId))) != null ? _t : [], r.memberId]);
        for (const [h, ms] of byHours) await book(op.title, "training", trArea, h, ms);
        if (trainerId) await book(`${op.title} (Ausbilder)`, "trainer", trArea, round2(c.credit * trainerFactorOf(await trainerFactor(tx))), [trainerId]);
      }
      for (const q of newExtra) await book(op.title + (type === "training" ? " (zus\xE4tzlich)" : " (Man\xF6ver)"), "extra", q.areaId, q.hours, ids);
    }
    const notes = input.notes.split("\n").map((x) => x.trim()).filter(Boolean);
    if (aar$1) {
      if (notes.join("|") !== ((_u = aar$1.notes) != null ? _u : []).join("|")) log.push("Vermerke ge\xE4ndert");
      await tx.update(aar).set({ notes, creditStart: win.startsAt, creditEnd: win.endsAt, creditFactor: isOd && !counted || c.factor === 0 ? 1 : c.factor, extraTraining: hasExtra && newExtra.length ? newExtra : null }).where(eq(aar.id, aar$1.id));
    }
    if (((_v = input.promos) == null ? void 0 : _v.length) && v.permissions.includes("promo.propose") && promotionEventType(type)) {
      for (const pr of input.promos) {
        if (!ids.includes(pr.memberId)) continue;
        if (await requestPromotion(tx, v, operationId, pr.memberId, pr.toRankId)) {
          const [rk] = await tx.select({ name: rank.name }).from(rank).where(eq(rank.id, pr.toRankId));
          log.push(`Bef\xF6rderung vorgeschlagen ${nameOf(pr.memberId)} \u2192 ${(_w = rk == null ? void 0 : rk.name) != null ? _w : "\u2014"}`);
        }
      }
    }
    const touched = [...absences.map((a) => a.memberId), ...input.rows.filter((r) => !byId.has(r.memberId)).map((r) => r.memberId)];
    for (const id of touched) await syncAutoOffense(tx, operationId, id, now);
    if (log.length) await tx.insert(eventEdit).values({ operationId, byId: v.id, text: log.join(" \xB7 "), at: now });
    return { changes: log.length };
  });
}

export { attendAbsence as a, decideOpenAbsence as b, submitFeedback as c, deleteAbsence as d, editEvent as e, eventView as f, givePersonFeedback as g, personFeedbackOf as h, pendingFeedback as p, setAbsence as s };
//# sourceMappingURL=event.mjs.map
