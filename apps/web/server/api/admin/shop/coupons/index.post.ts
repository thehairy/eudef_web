import { CouponBody } from '../../../../lib/shop-discount-body'
import { saveCoupon } from '../../../../lib/shop-discounts'

/** Gutschein anlegen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, CouponBody.parse)
  return runService(() => saveCoupon(useDb(), actorOf(auth), null, body))
})
