import { z } from 'zod'
import { saveSkilltreeSettings } from '../../../lib/skilltree'

const Body = z.object({
  enabled: z.boolean(),
  url: z.string().trim().max(255),
  projects: z.array(z.object({
    projectId: z.string().trim().min(1).max(128),
    name: z.string().trim().max(128),
    areaId: z.number().int().positive().nullable(),
    /** Fehlt = unverändert; '' = löschen */
    secret: z.string().max(512).optional(),
  })).max(50),
})

/** Skilltree: Adresse, An/Aus und Projekte mit Client-Secret */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'skilltree.manage')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveSkilltreeSettings(useDb(), { id: auth.memberId, permissions: auth.permissions }, body, useSkilltreeEnv().secretKey))
  return { ok: true }
})
