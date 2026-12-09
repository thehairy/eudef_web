import { BulkInput, bulkUpdate } from '../../../lib/portal-wishes'

/** 09 Tickets › Liste: mehrere Tickets auf einmal ändern; je Ticket höchstens eine Nachricht (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, BulkInput.parse)
  return runService(() => bulkUpdate(useDb(), actorOf(auth), body))
})
