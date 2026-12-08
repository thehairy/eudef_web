import { featureEnabled, myOpenTickets } from '../../lib/feature-flags'

/** Feature-Schalter dashboard.tickets: eigene offene Tickets für die Karte „Meine Tickets“ auf dem Dashboard */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  if (!(await featureEnabled(db, 'dashboard.tickets', { id: auth.memberId, isSuperuser: auth.card.isSuperuser }))) {
    throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  }
  return myOpenTickets(db, auth.memberId)
})
