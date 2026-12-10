import { z } from 'zod'
import { featureEnabled } from '../../../lib/feature-flags'
import { cartView } from '../../../lib/shop'

const Query = z.object({ coupon: z.string().max(40).optional() })

/** Warenkorb mit Prüfung wie beim Kauf; `coupon` rechnet einen Gutschein ein (Schalter shop.coupons) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const q = await getValidatedQuery(event, Query.parse)
  const db = useDb()
  const coupon = q.coupon?.trim() && await featureEnabled(db, 'shop.coupons', { id: auth.memberId, isSuperuser: auth.card.isSuperuser }) ? q.coupon.trim() : null
  return cartView(db, auth.memberId, new Date(), coupon)
})
