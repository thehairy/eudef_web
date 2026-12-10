import { removeProductImage } from '../../../../../lib/shop'

/** Produktbild entfernen (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  await runService(() => removeProductImage(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
