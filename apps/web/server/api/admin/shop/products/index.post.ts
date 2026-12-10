import { z } from 'zod'
import { saveProduct } from '../../../../lib/shop'
import { ProductBody } from '../../../../lib/shop-body'
import { deleteProductDraft } from '../../../../lib/shop-product-drafts'

/** BUG-14: der Entwurf, aus dem das Produkt entsteht; er wird nach dem Anlegen gelöscht */
const Body = ProductBody.extend({ draftId: z.number().int().positive().optional() })

/** Produkt anlegen (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const { draftId, ...body } = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const res = await saveProduct(useDb(), actorOf(auth), null, body)
    if (draftId) await deleteProductDraft(useDb(), auth.memberId, draftId)
    return res
  })
})
