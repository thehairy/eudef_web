import { deleteEpic } from '../../../../lib/tickets'

/** Epic löschen; Tickets bleiben (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  return runService(() => deleteEpic(useDb(), actorOf(auth), id))
})
