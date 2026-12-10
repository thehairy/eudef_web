import { z } from 'zod'
import { type ProductDraftData, saveProductDraft } from '../../../../lib/shop-product-drafts'

const Body = z.object({ data: z.object({ draft: z.record(z.string(), z.unknown()) }).catchall(z.unknown()) })

/** Eigenen Produkt-Entwurf überschreiben (automatisches Speichern) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveProductDraft(useDb(), auth.memberId, idParam(event), body.data as ProductDraftData))
})
