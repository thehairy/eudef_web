import { eventDeletionImpact } from '../../../../lib/event-delete'

/** Was beim Löschen der Mission wegfällt (Rückfrage, nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return runService(() => eventDeletionImpact(useDb(), { missionId: idParam(event) }))
})
