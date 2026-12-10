import { z } from 'zod'
import { WEAPON_POOLS } from '@eudef/domain'
import { requestActorOf } from '../../../../../lib/shop-request-body'
import { changeUnlockedItem } from '../../../../../lib/shop-requests'

const Body = z.object({
  className: z.string().max(255),
  scope: z.enum(['alle', 'nur', 'ausser']),
  scopeClasses: z.array(z.string().refine(v => WEAPON_POOLS.includes(v), 'Unbekannte Waffenklasse.')).max(20),
  comment: z.string().max(2000).optional(),
})

/** Freigeschaltetes individuelles Item ändern (Klassenname, Limitierung); „Individuelle Items prüfen“ */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.custom')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => changeUnlockedItem(useDb(), requestActorOf(auth), idParam(event), body))
})
