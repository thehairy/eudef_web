import { myOpenTickets } from '../../lib/portal-wishes'

/** Eigene offene Tickets für die Karte „Meine Tickets“ auf dem Dashboard */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return myOpenTickets(useDb(), auth.memberId)
})
