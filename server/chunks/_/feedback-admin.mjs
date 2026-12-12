import { hD as personFeedback, hB as aar, aj as member, iL as hideAnonymousSender, hU as missionFeedback, F as ServiceError, iM as eventEdit, L as auditLog } from '../nitro/nitro.mjs';
import { and, eq, inArray, isNull, asc } from 'drizzle-orm';

function requireSuper(actor) {
  if (!actor.isSuperuser) throw new ServiceError("Feedback l\xF6schen d\xFCrfen nur Superuser.", 403);
}
async function unreadFeedback(db, memberId) {
  const rows = await db.select({
    id: personFeedback.id,
    at: personFeedback.at,
    kind: personFeedback.kind,
    text: personFeedback.text,
    fromId: personFeedback.fromMemberId,
    from: member.callsign,
    title: personFeedback.missionTitle,
    operationId: aar.operationId,
    anonymous: personFeedback.anonymous
  }).from(personFeedback).leftJoin(member, eq(member.id, personFeedback.fromMemberId)).leftJoin(aar, eq(aar.id, personFeedback.aarId)).where(and(eq(personFeedback.toMemberId, memberId), isNull(personFeedback.readAt))).orderBy(asc(personFeedback.at), asc(personFeedback.id));
  return rows.map(hideAnonymousSender).map((r) => {
    var _a;
    return { ...r, from: r.anonymous ? "Anonym" : r.fromId ? (_a = r.from) != null ? _a : "Mitglied" : "Ehemaliges Mitglied" };
  });
}
async function markFeedbackRead(db, memberId, ids, now = /* @__PURE__ */ new Date()) {
  const where = ids.length ? and(eq(personFeedback.toMemberId, memberId), inArray(personFeedback.id, ids), isNull(personFeedback.readAt)) : and(eq(personFeedback.toMemberId, memberId), isNull(personFeedback.readAt));
  const [r] = await db.update(personFeedback).set({ readAt: now }).where(where);
  return { marked: r.affectedRows };
}
async function deletePersonFeedback(db, actor, id) {
  requireSuper(actor);
  const [f] = await db.select({ id: personFeedback.id, toMemberId: personFeedback.toMemberId, kind: personFeedback.kind }).from(personFeedback).where(eq(personFeedback.id, id));
  if (!f) throw new ServiceError("Feedback nicht gefunden.", 404);
  await db.transaction(async (tx) => {
    await tx.delete(personFeedback).where(eq(personFeedback.id, id));
    await tx.insert(auditLog).values({ actorId: actor.id, action: "feedback.person.delete", entity: "member", entityId: String(f.toMemberId), data: { feedbackId: id, kind: f.kind } });
  });
}
async function deleteMissionFeedback(db, actor, operationId, id) {
  requireSuper(actor);
  const [f] = await db.select({ id: missionFeedback.id, memberId: missionFeedback.memberId }).from(missionFeedback).innerJoin(aar, eq(aar.id, missionFeedback.aarId)).where(and(eq(missionFeedback.id, id), eq(aar.operationId, operationId)));
  if (!f) throw new ServiceError("Feedback nicht gefunden.", 404);
  await db.transaction(async (tx) => {
    await tx.delete(missionFeedback).where(eq(missionFeedback.id, id));
    await tx.insert(eventEdit).values({ operationId, byId: actor.id, text: "Ein Feedback wurde gel\xF6scht (Superuser)." });
    await tx.insert(auditLog).values({ actorId: actor.id, action: "feedback.mission.delete", entity: "operation", entityId: String(operationId), data: { feedbackId: id, memberId: f.memberId } });
  });
}

export { deletePersonFeedback as a, deleteMissionFeedback as d, markFeedbackRead as m, unreadFeedback as u };
//# sourceMappingURL=feedback-admin.mjs.map
