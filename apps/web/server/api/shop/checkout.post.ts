import { z } from 'zod'
import { featureEnabled } from '../../lib/feature-flags'
import { checkout } from '../../lib/shop'

const Body = z.object({
  productIds: z.array(z.number().int().positive()).min(1).max(100),
  /** Gutschein-Code (Schalter shop.coupons) */
  coupon: z.string().max(40).optional(),
  /** Summe, die die Person gesehen hat; weicht der Preis ab (Aktion ausverkauft, Event vorbei), wird nichts gekauft */
  total: z.number().int().min(0).optional(),
})

/** Warenkorb kaufen: alles oder nichts; `productIds` = was die Person gesehen hat */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  if (body.coupon?.trim() && !await featureEnabled(db, 'shop.coupons', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) {
    throw createError({ statusCode: 403, statusMessage: 'Gutscheine sind noch nicht freigeschaltet.' })
  }
  return runService(() => checkout(db, auth.memberId, body.productIds, new Date(), { coupon: body.coupon?.trim() || null, total: body.total }))
})
