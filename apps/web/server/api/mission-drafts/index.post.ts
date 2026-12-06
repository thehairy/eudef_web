import { z } from 'zod'
import { type DraftData, copyDraft, saveDraft } from '../../lib/mission-drafts'

const Body = z.union([z.object({ copyOf: z.number().int().positive() }), z.object({ data: DraftDataSchema })])

/** Neuen Entwurf anlegen (automatisch beim ersten Ändern im Assistenten) oder einen eigenen kopieren */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => ('copyOf' in body ? copyDraft(useDb(), auth.memberId, body.copyOf) : saveDraft(useDb(), auth.memberId, null, body.data as DraftData)))
})
