import { z } from 'zod'
import { recordPresence } from '../../lib/presence'
import { recordBeat } from '../../lib/presence-live'

/*
 * Herzschlag des offenen Portal-Fensters (jede Minute und beim Seitenwechsel). `active` = Eingabe in den letzten 5 Minuten
 * für den Online-Status. Die übrigen Felder sind für Entwicklerportal › 11 Im Portal (Ort, Gerät, Stand) und fehlen bei
 * Tabs mit altem Stand. Antwort `reload`: Ein Superuser hat Tabs mit altem Stand zum Neuladen aufgefordert.
 */
const body = z.object({
  active: z.boolean(),
  client: z.string().regex(/^[\w-]{8,40}$/).optional(),
  path: z.string().max(400).optional(),
  tab: z.string().max(400).nullish(),
  typing: z.boolean().optional(),
  device: z.enum(['desktop', 'phone', 'tablet']).optional(),
  browser: z.string().max(40).optional(),
  os: z.string().max(40).optional(),
  viewport: z.string().max(20).optional(),
  app: z.boolean().optional(),
  build: z.string().max(80).optional(),
  errors: z.number().int().min(0).max(10_000).optional(),
})

export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const beat = await readValidatedBody(event, body.parse)
  const db = useDb()
  await recordPresence(db, auth.memberId, beat.active)
  const { reload } = await recordBeat(db, auth.memberId, beat, String(useRuntimeConfig().app.buildId ?? ''))
  return { ok: true, reload }
})
