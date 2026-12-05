import { withdrawPlan } from '../../../../lib/promotions'

/** Vorgemerkte Rangänderung zurückziehen (ZR-15) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'promo.direct')
  await runService(() => withdrawPlan(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})
