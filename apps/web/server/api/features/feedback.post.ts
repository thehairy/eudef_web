import { FlagFeedbackInput, submitFlagFeedback } from '../../lib/feature-flags'

/** Rückmeldung zur Beta eines Feature-Schalters: wird ein FED-Ticket im Wünsche-Board (nur wer die Beta gerade sieht) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, b => FlagFeedbackInput.parse(b))
  return runService(() => submitFlagFeedback(useDb(), { ...actorOf(auth), isSuperuser: auth.card.isSuperuser }, body))
})
