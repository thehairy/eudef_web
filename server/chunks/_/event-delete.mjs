import { eV as participation, eW as absence, hU as missionFeedback, hD as personFeedback, eJ as recordEntry, f8 as offenseRecord, hE as trainingBooking, ln as promotionRequest, lo as signup, lp as galleryImage, lq as bingoCard, lr as bingoReport, F as ServiceError, ls as offenseRecordPenalty, lt as revokeOffense, lu as specialTime, dT as operation, lv as missionUploadIds, aU as mission, b3 as deleteUploads, L as auditLog, hB as aar } from '../nitro/nitro.mjs';
import { count, eq, and, inArray, or, ne } from 'drizzle-orm';

const SYSTEM = "System (Matrix)";
async function resolve(db, ref) {
  var _a, _b, _c;
  if ("operationId" in ref) {
    const [op2] = await db.select().from(operation).where(eq(operation.id, ref.operationId));
    if (!op2) throw new ServiceError("Event nicht gefunden.", 404);
    const [aar2] = await db.select({ id: aar.id }).from(aar).where(eq(aar.operationId, op2.id));
    return { missionId: op2.missionId, operationId: op2.id, aarId: (_a = aar2 == null ? void 0 : aar2.id) != null ? _a : null, title: op2.title, eventNo: op2.eventNo, type: op2.type, date: op2.date };
  }
  const [m] = await db.select().from(mission).where(eq(mission.id, ref.missionId));
  if (!m) throw new ServiceError("Mission nicht gefunden.", 404);
  const [op] = await db.select({ id: operation.id }).from(operation).where(eq(operation.missionId, m.id));
  const [aar$1] = op ? await db.select({ id: aar.id }).from(aar).where(eq(aar.operationId, op.id)) : [];
  return { missionId: m.id, operationId: (_b = op == null ? void 0 : op.id) != null ? _b : null, aarId: (_c = aar$1 == null ? void 0 : aar$1.id) != null ? _c : null, title: m.title, eventNo: m.eventNo, type: m.type, date: m.startsAt.toISOString().slice(0, 10) };
}
const n = async (q) => {
  var _a, _b;
  return (_b = (_a = (await q)[0]) == null ? void 0 : _a.n) != null ? _b : 0;
};
async function eventDeletionImpact(db, ref) {
  const r = await resolve(db, ref);
  const op = r.operationId;
  const aar = r.aarId;
  const mid = r.missionId;
  const [participants, absences, missionFeedback$1, personFeedback$1, records, autoSanctions, trainings, openPromotions, keptPromotions, keptSanctions, signups, galleryImages, bingoCards, bingoReports] = await Promise.all([
    op ? n(db.select({ n: count() }).from(participation).where(eq(participation.operationId, op))) : 0,
    aar ? n(db.select({ n: count() }).from(absence).where(eq(absence.aarId, aar))) : 0,
    aar ? n(db.select({ n: count() }).from(missionFeedback).where(eq(missionFeedback.aarId, aar))) : 0,
    aar ? n(db.select({ n: count() }).from(personFeedback).where(eq(personFeedback.aarId, aar))) : 0,
    op ? n(db.select({ n: count() }).from(recordEntry).where(eq(recordEntry.operationId, op))) : 0,
    op ? n(db.select({ n: count() }).from(offenseRecord).where(and(eq(offenseRecord.operationId, op), eq(offenseRecord.byName, SYSTEM)))) : 0,
    op ? n(db.select({ n: count() }).from(trainingBooking).where(eq(trainingBooking.operationId, op))) : 0,
    op ? n(db.select({ n: count() }).from(promotionRequest).where(and(eq(promotionRequest.operationId, op), eq(promotionRequest.status, "pending")))) : 0,
    op ? n(db.select({ n: count() }).from(promotionRequest).where(and(eq(promotionRequest.operationId, op), inArray(promotionRequest.status, ["approved", "rejected"])))) : 0,
    op || r.missionId ? n(db.select({ n: count() }).from(offenseRecord).where(manualRefOf(op, r.missionId))) : 0,
    mid ? n(db.select({ n: count() }).from(signup).where(eq(signup.missionId, mid))) : 0,
    mid ? n(db.select({ n: count() }).from(galleryImage).where(eq(galleryImage.missionId, mid))) : 0,
    mid ? n(db.select({ n: count() }).from(bingoCard).where(eq(bingoCard.missionId, mid))) : 0,
    mid ? n(db.select({ n: count() }).from(bingoReport).where(eq(bingoReport.missionId, mid))) : 0
  ]);
  return {
    title: r.title,
    eventNo: r.eventNo,
    date: r.date,
    remove: { participants, absences, feedback: missionFeedback$1 + personFeedback$1, records, autoSanctions, trainings, openPromotions, signups, galleryImages, bingoCards, bingoReports },
    keep: { promotions: keptPromotions, sanctions: keptSanctions }
  };
}
function manualRefOf(operationId, missionId) {
  const ref = or(
    operationId ? eq(offenseRecord.operationId, operationId) : void 0,
    missionId ? eq(offenseRecord.missionId, missionId) : void 0
  );
  return and(ref, ne(offenseRecord.byName, SYSTEM));
}
async function deleteEvent(db, actor, ref) {
  if (!actor.isSuperuser) throw new ServiceError("Events l\xF6schen d\xFCrfen nur Superuser.", 403);
  return db.transaction(async (tx) => {
    const r = await resolve(tx, ref);
    const op = r.operationId;
    if (op) {
      const autos = await tx.select({ id: offenseRecord.id, memberId: offenseRecord.memberId, revokedAt: offenseRecord.revokedAt }).from(offenseRecord).where(and(eq(offenseRecord.operationId, op), eq(offenseRecord.byName, SYSTEM)));
      const autoIds = autos.map((a) => a.id);
      if (autoIds.length) {
        const pens = await tx.select({ recordId: offenseRecordPenalty.recordId, effects: offenseRecordPenalty.effects }).from(offenseRecordPenalty).where(inArray(offenseRecordPenalty.recordId, autoIds));
        for (const a of autos) {
          const lasting = pens.some((p) => {
            var _a;
            const fx = (_a = p.effects) != null ? _a : {};
            return p.recordId === a.id && (!!fx.expel || !!fx.degrade);
          });
          if (!a.revokedAt && lasting) await revokeOffense(tx, null, a.memberId, a.id, { system: true });
        }
        await tx.delete(specialTime).where(inArray(specialTime.offenseRecordId, autoIds));
        await tx.delete(offenseRecord).where(inArray(offenseRecord.id, autoIds));
      }
      if (r.aarId) await tx.delete(personFeedback).where(eq(personFeedback.aarId, r.aarId));
      await tx.delete(trainingBooking).where(eq(trainingBooking.operationId, op));
      await tx.delete(promotionRequest).where(and(eq(promotionRequest.operationId, op), eq(promotionRequest.status, "pending")));
      await tx.delete(operation).where(eq(operation.id, op));
    }
    if (r.missionId) {
      const files = await missionUploadIds(tx, r.missionId);
      await tx.delete(mission).where(eq(mission.id, r.missionId));
      await deleteUploads(tx, files);
    }
    await tx.insert(auditLog).values({
      actorId: actor.id,
      action: "event.delete",
      entity: op ? "operation" : "mission",
      entityId: String(op != null ? op : r.missionId),
      data: { eventNo: r.eventNo, title: r.title, type: r.type, date: r.date, missionId: r.missionId, operationId: op }
    });
    return { title: r.title };
  });
}

export { deleteEvent as d, eventDeletionImpact as e };
//# sourceMappingURL=event-delete.mjs.map
