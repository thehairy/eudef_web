import { UpdateInput, updateWish } from '../../../lib/portal-wishes'

/** 06.9 Wünsche: Stand, Antwort, interne Notiz (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, UpdateInput.parse)
  return runService(() => updateWish(useDb(), actorOf(auth), id, body))
})
