import { z } from 'zod'
import type { StoredGroup } from '@eudef/db'
import { createMission } from '../../lib/mission-create'
import { adoptDraftAttachments } from '../../lib/briefing-attachments'
import { adoptDraftCover } from '../../lib/mission-cover'
import { deleteDraft } from '../../lib/mission-drafts'
import { checkPlanForMission, linkPlanToMission } from '../../lib/mission-calendar'
import { featureEnabled } from '../../lib/feature-flags'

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
  /** Kalendereintrag (02.3), aus dem die Mission entsteht (WUN-49) */
  planId: z.number().int().positive().nullable().optional(),
})

/** Neue Mission (ME-01 ff.) oder abgelehnte erneut einreichen; ein mitgegebener eigener Entwurf wird danach
 * gelöscht, seine Briefing-Anlagen übernimmt die Mission */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const body = await readValidatedBody(event, Body.parse)
  const { draftId, planId, ...input } = body
  const viewer = viewerOf(auth)
  // Bausteine (Briefing-Baukasten, WUN-62) nur mit Feature-Schalter; die abgeleiteten Felder kommen dann aus dem alten Editor
  if (Array.isArray(input.briefing?.blocks) && !await featureEnabled(useDb(), 'briefing.builder', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) delete input.briefing!.blocks
  // Aus dem Kalender: Eintrag muss genehmigt, eigen und am selben Tag sein (nur bei neuen Missionen)
  if (planId && !input.missionId) await runService(() => checkPlanForMission(useDb(), viewer, planId, input.date))
  const r = await runService(() => createMission(useDb(), viewer, { ...input, groups: input.groups as StoredGroup[] }))
  if (planId && !input.missionId) await linkPlanToMission(useDb(), viewer, planId, r.id)
  if (draftId) {
    // Schon beim Erstellen hochgeladene Briefing-Anlagen (WUN-45) und das Missionsbild (WUN-44) gehen an die Mission, bevor der Entwurf wegfällt
    await adoptDraftAttachments(useDb(), auth.memberId, draftId, r.id)
    await adoptDraftCover(useDb(), auth.memberId, draftId, r.id)
    await deleteDraft(useDb(), auth.memberId, draftId)
  }
  return r
})
