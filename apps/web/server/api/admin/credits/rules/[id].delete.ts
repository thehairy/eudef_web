import { deleteCreditRule } from '../../../../lib/credit-rules'

/** Meilenstein-Regel löschen; gebuchte Credits bleiben (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteCreditRule(useDb(), actorOf(auth), idParam(event)))
})
