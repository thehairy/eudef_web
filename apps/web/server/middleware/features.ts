import { featureForPath } from '@eudef/domain'
import { featureEnabled } from '../lib/feature-flags'

/**
 * Entwicklerportal › 07 Feature-Schalter, Server-Seite: API-Pfade hinter einem Schalter (FEATURE_API in @eudef/domain)
 * antworten angemeldeten Mitgliedern nur, wenn sie den Schalter sehen; sonst 404. Gäste und Nicht-Freigeschaltete laufen
 * durch, der Endpunkt prüft sie wie bisher. Andere Pfade kosten hier nur einen Regex-Vergleich.
 */
export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/')) return
  const key = featureForPath(event.path)
  if (!key) return
  const auth = await getAuth(event)
  if (!auth || auth.state !== 'member' || auth.memberId === null) return
  const member = await requireMember(event)
  if (await featureEnabled(useDb(), key, { id: member.memberId, isSuperuser: member.card.isSuperuser })) return
  throw createError({ statusCode: 404, statusMessage: 'Ausgeschaltet', message: 'Diese Funktion ist gerade ausgeschaltet.' })
})
