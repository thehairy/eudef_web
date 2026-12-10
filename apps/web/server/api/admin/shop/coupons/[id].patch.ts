import { CouponBody } from '../../../../lib/shop-discount-body'
import { saveCoupon } from '../../../../lib/shop-discounts'

/** Gutschein ändern (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, CouponBody.parse)
  return runService(() => saveCoupon(useDb(), actorOf(auth), idParam(event), body))
})
