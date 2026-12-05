import { offenseMessageOf } from '../../../../../lib/sanctions'

/** Mitteilung zum Kopieren erneut anzeigen (DO-25) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'person.sanctions')
  return { text: await offenseMessageOf(useDb(), idParam(event), idParam(event, 'recordId')) }
})
