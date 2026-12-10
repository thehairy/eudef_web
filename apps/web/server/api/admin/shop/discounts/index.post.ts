import { DiscountBody } from '../../../../lib/shop-discount-body'
import { saveDiscount } from '../../../../lib/shop-discounts'

/** Event oder Aktion anlegen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DiscountBody.parse)
  return runService(() => saveDiscount(useDb(), actorOf(auth), null, body))
})
