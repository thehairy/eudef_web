import { deleteProductDraft } from '../../../../lib/shop-product-drafts'

/** Eigenen Produkt-Entwurf löschen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  return { ok: await deleteProductDraft(useDb(), auth.memberId, idParam(event)) }
})
