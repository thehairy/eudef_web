import { CreateInput, createTicket } from '../../../lib/portal-wishes'

/** Ticket direkt im Ticket-Board anlegen, ohne Umweg über „Feedback“ (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, CreateInput.parse)
  return runService(() => createTicket(useDb(), actorOf(auth), body))
})
