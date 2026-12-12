import { aj as member, dw as landingVersion, dx as normalizeLandingPage, dy as landingIssues, dz as loadUpload, dA as visibleLandingBlocks, dB as berlinDate, V as setting, dC as landingImageIds, dD as upload, F as ServiceError, b4 as sniffImage, b5 as storeUpload, dE as defaultLandingPage, L as auditLog } from '../nitro/nitro.mjs';
import { eq, desc, and, inArray, lt, notInArray } from 'drizzle-orm';

const LANDING_DRAFT_KEY = "landing.draft";
const LANDING_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
const LANDING_VERSIONS_KEPT = 50;
const IMAGE_GRACE_MS = 24 * 60 * 60 * 1e3;
async function audit(db, actor, action, entityId, data = {}) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "landing", entityId: entityId === null ? null : String(entityId), data });
}
function landingToday(now = /* @__PURE__ */ new Date()) {
  return berlinDate(now);
}
async function loadPublishedLanding(db) {
  const [row] = await db.select({ id: landingVersion.id, content: landingVersion.content, at: landingVersion.publishedAt }).from(landingVersion).orderBy(desc(landingVersion.id)).limit(1);
  if (!row) return { page: defaultLandingPage(), versionId: null, publishedAt: null };
  return { page: normalizeLandingPage(row.content), versionId: row.id, publishedAt: row.at };
}
async function loadDraftRow(db) {
  const [row] = await db.select({ value: setting.value, at: setting.updatedAt, by: member.callsign }).from(setting).leftJoin(member, eq(member.id, setting.updatedById)).where(eq(setting.key, LANDING_DRAFT_KEY));
  return row != null ? row : null;
}
async function landingAdminData(db, now = /* @__PURE__ */ new Date()) {
  var _a, _b;
  const [published, draftRow, versions] = await Promise.all([
    loadPublishedLanding(db),
    loadDraftRow(db),
    db.select({ id: landingVersion.id, at: landingVersion.publishedAt, note: landingVersion.note, by: member.callsign }).from(landingVersion).leftJoin(member, eq(member.id, landingVersion.publishedById)).orderBy(desc(landingVersion.id)).limit(LANDING_VERSIONS_KEPT)
  ]);
  const draft = draftRow ? normalizeLandingPage(draftRow.value) : published.page;
  const today = landingToday(now);
  return {
    today,
    draft,
    published: published.page,
    hasDraft: !!draftRow && JSON.stringify(draft) !== JSON.stringify(published.page),
    draftSavedAt: (_a = draftRow == null ? void 0 : draftRow.at) != null ? _a : null,
    draftSavedBy: (_b = draftRow == null ? void 0 : draftRow.by) != null ? _b : null,
    publishedVersionId: published.versionId,
    publishedAt: published.publishedAt,
    versions,
    issues: landingIssues(draft, today)
  };
}
async function saveLandingDraft(db, actor, raw) {
  const page = normalizeLandingPage(raw);
  const ids = landingImageIds(page);
  if (ids.length) {
    const have = new Set((await db.select({ id: upload.id }).from(upload).where(and(inArray(upload.id, ids), eq(upload.kind, "landing")))).map((r) => r.id));
    for (const b of page.blocks) {
      if (b.f.img && !have.has(Number(b.f.img))) b.f.img = "";
      for (const it of b.items) if (it.img && !have.has(Number(it.img))) it.img = "";
    }
  }
  await db.insert(setting).values({ key: LANDING_DRAFT_KEY, value: page, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: page, updatedById: actor.id } });
  return { draft: page, issues: landingIssues(page, landingToday()) };
}
async function discardLandingDraft(db, actor) {
  await db.delete(setting).where(eq(setting.key, LANDING_DRAFT_KEY));
  await audit(db, actor, "landing.discard", null);
}
async function publishLanding(db, actor, now = /* @__PURE__ */ new Date()) {
  var _a;
  const draftRow = await loadDraftRow(db);
  const page = draftRow ? normalizeLandingPage(draftRow.value) : (await loadPublishedLanding(db)).page;
  const errors = landingIssues(page, landingToday(now)).filter((i) => i.level === "error");
  if (errors.length) {
    throw new ServiceError(`Noch ${errors.length === 1 ? "ein Fehler" : `${errors.length} Fehler`} in der Pr\xFCfliste: ${errors.slice(0, 3).map((e) => e.text).join(" \xB7 ")}`, 400);
  }
  const note = ((_a = draftRow == null ? void 0 : draftRow.value) == null ? void 0 : _a.restoredFrom) ? `Wiederhergestellt aus Version ${Number(draftRow.value.restoredFrom)}` : "";
  const [res] = await db.insert(landingVersion).values({ content: page, note, publishedById: actor.id });
  await db.delete(setting).where(eq(setting.key, LANDING_DRAFT_KEY));
  await audit(db, actor, "landing.publish", res.insertId, { blocks: page.blocks.length });
  await pruneLanding(db, now);
  return { versionId: res.insertId };
}
async function restoreLandingVersion(db, actor, id) {
  const [row] = await db.select({ content: landingVersion.content }).from(landingVersion).where(eq(landingVersion.id, id));
  if (!row) throw new ServiceError("Version nicht gefunden.", 404);
  const page = { ...normalizeLandingPage(row.content), restoredFrom: id };
  await db.insert(setting).values({ key: LANDING_DRAFT_KEY, value: page, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: page, updatedById: actor.id } });
  await audit(db, actor, "landing.restore", id);
}
async function pruneLanding(db, now) {
  var _a;
  const keep = await db.select({ id: landingVersion.id, content: landingVersion.content }).from(landingVersion).orderBy(desc(landingVersion.id)).limit(LANDING_VERSIONS_KEPT);
  const oldest = (_a = keep.at(-1)) == null ? void 0 : _a.id;
  if (oldest && keep.length >= LANDING_VERSIONS_KEPT) await db.delete(landingVersion).where(lt(landingVersion.id, oldest));
  const draftRow = await loadDraftRow(db);
  const used = /* @__PURE__ */ new Set();
  for (const v of keep) for (const id of landingImageIds(normalizeLandingPage(v.content))) used.add(id);
  if (draftRow) for (const id of landingImageIds(normalizeLandingPage(draftRow.value))) used.add(id);
  const cutoff = new Date(now.getTime() - IMAGE_GRACE_MS);
  const old = and(eq(upload.kind, "landing"), lt(upload.createdAt, cutoff));
  await db.delete(upload).where(used.size ? and(old, notInArray(upload.id, [...used])) : old);
}
async function uploadLandingImage(db, actor, base64) {
  const buf = Buffer.from(base64, "base64");
  if (!buf.length) throw new ServiceError("Bitte ein Bild w\xE4hlen.", 400);
  if (buf.length > LANDING_IMAGE_MAX_BYTES) throw new ServiceError("Das Bild ist gr\xF6\xDFer als 3 MB.", 400);
  const mime = sniffImage(buf);
  if (!mime) throw new ServiceError("Bitte ein Bild w\xE4hlen (PNG, JPG oder WebP).", 400);
  const id = await storeUpload(db, { kind: "landing", mime, data: buf, uploadedById: actor.id });
  await audit(db, actor, "landing.image", id, { mime, bytes: buf.length });
  return { id };
}
async function loadLandingImage(db, id) {
  return loadUpload(db, id, "landing");
}
async function publicLanding(db, opts) {
  const { page } = await loadPublishedLanding(db);
  return { blocks: visibleLandingBlocks(page, { member: opts.member, today: landingToday(opts.now) }), bg: page.bg };
}

export { loadLandingImage as a, loadPublishedLanding as b, publicLanding as c, discardLandingDraft as d, landingToday as e, landingAdminData as l, publishLanding as p, restoreLandingVersion as r, saveLandingDraft as s, uploadLandingImage as u };
//# sourceMappingURL=landing.mjs.map
