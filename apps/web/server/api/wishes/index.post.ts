import { SubmitInput, submitWish } from '../../lib/portal-wishes'

/** Wunsch, Fehler oder Feedback zum Portal einreichen (jedes freigeschaltete Mitglied) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, SubmitInput.parse)
  return runService(() => submitWish(useDb(), actorOf(auth), body))
})
