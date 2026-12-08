import { loadDeployTickets } from '../../../lib/portal-wishes'

/** Entwicklerportal › 02 Deploy: offene Tickets für „Deploy-PR anlegen“ (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return loadDeployTickets(useDb())
})
