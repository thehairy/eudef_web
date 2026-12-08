import { MergeBody, mergePull } from '../../../../../lib/github-pulls'

/** 03 GitHub: PR (bei Stacks alles bis hier) mit Merge-Commit mergen; Antwort sofort, Ergebnis über GET …/merge?uuid= */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const n = Number(getRouterParam(event, 'n'))
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: 'Ungültige PR-Nummer.' })
  const parsed = MergeBody.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, message: 'Ungültige Anfrage: Stand des PRs fehlt. Bitte neu laden.' })
  const body = parsed.data
  const d = await deployConfigFor(event, auth.memberId)
  return runGithub(() => runService(() => mergePull(useDb(), actorOf(auth), githubConfig(event), d, n, body)))
})
