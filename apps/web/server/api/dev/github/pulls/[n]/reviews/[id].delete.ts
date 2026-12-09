import { deletePullReview } from '../../../../../../lib/github-pull-reviews'

/** 03 GitHub: Testvermerk zurücknehmen (ein daraus angelegtes Ticket bleibt) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const n = Number(getRouterParam(event, 'n'))
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(n) || n < 1 || !Number.isInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Ungültige Anfrage.' })
  return runService(() => deletePullReview(useDb(), actorOf(auth), n, id))
})
