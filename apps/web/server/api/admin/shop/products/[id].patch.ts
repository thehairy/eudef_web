import { saveProduct } from '../../../../lib/shop'
import { ProductBody } from '../../../../lib/shop-body'
import { weaponClassNames } from '../../../../lib/weapon-classes'

/** Produkt ändern; gilt für neue Käufe (Recht „Katalog verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.catalog')
  const body = await readValidatedBody(event, ProductBody.parse)
  return runService(async () => {
    const pools = body.scope === 'alle' ? undefined : await weaponClassNames(useDb(), useArmaEnv())
    return saveProduct(useDb(), actorOf(auth), idParam(event), body, { pools })
  })
})
