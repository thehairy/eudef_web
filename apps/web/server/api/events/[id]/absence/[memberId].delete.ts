import { deleteAbsence } from '../../../../lib/event'

/** Fehlen löschen (nur Fehleinträge, AA-28) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await runService(() => deleteAbsence(useDb(), viewerOf(auth), idParam(event), idParam(event, 'memberId')))
  return { ok: true }
})
