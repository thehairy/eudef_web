import { isArsenalClassKey } from '@eudef/domain'
import { z } from 'zod'
import { addClassRows } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

const Extra = z.record(z.string().max(64), z.union([z.string().max(2000), z.number(), z.null()]))
const Row = z.object({
  klassenname: z.string().trim().min(1).max(255),
  bezeichnung: z.string().max(2000).nullish(),
  stufe: z.number().int().min(0).max(7),
  extra: Extra.optional(),
})
const Body = z.object({ rows: z.array(Row).min(1).max(1000) })

/** Zeilen hinzufügen (auch mehrere auf einmal; vorhandene Klassennamen werden übersprungen) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const key = String(getRouterParam(event, 'key') ?? '')
  if (!isArsenalClassKey(key)) throw createError({ statusCode: 404, statusMessage: 'Unbekannte Waffenklasse' })
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => addClassRows(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), key, body.rows))
})
