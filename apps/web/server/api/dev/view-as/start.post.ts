import { z } from 'zod'
import { startViewAs } from '../../../lib/view-as'

const Body = z.object({ memberId: z.number().int().positive() })

/**
 * 08 Als Mitglied ansehen: Ansicht starten (nur Superuser). Hängt die Ansicht an die eigene Sitzung; ab der nächsten
 * Anfrage sieht diese Sitzung das Portal als das Mitglied, 30 Minuten lang, nur lesend. Während einer laufenden
 * Ansicht lehnt die Middleware das ab (erst beenden).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const info = await runService(() => startViewAs(useDb(), { ...actorOf(auth), isSuperuser: auth.card.isSuperuser }, auth.session, body.memberId))
  return { callsign: info.callsign, until: info.until.toISOString() }
})
