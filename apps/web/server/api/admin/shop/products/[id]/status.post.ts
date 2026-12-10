import { z } from 'zod'
import { setProductStatus } from '../../../../../lib/shop-library'

const Body = z.object({ active: z.boolean(), keep: z.boolean().optional() })

/** Produkt aktivieren oder deaktivieren; Käufer behalten oder verlieren das Item (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setProductStatus(useDb(), actorOf(auth), idParam(event), body))
})
