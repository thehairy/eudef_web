import { parseLiveScopes } from '@eudef/domain'
import { readLive } from '../../lib/live'

/**
 * Live-Aktualisierung: Stand der Zähler je Bereich (?s=mission:12,missions,portal). Öffentlich, weil auch die
 * Gastansicht (/einsatz/<id>) mitliest; verrät nur, dass sich etwas geändert hat, nicht was.
 */
export default defineEventHandler(async (event) => {
  const scopes = parseLiveScopes(getQuery(event).s)
  setHeader(event, 'cache-control', 'no-store')
  return { revs: await readLive(useDb(), scopes) }
})
