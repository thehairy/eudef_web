import { DiscountBody } from '../../../../lib/shop-discount-body'
import { saveDiscount } from '../../../../lib/shop-discounts'

/** Event oder Aktion ändern (nur Superuser); gekaufte Items behalten ihren Preis */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DiscountBody.parse)
  return runService(() => saveDiscount(useDb(), actorOf(auth), idParam(event), body))
})
