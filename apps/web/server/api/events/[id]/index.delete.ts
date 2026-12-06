import { deleteEvent } from '../../../lib/event-delete'

/** Event löschen mit allen Verweisen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteEvent(useDb(), viewerOf(auth), { operationId: idParam(event) }))
})
