import { saveProduct } from '../../../../lib/shop'
import { ProductBody } from '../../../../lib/shop-body'

/** Produkt anlegen (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const body = await readValidatedBody(event, ProductBody.parse)
  return runService(() => saveProduct(useDb(), actorOf(auth), null, body))
})
