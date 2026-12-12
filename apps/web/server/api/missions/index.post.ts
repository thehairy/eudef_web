import { z } from 'zod'
import type { StoredGroup } from '@eudef/db'
import { createMission } from '../../lib/mission-create'
import { adoptDraftAttachments } from '../../lib/briefing-attachments'
import { adoptDraftCover } from '../../lib/mission-cover'
import { deleteDraft } from '../../lib/mission-drafts'

const Body = DetailsSchema.extend({
  missionId: z.number().int().positive().nullable().optional(),
  teamSetId: z.number().int().positive().nullable(),
  groups: GroupsSchema,
  radio: ListRadioSchema.nullable().optional(),
  limitsOverridden: z.boolean(),
  /** „Ohne Genehmigung“ (Spezialevent) */
  limitsFree: z.boolean().default(false),
  useFixedHolders: z.boolean().default(true),
  /** Kommentar für die Genehmigung (nur wenn die Slotliste eine braucht) */
  approvalNote: z.string().max(1000).optional(),
  briefing: z.record(z.string(), z.unknown()).optional(),
  /** Entwurf, aus dem die Mission stammt; wird nach dem Anlegen gelöscht */
  draftId: z.number().int().positive().nullable().optional(),
})

/** Neue Mission (ME-01 ff.) oder abgelehnte erneut einreichen; ein mitgegebener eigener Entwurf wird danach
 * gelöscht, seine Briefing-Anlagen übernimmt die Mission */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const body = await readValidatedBody(event, Body.parse)
  const { draftId, ...input } = body
  const r = await runService(() => createMission(useDb(), viewerOf(auth), { ...input, groups: input.groups as StoredGroup[] }))
  if (draftId) {
    // Schon beim Erstellen hochgeladene Briefing-Anlagen (WUN-45) und das Missionsbild (WUN-44) gehen an die Mission, bevor der Entwurf wegfällt
    await adoptDraftAttachments(useDb(), auth.memberId, draftId, r.id)
    await adoptDraftCover(useDb(), auth.memberId, draftId, r.id)
    await deleteDraft(useDb(), auth.memberId, draftId)
  }
  return r
})
