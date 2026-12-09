import { isArsenalClassKey } from '@eudef/domain'
import { deleteClassRow } from '../../../../../lib/arsenal-tables'
import { requirePool } from '../../../../../lib/arsenal-admin'

/** Zeile löschen (echt, kein __nc_deleted) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const key = String(getRouterParam(event, 'key') ?? '')
  const id = Number(getRouterParam(event, 'id'))
  if (!isArsenalClassKey(key) || !Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: 'Unbekannte Zeile' })
  return runService(async () => deleteClassRow(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), key, id))
})
