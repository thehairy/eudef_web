import { nb as missionDraftAttachment, nc as missionDraft, b3 as deleteUploads, F as ServiceError } from '../nitro/nitro.mjs';
import { eq, and, desc, count } from 'drizzle-orm';

const MAX_DRAFTS = 50;
const notFound = () => new ServiceError("Entwurf nicht gefunden.", 404);
async function listDrafts(db, memberId) {
  return db.select({ id: missionDraft.id, title: missionDraft.title, day: missionDraft.day, type: missionDraft.type, createdAt: missionDraft.createdAt, updatedAt: missionDraft.updatedAt }).from(missionDraft).where(eq(missionDraft.memberId, memberId)).orderBy(desc(missionDraft.updatedAt), desc(missionDraft.id));
}
async function getDraft(db, memberId, id) {
  const [d] = await db.select().from(missionDraft).where(and(eq(missionDraft.id, id), eq(missionDraft.memberId, memberId)));
  if (!d) throw notFound();
  const cover = d.coverUploadId ? `/api/mission-drafts/${d.id}/cover?v=${d.coverUploadId}` : null;
  return { id: d.id, data: d.data, updatedAt: d.updatedAt, cover };
}
const summary = (data) => ({
  title: data.details.title.trim().slice(0, 255),
  day: /^\d{4}-\d{2}-\d{2}$/.test(data.details.date) ? data.details.date : "",
  type: data.details.type
});
async function saveDraft(db, memberId, id, data) {
  if (id === null) {
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(missionDraft).where(eq(missionDraft.memberId, memberId));
    if (n >= MAX_DRAFTS) throw new ServiceError(`Du hast schon ${MAX_DRAFTS} Entw\xFCrfe. L\xF6sche alte Entw\xFCrfe unter \u201EMissionen\u201C, um neue anzulegen.`, 409);
    const [r2] = await db.insert(missionDraft).values({ memberId, data, ...summary(data) });
    return { id: r2.insertId, updatedAt: /* @__PURE__ */ new Date() };
  }
  const updatedAt = /* @__PURE__ */ new Date();
  const [r] = await db.update(missionDraft).set({ data, ...summary(data), updatedAt }).where(and(eq(missionDraft.id, id), eq(missionDraft.memberId, memberId)));
  if (!r.affectedRows) throw notFound();
  return { id, updatedAt };
}
async function copyDraft(db, memberId, id) {
  const d = await getDraft(db, memberId, id);
  const data = { ...d.data, details: { ...d.data.details, title: d.data.details.title ? `${d.data.details.title} (Kopie)` : "" } };
  return saveDraft(db, memberId, null, data);
}
async function deleteDraft(db, memberId, id) {
  const uploads = await db.select({ id: missionDraftAttachment.uploadId }).from(missionDraftAttachment).innerJoin(missionDraft, eq(missionDraft.id, missionDraftAttachment.draftId)).where(and(eq(missionDraftAttachment.draftId, id), eq(missionDraft.memberId, memberId)));
  const [cover] = await db.select({ id: missionDraft.coverUploadId }).from(missionDraft).where(and(eq(missionDraft.id, id), eq(missionDraft.memberId, memberId)));
  const [r] = await db.delete(missionDraft).where(and(eq(missionDraft.id, id), eq(missionDraft.memberId, memberId)));
  await deleteUploads(db, [...uploads.map((u) => u.id), cover == null ? void 0 : cover.id]);
  return r.affectedRows > 0;
}

export { copyDraft as c, deleteDraft as d, getDraft as g, listDrafts as l, saveDraft as s };
//# sourceMappingURL=mission-drafts.mjs.map
