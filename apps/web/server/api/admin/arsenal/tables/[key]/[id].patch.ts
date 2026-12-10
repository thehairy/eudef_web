import { ARSENAL_CLASS_KEYS, isArsenalClassKey } from '@eudef/domain'
import { z } from 'zod'
import { updateClassRow } from '../../../../../lib/arsenal-tables'
import { requirePool } from '../../../../../lib/arsenal-admin'

const Body = z.object({
  klassenname: z.string().trim().min(1).max(255).optional(),
  bezeichnung: z.string().max(2000).nullish(),
  stufe: z.number().int().min(0).max(7).optional(),
  extra: z.record(z.string().max(64), z.union([z.string().max(2000), z.number(), z.null()])).optional(),
  moveTo: z.enum(ARSENAL_CLASS_KEYS).optional(),
})

/** Zeile ändern oder in eine andere Waffenklasse verschieben */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const key = String(getRouterParam(event, 'key') ?? '')
  const id = Number(getRouterParam(event, 'id'))
  if (!isArsenalClassKey(key) || !Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: 'Unbekannte Zeile' })
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => updateClassRow(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), key, id, body))
})
