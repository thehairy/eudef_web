import { PORTAL_REPO_KEY } from '@eudef/domain'
import { loadExtraRepos } from '../../../lib/github-repos'
import { loadPullCommits } from '../../../lib/github'

/** Commits eines gemergten PRs in einem der Repos (`?repo=portal|<id>&number=12`), ohne Merge-Commits; nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const query = getQuery(event)
  const number = Number(query.number)
  if (!Number.isInteger(number) || number <= 0) throw createError({ statusCode: 400, message: 'PR-Nummer fehlt.', data: { message: 'PR-Nummer fehlt.' } })
  const repo = String(query.repo ?? PORTAL_REPO_KEY)
  const base = githubConfig(event)
  let cfg = base
  if (repo !== PORTAL_REPO_KEY) {
    const x = (await loadExtraRepos(useDb(), base, useSecretKey())).find(r => r.view.key === repo)
    if (!x) throw createError({ statusCode: 404, message: 'Repo nicht gefunden.', data: { message: 'Repo nicht gefunden.' } })
    cfg = x.cfg
  }
  return runGithub(async () => ({ commits: await loadPullCommits(cfg, number) }))
})
