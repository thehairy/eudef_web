import { z } from 'zod'
import { bulkListRows, LIST_BULK_MAX, listCtx, listKindOf } from '../../../../../lib/arsenal-lists'

const Name = z.string().trim().min(1).max(64)
const Op = z.discriminatedUnion('action', [
  z.object({ action: z.literal('delete') }),
  z.object({ action: z.literal('stage'), stufe: z.number().int().min(0).max(7) }),
  z.object({ action: z.literal('move'), group: Name }),
  z.object({ action: z.literal('copy'), group: Name }),
  z.object({ action: z.literal('loadout-add'), loadout: Name }),
  z.object({ action: z.literal('loadout-remove'), loadout: Name }),
])
const Body = z.object({ ids: z.array(z.number().int().positive()).min(1).max(LIST_BULK_MAX), op: Op })

/** Neue Struktur: viele Zeilen auf einmal (löschen, Stufe, verschieben, kopieren, Arsenal zuordnen) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, 'kind'))
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return bulkListRows(useDb(), ctx, actorOf(auth), kind, body.ids, body.op)
  })
})
