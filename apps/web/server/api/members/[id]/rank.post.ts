import { z } from 'zod'
import { planPromotion, promote } from '../../../lib/promotions'

const Body = z.object({
  when: z.enum(['now', 'plan']),
  toRankId: z.number().int().positive(),
  kind: z.enum(['regular', 'extraordinary', 'demotion']),
  reason: z.string().max(512).default(''),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})

/** Rang ändern: sofort (auch rückwirkend) oder vormerken (DO-15, ZR-14 bis ZR-16) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'promo.direct')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const id = idParam(event)
  return runService(async () => {
    if (body.when === 'plan') {
      const r = await planPromotion(db, actorOf(auth), id, body)
      return { text: `Vorgemerkt: ${r.to}. Der Zeus kann sie bei einer Mission aussprechen – oder du sprichst sie im Dashboard aus.` }
    }
    const r = await db.transaction(tx => promote(tx, actorOf(auth), id, { toRankId: body.toRankId, kind: body.kind, reason: body.reason, date: body.date, announceReason: { text: body.reason, by: auth.card.callsign } }, { announce: true }))
    return { text: `Rang geändert: ${r?.to ?? ''}. In der Dienstakte eingetragen.` }
  })
})
