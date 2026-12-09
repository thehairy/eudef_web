import { createEpic, EpicInput } from '../../../../lib/tickets'

/** Epic anlegen (EPC-n, nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, EpicInput.parse)
  return runService(() => createEpic(useDb(), actorOf(auth), body))
})
