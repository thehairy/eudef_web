import { z } from 'zod'
import { loadInbox } from '../../lib/notifications'

const Query = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) })

/** Eigene Benachrichtigungen (Glocke, Benachrichtigungscenter); stellt eine fällige Willkommensnachricht zu */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { limit } = await getValidatedQuery(event, Query.parse)
  return loadInbox(useDb(), { id: auth.memberId, callsign: auth.card.callsign }, { limit, readOnly: !!auth.viewAs })
})
