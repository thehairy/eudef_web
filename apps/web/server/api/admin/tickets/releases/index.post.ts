import { createRelease, ReleaseInput } from '../../../../lib/tickets'

/** Geplantes Release anlegen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, ReleaseInput.parse)
  return runService(() => createRelease(useDb(), actorOf(auth), body))
})
