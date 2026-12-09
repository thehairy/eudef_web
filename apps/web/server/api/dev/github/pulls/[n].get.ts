import { brokenPulls, loadPullReviews } from '../../../../lib/github-pull-reviews'
import { loadPullDetail, mergeToken, planOf, pullNumbers } from '../../../../lib/github-pulls'
import { writeConfig } from '../../../../lib/deploy'

/**
 * Entwicklerportal › 03 GitHub: ein PR des Portal-Repos im Detail (Stand, Checks, Stack, Dateien, Commits) samt der
 * Frage, ob und was ein Merge aus dem Portal mitnimmt, und den Testvermerken. `?refresh=1` fragt GitHub sofort neu.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const n = Number(getRouterParam(event, 'n'))
  if (!Number.isInteger(n) || n < 1) throw createError({ statusCode: 400, message: 'Ungültige PR-Nummer.' })
  const q = getQuery(event)
  const cfg = githubConfig(event)
  const d = await deployConfigFor(event, auth.memberId)
  const db = useDb()
  return runGithub(async () => {
    const detail = await loadPullDetail(cfg, n, q.refresh === '1')
    const write = writeConfig(cfg, d)
    const [broken, reviews] = await Promise.all([brokenPulls(db, pullNumbers(detail)), loadPullReviews(db, n)])
    return { ...detail, branch: cfg.branch, plan: planOf(detail, cfg, Boolean(write.token), broken), token: mergeToken(cfg, d), reviews }
  })
})
