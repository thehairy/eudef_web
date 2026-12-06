import { z } from 'zod'
import { dossierAccess } from '@eudef/domain'
import { setMemberMilestone } from '../../../lib/training'

const Body = z.object({
  milestoneId: z.number().int().positive(),
  achieved: z.boolean(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(512).optional(),
})

/** Profil → Ausbildungen: Meilenstein abhaken oder zurücknehmen („Meilensteine vergeben“, nicht bei sich selbst) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  const id = idParam(event)
  if (!dossierAccess(auth.permissions, auth.memberId === id, auth.card.isSuperuser).can.milestones) {
    throw createError({ statusCode: 403, statusMessage: 'Die eigenen Meilensteine kann man nicht selbst abhaken.' })
  }
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setMemberMilestone(useDb(), actorOf(auth), id, body.milestoneId, body))
})
