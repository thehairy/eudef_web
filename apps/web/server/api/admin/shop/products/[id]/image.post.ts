import { z } from 'zod'
import { setProductImage } from '../../../../../lib/shop'

const Body = z.object({ data: z.string().min(1).max(5_000_000) })

/** Produktbild hochladen oder ersetzen (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setProductImage(useDb(), actorOf(auth), idParam(event), body.data))
})
