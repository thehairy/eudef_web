import { deleteRecord } from '../../../../lib/records'

/** Eintrag der Dienstakte löschen (DO-12), mit Korrekturprotokoll */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.recordsEdit')
  await runService(() => deleteRecord(useDb(), viewerOf(auth), idParam(event), idParam(event, 'recordId')))
  return { ok: true }
})
