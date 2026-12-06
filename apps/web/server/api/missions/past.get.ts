import { pastOperations, PAST_PAGE } from '../../lib/mission-view'

/** 02 Missionen: „Vergangene Einsätze & AAR“ seitenweise nachladen und durchsuchen (?offset, ?q) */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const q = getQuery(event)
  const offset = Number(q.offset ?? 0)
  return pastOperations(useDb(), {
    offset: Number.isFinite(offset) ? offset : 0,
    limit: PAST_PAGE,
    q: typeof q.q === 'string' ? q.q : '',
  })
})
