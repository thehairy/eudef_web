import { deleteTsMapping } from '../../../../lib/teamspeak/admin'

/** 06.7: Zuordnung löschen; wer die Gruppe nur dadurch hatte, verliert sie beim nächsten Abgleich */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'teamspeak.manage')
  return runService(() => deleteTsMapping(useDb(), { id: auth.memberId }, idParam(event)))
})
