import { ReplyInput, replyToWish } from '../../../lib/portal-wishes'

/** Nachfrage der einreichenden Person im eigenen Ticket (Text und/oder Dateien) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, ReplyInput.parse)
  return runService(() => replyToWish(useDb(), actorOf(auth), id, body))
})
