import { z } from 'zod'
import { rejectItem } from '../../../../../lib/shop-library'

const Body = z.object({ reason: z.string().trim().min(3, 'Bitte eine Begründung angeben.').max(512) })

/** Kauf mit Begründung ablehnen (Recht „Käufe bestätigen und erstatten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.purchases')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => rejectItem(useDb(), actorOf(auth), idParam(event), body.reason))
})
