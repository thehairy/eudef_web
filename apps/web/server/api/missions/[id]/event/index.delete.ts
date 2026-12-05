import { deleteEvent } from '../../../../lib/event-delete'

/** Mission samt Einsatz löschen, mit allen Verweisen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteEvent(useDb(), viewerOf(auth), { missionId: idParam(event) }))
})
