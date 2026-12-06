import { promotionOverview } from '../../../lib/promotion-overview'

/** 03.3 Beförderungen: Stand aller Mitglieder, Vormerkungen und Ablehnungen */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['promo.review', 'promo.direct', 'promo.approve'])
  const db = useDb()
  const data = await promotionOverview(db)
  const has = (k: 'promo.review' | 'promo.direct' | 'promo.approve') => auth.permissions.includes(k)
  return {
    ...data,
    can: {
      decide: has('promo.review') || has('promo.direct'),
      direct: has('promo.direct'),
    },
  }
})
