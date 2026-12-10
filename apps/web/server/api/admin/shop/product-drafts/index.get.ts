import { listProductDrafts } from '../../../../lib/shop-product-drafts'

/** Eigene Produkt-Entwürfe (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  return listProductDrafts(useDb(), auth.memberId)
})
