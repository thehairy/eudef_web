import { z } from 'zod'
import { listCtx, listKindOf, updateListRow } from '../../../../../../lib/arsenal-lists'

const Extra = z.record(z.string().max(64), z.union([z.string().max(2000), z.number(), z.null()]))
const Body = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  beschreibung: z.string().max(2000).nullish(),
  stufe: z.number().int().min(0).max(7).optional(),
  group: z.string().trim().min(1).max(64).optional(),
  zuordnung: z.array(z.string().max(64)).max(200).optional(),
  extra: Extra.optional(),
})

/** Neue Struktur: eine Zeile ändern (auch Klasse wechseln) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const id = idParam(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, 'kind'))
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return updateListRow(useDb(), ctx, actorOf(auth), kind, id, body)
  })
})
