import { loadTicketConfig } from '../../../lib/tickets'

/** 09 Tickets › Konfiguration lesen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return loadTicketConfig(useDb())
})
