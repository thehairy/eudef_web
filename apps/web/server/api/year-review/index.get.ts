import { ownYearReview } from '../../lib/year-review'

/**
 * Eigener Jahresrückblick fürs Dashboard-Pop-up. null, wenn die Leitung ihn ausgeschaltet hat, der Zeitraum nicht
 * passt oder die Person im Jahr keinen Einsatz hatte. `?preview=1` (nur Superuser) zeigt ihn unabhängig davon.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  const preview = getQuery(event).preview === '1'
  if (preview && !auth.card.isSuperuser) throw createError({ statusCode: 403, statusMessage: 'Vorschau nur für Superuser' })
  return runService(() => ownYearReview(useDb(), auth.memberId, { preview }))
})
