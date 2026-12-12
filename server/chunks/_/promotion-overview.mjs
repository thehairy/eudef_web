import { bU as loadRanks, eq as loadPeople, eI as today, kT as promotionInputs, mx as promotionPlans, my as promotionRequests, eo as loadOrgUnits, kW as evaluatePromotion, dB as berlinDate, kX as promotionChip, me as rankView, md as orgUnitView, pp as promotionPlan, F as ServiceError, pq as withdrawPlan, ln as promotionRequest, L as auditLog, aj as member, mN as planPromotion } from '../nitro/nitro.mjs';
import { eq, and, isNull, inArray, desc } from 'drizzle-orm';

const ACTIONABLE = ["faellig", "ernennung", "pruefen"];
const de = (n) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });
function missingParts(reqs) {
  return reqs.filter((q) => !q.manual && !q.met && q.need != null).map((q) => {
    var _a;
    const tag = (_a = q.tag) != null ? _a : q.short.split(" ")[0];
    if (q.have == null) return `${tag} ohne Stichtag`;
    const gap = Math.max(0, q.need - q.have);
    return q.unit === "d" ? `${tag} ${Math.ceil(gap)} ${Math.ceil(gap) === 1 ? "Tag" : "Tage"}` : `${tag} ${de(Math.ceil(gap * 10) / 10)} h`;
  });
}
const fmtDay = (d) => {
  if (!d) return "";
  const [y, m, dd] = berlinDate(d).split("-");
  return `${dd}.${m}.${y}`;
};
async function rejectionsOf(db, memberIds) {
  var _a;
  if (!memberIds.length) return /* @__PURE__ */ new Map();
  const rows = await db.select({
    id: promotionRequest.id,
    memberId: promotionRequest.memberId,
    toRankId: promotionRequest.toRankId,
    reason: promotionRequest.decisionReason,
    decidedAt: promotionRequest.decidedAt,
    by: member.callsign
  }).from(promotionRequest).leftJoin(member, eq(member.id, promotionRequest.decidedById)).where(and(isNull(promotionRequest.operationId), eq(promotionRequest.status, "rejected"), inArray(promotionRequest.memberId, memberIds))).orderBy(desc(promotionRequest.decidedAt), desc(promotionRequest.id));
  const out = /* @__PURE__ */ new Map();
  for (const r of rows) {
    if (!out.has(r.memberId)) out.set(r.memberId, { id: r.id, toRankId: r.toRankId, reason: r.reason, by: (_a = r.by) != null ? _a : "\u2014", at: fmtDay(r.decidedAt), decidedAt: r.decidedAt });
  }
  return out;
}
async function promotionOverview(db, now = /* @__PURE__ */ new Date()) {
  const ranks = await loadRanks(db);
  const people = (await loadPeople(db, { today: today(now), ranks })).filter((p) => !p.dischargedOn && p.career !== "Anw\xE4rter");
  const ids = people.map((p) => p.id);
  const [{ inputs, avg, labels, calc }, plans, rejections, aar, units] = await Promise.all([
    promotionInputs(db, ids, now, ranks),
    promotionPlans(db),
    rejectionsOf(db, ids),
    promotionRequests(db, { pendingOnly: true }),
    loadOrgUnits(db)
  ]);
  const rows = people.flatMap((p) => {
    const input = inputs.get(p.id);
    if (!input) return [];
    const info = evaluatePromotion(input, avg, now, labels, calc.promotion);
    const plan = plans.find((x) => x.memberId === p.id);
    const rej = rejections.get(p.id);
    const rejected = rej && rej.toRankId === info.nextRankId && (!p.lastPromotionOn || !rej.decidedAt || berlinDate(rej.decidedAt) >= p.lastPromotionOn) ? rej : null;
    const request = aar.find((q) => q.memberId === p.id);
    return [{
      id: p.id,
      callsign: p.callsign,
      career: p.career,
      track: info.track,
      orgUnit: orgUnitView(units.find((u) => u.id === p.orgUnitId)),
      rank: rankView(p.rankId ? ranks.byId.get(p.rankId) : null),
      next: rankView(info.nextRankId ? ranks.byId.get(info.nextRankId) : null),
      status: info.status,
      chip: promotionChip(info),
      appointment: info.appointment,
      reqs: info.reqs.map((q) => ({ short: q.short, label: q.label, met: q.met, manual: q.manual })),
      missing: missingParts(info.reqs),
      earliest: info.earliest,
      regular: info.regular,
      lastPromotionOn: p.lastPromotionOn,
      plan: plan ? { id: plan.id, to: plan.to, kind: plan.kind, by: plan.by, created: plan.created } : null,
      rejection: rejected ? { id: rejected.id, reason: rejected.reason, by: rejected.by, at: rejected.at } : null,
      aarRequest: request ? { operationId: request.operationId, event: request.event, to: request.to, by: request.by } : null
    }];
  });
  return { rows, avgMissionHours: avg, labels };
}
async function current(db, memberId, now) {
  const { rows } = await promotionOverview(db, now);
  const row = rows.find((r) => r.id === memberId);
  if (!row) throw new ServiceError("Mitglied nicht in der Bef\xF6rderungs\xFCbersicht.", 404);
  return row;
}
async function planFromOverview(db, actor, memberId, opts = {}) {
  var _a, _b;
  const now = (_a = opts.now) != null ? _a : /* @__PURE__ */ new Date();
  const row = await current(db, memberId, now);
  if (!row.next) throw new ServiceError("Kein weiterer Rang in dieser Laufbahn.", 400);
  if (!ACTIONABLE.includes(row.status)) throw new ServiceError("Die Voraussetzungen sind noch nicht erf\xFCllt. Au\xDFer der Reihe geht nur \xFCber die Verwaltung im Profil.", 400);
  const reason = ((_b = opts.reason) == null ? void 0 : _b.trim()) || (row.appointment ? "Ernennung" : "Voraussetzungen erf\xFCllt");
  const res = await planPromotion(db, actor, memberId, { toRankId: row.next.id, kind: "regular", reason: `${reason} (03.3 Bef\xF6rderungen)` });
  if (row.rejection) await db.delete(promotionRequest).where(eq(promotionRequest.id, row.rejection.id));
  return { text: `Vorgemerkt: ${row.callsign} \u2192 ${res.to}. Der Zeus spricht sie bei einer Mission aus.` };
}
async function rejectFromOverview(db, actor, memberId, reason, now = /* @__PURE__ */ new Date()) {
  var _a;
  const why = reason.trim().slice(0, 512);
  if (!why) throw new ServiceError("Bitte eine Begr\xFCndung f\xFCr die Ablehnung angeben.", 400);
  const row = await current(db, memberId, now);
  if (!row.next) throw new ServiceError("Kein weiterer Rang in dieser Laufbahn.", 400);
  if (row.plan) throw new ServiceError("F\xFCr diese Person ist schon eine Bef\xF6rderung vorgemerkt \u2013 erst zur\xFCckziehen.", 409);
  if (row.rejection) await db.delete(promotionRequest).where(eq(promotionRequest.id, row.rejection.id));
  const [m] = await db.select({ rankId: member.rankId }).from(member).where(eq(member.id, memberId));
  const [res] = await db.insert(promotionRequest).values({
    operationId: null,
    memberId,
    fromRankId: (_a = m == null ? void 0 : m.rankId) != null ? _a : null,
    toRankId: row.next.id,
    proposedById: actor.id,
    status: "rejected",
    decidedById: actor.id,
    decidedAt: now,
    decisionReason: why
  });
  const id = res.insertId;
  await db.insert(auditLog).values({ actorId: actor.id, action: "promotion.review.reject", entity: "promotion_request", entityId: String(id), data: { memberId, toRankId: row.next.id, reason: why } });
  return { text: `Bef\xF6rderung von ${row.callsign} zum ${row.next.name} abgelehnt.` };
}
async function clearRejection(db, actor, memberId, now = /* @__PURE__ */ new Date()) {
  const row = await current(db, memberId, now);
  if (!row.rejection) throw new ServiceError("Keine Ablehnung gefunden.", 404);
  await db.delete(promotionRequest).where(eq(promotionRequest.id, row.rejection.id));
  await db.insert(auditLog).values({ actorId: actor.id, action: "promotion.review.clear", entity: "promotion_request", entityId: String(row.rejection.id), data: { memberId, reason: row.rejection.reason } });
  return { text: `Ablehnung f\xFCr ${row.callsign} aufgehoben.` };
}
async function withdrawFromOverview(db, actor, memberId, planId, opts) {
  const [p] = await db.select({ memberId: promotionPlan.memberId, kind: promotionPlan.kind }).from(promotionPlan).where(eq(promotionPlan.id, planId));
  if (!p || p.memberId !== memberId) throw new ServiceError("Keine offene Vormerkung gefunden.", 404);
  if (p.kind !== "regular" && !opts.direct) throw new ServiceError("Diese Vormerkung kann nur zur\xFCckziehen, wer \u201ER\xE4nge \xE4ndern\u201C hat.", 403);
  await withdrawPlan(db, actor, planId);
  return { text: "Vormerkung zur\xFCckgezogen." };
}

export { promotionOverview as a, clearRejection as c, planFromOverview as p, rejectFromOverview as r, withdrawFromOverview as w };
//# sourceMappingURL=promotion-overview.mjs.map
