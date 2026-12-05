import { pronouncePlan } from '../../../../lib/promotions'

/** Vorgemerkte Rangänderung jetzt aussprechen (Dashboard) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'promo.direct')
  const db = useDb()
  const r = await runService(() => db.transaction(tx => pronouncePlan(tx, actorOf(auth), idParam(event), 'im Portal')))
  return { text: `Ausgesprochen: ${r?.to ?? ''}.` }
})
