import { z } from 'zod'
import { resetCounter } from '../../../lib/sanctions'

const Body = z.object({ lift: z.boolean().default(false) })

/** Zähler für unentschuldigtes Fehlen zurücksetzen, optional laufende Sanktionen aufheben (DO-26, SA-03) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.sanction')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => resetCounter(useDb(), viewerOf(auth), idParam(event), body.lift))
  return { ok: true }
})
