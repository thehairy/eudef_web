import { addPullReview, ReviewInput } from '../../../../../lib/github-pull-reviews'

/** 03 GitHub: PR als getestet oder fehlerhaft markieren, optional mit Kommentar und BUG-Ticket */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const n = Number(getRouterParam(event, 'n'))
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: 'Ungültige PR-Nummer.' })
  const parsed = ReviewInput.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, message: parsed.error.issues[0]?.message ?? 'Ungültige Anfrage.' })
  return runGithub(() => runService(() => addPullReview(useDb(), actorOf(auth), githubConfig(event), n, parsed.data)))
})
