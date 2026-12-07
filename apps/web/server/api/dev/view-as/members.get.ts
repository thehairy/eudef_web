import { z } from 'zod'
import { searchViewable } from '../../../lib/view-as'

const Query = z.object({ q: z.string().max(64).default('') })

/** 08 Als Mitglied ansehen: Personensuche nach Rufname, ohne Superuser und Entlassene (nur Superuser, nicht in der Ansicht) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const { q } = await getValidatedQuery(event, Query.parse)
  return { members: await searchViewable(useDb(), auth.memberId, q) }
})
