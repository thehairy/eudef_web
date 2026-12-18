import { z } from 'zod'
import { featureEnabled } from '../../../lib/feature-flags'
import { saveBriefing } from '../../../lib/mission-actions'

const Body = z.object({ data: z.record(z.string(), z.unknown()), reason: z.string().max(2000).optional() })

/** Briefing / OPORD speichern (ME-24); `reason` = Änderungsgrund für den Hauptzeus (FED-15) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const builder = await featureEnabled(db, 'briefing.builder', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
  await runService(() => saveBriefing(db, viewerOf(auth), idParam(event), body.data, new Date(), { builder, reason: body.reason }))
  return { ok: true }
})
