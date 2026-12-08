import { VIEW_AS_MINUTES } from '@eudef/domain'
import { recentViews } from '../../../lib/view-as'

/**
 * Entwicklerportal › 08 Als Mitglied ansehen: laufende Ansicht dieser Sitzung und „Zuletzt angesehen“ (alle Superuser).
 * Auch während der Ansicht erreichbar (für „Ansicht beenden“), dann für ihren Superuser.
 */
export default defineEventHandler(async (event) => {
  const { auth } = await requireViewAsOperator(event)
  setHeader(event, 'cache-control', 'no-store')
  const v = auth.viewAs
  return {
    minutes: VIEW_AS_MINUTES,
    active: v ? { callsign: v.callsign, memberId: v.memberId, startedAt: v.startedAt.toISOString(), until: v.until.toISOString() } : null,
    recent: await recentViews(useDb()),
  }
})
