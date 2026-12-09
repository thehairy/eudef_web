import { z } from 'zod'
import { nudgeReload } from '../../../lib/presence-live'

/** 11 Im Portal: Tabs mit altem Stand zum Neuladen auffordern (alle oder die genannten Personen) */
const body = z.object({ memberIds: z.array(z.number().int().positive()).max(500).optional() })

export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const { memberIds } = await readValidatedBody(event, body.parse)
  const tabs = await nudgeReload(useDb(), auth.memberId, String(useRuntimeConfig().app.buildId ?? ''), memberIds ?? null)
  return { tabs }
})
