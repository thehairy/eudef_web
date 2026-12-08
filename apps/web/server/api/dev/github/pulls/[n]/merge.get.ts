import { mergeRunStatus } from '../../../../../lib/github-pulls'

/** 03 GitHub: Stand eines angestoßenen Merges (pending, enqueued, merged oder failed mit Grund) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const n = Number(getRouterParam(event, 'n'))
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: 'Ungültige PR-Nummer.' })
  const uuid = String(getQuery(event).uuid ?? '')
  const d = await deployConfigFor(event, auth.memberId)
  return runGithub(() => runService(() => mergeRunStatus(githubConfig(event), d, n, uuid)))
})
