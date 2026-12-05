import { z } from 'zod'
import { decidePromotion } from '../../../../lib/promotions'

const Body = z.object({ approve: z.boolean(), reason: z.string().max(512).default('') })

/** Beförderungsvorschlag aus dem AAR freigeben oder ablehnen (ZR-13) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'promo.approve')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  await runService(() => db.transaction(tx => decidePromotion(tx, actorOf(auth), idParam(event), body.approve, body.reason)))
  return { ok: true }
})
