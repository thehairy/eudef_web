import { eventDeletionImpact } from '../../../lib/event-delete'

/** Was beim Löschen des Events wegfällt (Rückfrage, nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return runService(() => eventDeletionImpact(useDb(), { operationId: idParam(event) }))
})
