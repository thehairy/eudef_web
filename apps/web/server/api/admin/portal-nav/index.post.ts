import { NAV_LABEL_MAX, NAV_VISIBILITIES } from '@eudef/domain'
import { z } from 'zod'
import { savePortalNavSettings } from '../../../lib/portal-nav'

const Body = z.object({
  order: z.array(z.string().max(200)).max(200),
  items: z.record(z.string().max(200), z.object({
    label: z.string().max(NAV_LABEL_MAX).optional(),
    visibility: z.enum(NAV_VISIBILITIES).optional(),
  })),
})

/** Navigation speichern – nur Superuser; unbekannte Pfade fallen still weg */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const settings = await runService(() => savePortalNavSettings(useDb(), { id: auth.memberId, callsign: auth.card.callsign }, body))
  return { settings }
})
