import { arsenalRolesAdmin } from '../../../../lib/arsenal-roles'

/** Arsenale je Rolle: Rollen, Bereiche, Zuordnung, vorhandene Klassen (aus der Arma-DB) und Arsenale */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  return runService(async () => arsenalRolesAdmin(useDb(), useArmaEnv()))
})
