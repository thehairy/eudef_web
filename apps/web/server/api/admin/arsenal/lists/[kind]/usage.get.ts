import { z } from 'zod'
import { listCtx, listKindOf } from '../../../../../lib/arsenal-lists'
import { weaponClassUsage } from '../../../../../lib/weapon-classes'

const Query = z.object({ klasse: z.string().trim().min(1).max(64) })

/** Neue Struktur: wer nennt diese Waffenklasse noch (Shop-Limitierungen, Spieler-Items)? Vor dem Löschen */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => {
    if (listKindOf(getRouterParam(event, 'kind')) !== 'weapons') throw createError({ statusCode: 404, statusMessage: 'Nur für Waffenklassen' })
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return weaponClassUsage(useDb(), ctx.pool, ctx.settings, query.klasse)
  })
})
