/**
 * BUG-14: Entwürfe neuer Produkte (Adminpanel › Shop › Katalog). Das Formular speichert seinen Stand automatisch wie
 * „Mission erstellen“, damit Eingaben einen Seiten- oder Tab-Wechsel überstehen. Jeder Entwurf gehört genau einer
 * Person; andere sehen ihn nicht. Beim Anlegen des Produkts wird er gelöscht. Geprüft wird erst beim Speichern des Produkts.
 */
import { and, count, desc, eq, schema as s } from '@eudef/db'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const MAX_PRODUCT_DRAFTS = 50
/** Formular-Stand als JSON; Obergrenze gegen Missbrauch des automatischen Speicherns */
const MAX_BYTES = 200_000

export interface ProductDraftData {
  draft: { name?: unknown, type?: unknown, [k: string]: unknown }
  [k: string]: unknown
}

const notFound = () => new ServiceError('Entwurf nicht gefunden.', 404)

export async function listProductDrafts(db: Db, memberId: number) {
  return db.select({ id: s.shopProductDraft.id, name: s.shopProductDraft.name, type: s.shopProductDraft.type, updatedAt: s.shopProductDraft.updatedAt })
    .from(s.shopProductDraft).where(eq(s.shopProductDraft.memberId, memberId)).orderBy(desc(s.shopProductDraft.updatedAt), desc(s.shopProductDraft.id))
}

export async function getProductDraft(db: Db, memberId: number, id: number) {
  const [d] = await db.select().from(s.shopProductDraft).where(and(eq(s.shopProductDraft.id, id), eq(s.shopProductDraft.memberId, memberId)))
  if (!d) throw notFound()
  return { id: d.id, data: d.data as ProductDraftData, updatedAt: d.updatedAt }
}

const summary = (data: ProductDraftData) => ({
  name: typeof data.draft.name === 'string' ? data.draft.name.trim().slice(0, 128) : '',
  type: typeof data.draft.type === 'string' ? data.draft.type.slice(0, 16) : '',
})

/** Neuer Entwurf (id null) oder eigenen überschreiben */
export async function saveProductDraft(db: Db, memberId: number, id: number | null, data: ProductDraftData) {
  if (JSON.stringify(data).length > MAX_BYTES) throw new ServiceError('Der Entwurf ist zu groß.', 400)
  if (id === null) {
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.shopProductDraft).where(eq(s.shopProductDraft.memberId, memberId))
    if (n >= MAX_PRODUCT_DRAFTS) throw new ServiceError(`Du hast schon ${MAX_PRODUCT_DRAFTS} Produkt-Entwürfe. Lösche alte unter „Meine Entwürfe“.`, 409)
    const [r] = await db.insert(s.shopProductDraft).values({ memberId, data, ...summary(data) })
    return { id: r.insertId, updatedAt: new Date() }
  }
  const updatedAt = new Date()
  const [r] = await db.update(s.shopProductDraft).set({ data, ...summary(data), updatedAt })
    .where(and(eq(s.shopProductDraft.id, id), eq(s.shopProductDraft.memberId, memberId)))
  if (!r.affectedRows) throw notFound()
  return { id, updatedAt }
}

export async function deleteProductDraft(db: Db, memberId: number, id: number) {
  const [r] = await db.delete(s.shopProductDraft).where(and(eq(s.shopProductDraft.id, id), eq(s.shopProductDraft.memberId, memberId)))
  return r.affectedRows > 0
}
