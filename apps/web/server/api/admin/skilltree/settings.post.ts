import { z } from 'zod'
import { saveSkilltreeSettings } from '../../../lib/skilltree'

const Body = z.object({
  enabled: z.boolean(),
  url: z.string().trim().max(255),
  projects: z.array(z.object({
    projectId: z.string().trim().min(1).max(128),
    name: z.string().trim().max(128),
    clientId: z.string().trim().max(128),
    areaId: z.number().int().positive().nullable(),
    /** Fehlt = unverändert; '' = löschen */
    secret: z.string().max(512).optional(),
  })).max(50),
})

/** Skilltree: Adresse, An/Aus und Projekte mit Client-Secret – nur Superuser */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  if (!auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: 'Nur für Superuser' })
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveSkilltreeSettings(useDb(), { id: auth.memberId, isSuperuser: true }, body, useSkilltreeEnv().secretKey))
  return { ok: true }
})
