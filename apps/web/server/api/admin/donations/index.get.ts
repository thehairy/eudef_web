import { z } from 'zod'
import { PERIOD_KEY_RE } from '@eudef/domain'
import { donationsAdmin } from '../../../lib/donations'

const Query = z.object({ period: z.string().regex(PERIOD_KEY_RE).optional() })

/** Adminpanel › Shop › Spenden (nur Superuser): Eingänge, Ziel je Zeitraum, Einstellungen */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const q = await getValidatedQuery(event, Query.parse)
  return donationsAdmin(useDb(), q)
})
