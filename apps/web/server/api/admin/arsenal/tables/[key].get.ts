import { isArsenalClassKey } from '@eudef/domain'
import { z } from 'zod'
import { listClassRows } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

const Query = z.object({
  q: z.string().max(100).default(''),
  stufe: z.coerce.number().int().min(0).max(7).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

/** Zeilen einer Waffenklasse; Schlüssel „alle“ sucht in allen Waffenklassen */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const key = String(getRouterParam(event, 'key') ?? '')
  if (key !== 'alle' && !isArsenalClassKey(key)) throw createError({ statusCode: 404, statusMessage: 'Unbekannte Waffenklasse' })
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => listClassRows(useDb(), await requirePool(useDb(), useArmaEnv()), key === 'alle' ? null : key, { q: query.q, stage: query.stufe ?? null, page: query.page }))
})
