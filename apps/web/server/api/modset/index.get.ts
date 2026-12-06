import { z } from 'zod'
import { loadModsetAt, modsetVersions } from '../../lib/modset'

const Query = z.object({ version: z.string().max(32).optional() })

/**
 * 05.1 Modset für alle Mitglieder; `canEdit` mit „Modset & optionale Mods bearbeiten“. Mit `?version=` eine ältere
 * Version aus dem Archiv (z. B. für eine Mission, die sie verlangt); `versions` listet alle zum Herunterladen.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { version } = await getValidatedQuery(event, Query.parse)
  const db = useDb()
  const [modset, versions] = await Promise.all([loadModsetAt(db, version?.trim() ?? ''), modsetVersions(db)])
  if (!modset) throw createError({ statusCode: 404, statusMessage: `Modset-Version ${version} gibt es nicht (mehr).` })
  const current = versions.find(v => v.current)?.version ?? modset.version
  return { ...modset, current, isCurrent: modset.version === current, versions, canEdit: auth.permissions.includes('modset.edit') }
})
