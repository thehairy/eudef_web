import { z } from 'zod'
import { LIST_SORTS, listCtx, listKindOf, listRows } from '../../../../../lib/arsenal-lists'

const Query = z.object({
  /** Klassen kommagetrennt */
  klassen: z.string().max(4000).default(''),
  q: z.string().max(100).default(''),
  stufe: z.coerce.number().int().min(0).max(7).optional(),
  doppelt: z.enum(['1', '0']).optional(),
  arsenal: z.string().max(64).optional(),
  sort: z.enum(LIST_SORTS).optional(),
  ab: z.enum(['1', '0']).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

/** Neue Struktur: Zeilen mit Filtern (Klassen, Suche, Stufe, Doppelte, Arsenal), sortiert, seitenweise */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, 'kind'))
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return listRows(ctx, kind, {
      groups: query.klassen.split(',').map(x => x.trim()).filter(Boolean),
      q: query.q,
      stage: query.stufe ?? null,
      dup: query.doppelt === '1',
      loadout: query.arsenal || undefined,
      sort: query.sort,
      desc: query.ab === '1',
      page: query.page,
    })
  })
})
