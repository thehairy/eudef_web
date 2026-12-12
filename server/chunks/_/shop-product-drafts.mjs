import { fZ as shopProductDraft, F as ServiceError } from '../nitro/nitro.mjs';
import { and, eq, desc, count } from 'drizzle-orm';

const MAX_PRODUCT_DRAFTS = 50;
const MAX_BYTES = 2e5;
const notFound = () => new ServiceError("Entwurf nicht gefunden.", 404);
async function listProductDrafts(db, memberId) {
  return db.select({ id: shopProductDraft.id, name: shopProductDraft.name, type: shopProductDraft.type, updatedAt: shopProductDraft.updatedAt }).from(shopProductDraft).where(eq(shopProductDraft.memberId, memberId)).orderBy(desc(shopProductDraft.updatedAt), desc(shopProductDraft.id));
}
async function getProductDraft(db, memberId, id) {
  const [d] = await db.select().from(shopProductDraft).where(and(eq(shopProductDraft.id, id), eq(shopProductDraft.memberId, memberId)));
  if (!d) throw notFound();
  return { id: d.id, data: d.data, updatedAt: d.updatedAt };
}
const summary = (data) => ({
  name: typeof data.draft.name === "string" ? data.draft.name.trim().slice(0, 128) : "",
  type: typeof data.draft.type === "string" ? data.draft.type.slice(0, 16) : ""
});
async function saveProductDraft(db, memberId, id, data) {
  if (JSON.stringify(data).length > MAX_BYTES) throw new ServiceError("Der Entwurf ist zu gro\xDF.", 400);
  if (id === null) {
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(shopProductDraft).where(eq(shopProductDraft.memberId, memberId));
    if (n >= MAX_PRODUCT_DRAFTS) throw new ServiceError(`Du hast schon ${MAX_PRODUCT_DRAFTS} Produkt-Entw\xFCrfe. L\xF6sche alte unter \u201EMeine Entw\xFCrfe\u201C.`, 409);
    const [r2] = await db.insert(shopProductDraft).values({ memberId, data, ...summary(data) });
    return { id: r2.insertId, updatedAt: /* @__PURE__ */ new Date() };
  }
  const updatedAt = /* @__PURE__ */ new Date();
  const [r] = await db.update(shopProductDraft).set({ data, ...summary(data), updatedAt }).where(and(eq(shopProductDraft.id, id), eq(shopProductDraft.memberId, memberId)));
  if (!r.affectedRows) throw notFound();
  return { id, updatedAt };
}
async function deleteProductDraft(db, memberId, id) {
  const [r] = await db.delete(shopProductDraft).where(and(eq(shopProductDraft.id, id), eq(shopProductDraft.memberId, memberId)));
  return r.affectedRows > 0;
}

export { deleteProductDraft as d, getProductDraft as g, listProductDrafts as l, saveProductDraft as s };
//# sourceMappingURL=shop-product-drafts.mjs.map
