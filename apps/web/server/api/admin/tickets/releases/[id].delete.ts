import { deleteRelease } from '../../../../lib/tickets'

/** Geplantes Release löschen; Tickets gehen ins Backlog (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  return runService(() => deleteRelease(useDb(), actorOf(auth), id))
})
