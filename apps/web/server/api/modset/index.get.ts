import { loadModset } from '../../lib/modset'

/** 05.1 Modset für alle Mitglieder; `canEdit` mit „Modset & optionale Mods bearbeiten“ */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const modset = await loadModset(useDb())
  return { ...modset, canEdit: auth.permissions.includes('modset.edit') }
})
