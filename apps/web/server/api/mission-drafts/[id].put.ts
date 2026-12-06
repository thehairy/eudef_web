import { z } from 'zod'
import { type DraftData, saveDraft } from '../../lib/mission-drafts'

const Body = z.object({ data: DraftDataSchema })

/** Eigenen Entwurf überschreiben (automatisches Speichern) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveDraft(useDb(), auth.memberId, idParam(event), body.data as DraftData))
})
