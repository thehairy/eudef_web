import { inArray, schema as s } from '@eudef/db'
import { loadDeployTickets } from '../../../lib/portal-wishes'

/**
 * Entwicklerportal › 02 Deploy: offene Tickets für „Deploy-PR anlegen“ (nur Superuser). Dazu die frühere Nummer
 * (nach einem Wechsel der Art), damit auch alte Nummern in PR-Beschreibungen erkannt werden.
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const list = await loadDeployTickets(db)
  const former = list.length
    ? await db.select({ id: s.portalWish.id, formerKey: s.portalWish.formerKey }).from(s.portalWish).where(inArray(s.portalWish.id, list.map(t => t.id)))
    : []
  const byId = new Map(former.map(r => [r.id, r.formerKey]))
  return list.map(t => ({ ...t, formerKey: byId.get(t.id) ?? null }))
})
