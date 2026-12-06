import { F as canManageMission } from './aar.mjs';
import { S as ServiceError } from './member-admin.mjs';
import { aG as briefingAttachment, T as mission, X as missionZeus } from './db.mjs';
import { and, eq, count, asc } from 'drizzle-orm';

const ATTACHMENT_MAX_BYTES = 3 * 1024 * 1024;
const ATTACHMENT_MAX_COUNT = 6;
function sniffImage(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buf.length >= 3 && buf[0] === 255 && buf[1] === 216 && buf[2] === 255) return "image/jpeg";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
async function requireBriefingEdit(db, v, missionId) {
  const [m] = await db.select({ id: mission.id, status: mission.status, builderId: mission.builderId }).from(mission).where(eq(mission.id, missionId));
  if (!m) throw new ServiceError("Mission nicht gefunden.", 404);
  const zeusIds = (await db.select({ id: missionZeus.memberId }).from(missionZeus).where(eq(missionZeus.missionId, missionId))).map((z2) => z2.id);
  const may = canManageMission({ m, zeusIds }, { memberId: v.id, permissions: v.permissions }) || m.status === "ended" && v.permissions.includes("event.edit");
  if (!may) throw new ServiceError("Anlagen bearbeiten d\xFCrfen Zeus, Missionsbauer und \u201EAlle Missionen verwalten\u201C.", 403);
}
async function listAttachments(db, missionId) {
  const rows = await db.select({ id: briefingAttachment.id, title: briefingAttachment.title, bytes: briefingAttachment.bytes, createdAt: briefingAttachment.createdAt }).from(briefingAttachment).where(eq(briefingAttachment.missionId, missionId)).orderBy(asc(briefingAttachment.sort), asc(briefingAttachment.id));
  return rows.map((r) => ({ ...r, url: `/api/missions/${missionId}/attachments/${r.id}` }));
}
async function addAttachment(db, v, missionId, input) {
  var _a, _b;
  await requireBriefingEdit(db, v, missionId);
  const buf = Buffer.from(input.base64, "base64");
  if (!buf.length) throw new ServiceError("Bitte ein Bild w\xE4hlen.", 400);
  if (buf.length > ATTACHMENT_MAX_BYTES) throw new ServiceError("Das Bild ist gr\xF6\xDFer als 3 MB.", 400);
  const mime = sniffImage(buf);
  if (!mime) throw new ServiceError("Bitte ein Bild w\xE4hlen (PNG, JPG oder WebP).", 400);
  const [n] = await db.select({ n: count() }).from(briefingAttachment).where(eq(briefingAttachment.missionId, missionId));
  if (((_a = n == null ? void 0 : n.n) != null ? _a : 0) >= ATTACHMENT_MAX_COUNT) throw new ServiceError(`H\xF6chstens ${ATTACHMENT_MAX_COUNT} Anlagen je Mission.`, 409);
  const title = input.title.trim().slice(0, 128) || "Lagekarte";
  const [r] = await db.insert(briefingAttachment).values({ missionId, title, mime, bytes: buf.length, data: buf.toString("base64"), sort: (_b = n == null ? void 0 : n.n) != null ? _b : 0, uploadedById: v.id });
  return { id: r.insertId };
}
async function removeAttachment(db, v, missionId, attachmentId) {
  await requireBriefingEdit(db, v, missionId);
  const [r] = await db.delete(briefingAttachment).where(and(eq(briefingAttachment.id, attachmentId), eq(briefingAttachment.missionId, missionId)));
  if (!r.affectedRows) throw new ServiceError("Anlage nicht gefunden.", 404);
}
async function loadAttachment(db, missionId, attachmentId) {
  const [r] = await db.select({ mime: briefingAttachment.mime, data: briefingAttachment.data, title: briefingAttachment.title }).from(briefingAttachment).where(and(eq(briefingAttachment.id, attachmentId), eq(briefingAttachment.missionId, missionId)));
  return r != null ? r : null;
}

export { addAttachment as a, listAttachments as b, loadAttachment as l, removeAttachment as r, sniffImage as s };
//# sourceMappingURL=briefing-attachments.mjs.map
