import { getProductDraft } from '../../../../lib/shop-product-drafts'

/** Eigenen Produkt-Entwurf laden */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  return runService(() => getProductDraft(useDb(), auth.memberId, idParam(event)))
})
