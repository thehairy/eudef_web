import { z } from 'zod'
import { testSkilltreeReport } from '../../../lib/skilltree-report'

const Body = z.object({
  projectId: z.string().max(128),
  skillId: z.string().max(128),
  username: z.string().max(128).optional(),
})

/** Skilltree: „Meldung testen“ – meldet einen Skill wirklich ins LMS und zeigt die Antworten (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: 'Nur für Superuser' })
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => testSkilltreeReport(useDb(), useSkilltreeEnv(), auth.memberId, body))
})
