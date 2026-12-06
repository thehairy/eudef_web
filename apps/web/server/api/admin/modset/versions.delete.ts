import { z } from 'zod'
import { deleteModsetVersion } from '../../../lib/modset'

const Query = z.object({ version: z.string().min(1).max(32) })

/** 05.1 Ältere Modset-Version aus dem Archiv löschen (modset.edit); nicht die aktuelle, nicht wenn Missionen sie nutzen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'modset.edit')
  const { version } = await getValidatedQuery(event, Query.parse)
  await runService(() => deleteModsetVersion(useDb(), actorOf(auth), version))
  return { ok: true }
})
