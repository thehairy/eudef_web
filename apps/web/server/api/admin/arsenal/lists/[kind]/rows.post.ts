import { z } from 'zod'
import { addListRows, LIST_BULK_MAX, listCtx, listKindOf } from '../../../../../lib/arsenal-lists'

const Extra = z.record(z.string().max(64), z.union([z.string().max(2000), z.number(), z.null()]))
const Row = z.object({
  name: z.string().trim().min(1).max(255),
  beschreibung: z.string().max(2000).nullish(),
  stufe: z.number().int().min(0).max(7).optional(),
  zuordnung: z.array(z.string().max(64)).max(200).optional(),
  extra: Extra.optional(),
})
const Body = z.object({ group: z.string().trim().min(1).max(64), rows: z.array(Row).min(1).max(LIST_BULK_MAX) })

/** Neue Struktur: Zeilen in eine Klasse einfügen (vorhandene werden übersprungen) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, 'kind'))
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return addListRows(useDb(), ctx, actorOf(auth), kind, body.group, body.rows)
  })
})
