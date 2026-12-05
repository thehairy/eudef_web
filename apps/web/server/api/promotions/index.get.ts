import { promotionPlans, promotionRequests } from '../../lib/promotions'

/** Dashboard: offene Beförderungsvorschläge aus AARs und vorgemerkte Rangänderungen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const approve = auth.permissions.includes('promo.approve')
  const direct = auth.permissions.includes('promo.direct')
  return {
    requests: approve || direct ? await promotionRequests(db, { pendingOnly: true }) : [],
    plans: direct ? await promotionPlans(db) : [],
  }
})
