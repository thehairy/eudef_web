import { GithubError, loadCommitPage } from '../../lib/github'

/** 07.1 GitHub-Changelog: Commits des Portal-Repos, nur für Superuser. `?page=2` lädt die nächsten 30. */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const page = Math.min(Math.max(Number(getQuery(event).page) || 1, 1), 100)
  const gh = useRuntimeConfig(event).github
  try {
    return await loadCommitPage({
      repo: String(gh.repo ?? ''),
      token: String(gh.token ?? ''),
      branch: String(gh.branch || 'main'),
      liveBranch: String(gh.liveBranch ?? ''),
      apiBase: String(gh.apiBase || 'https://api.github.com'),
    }, page)
  }
  catch (e) {
    if (e instanceof GithubError) throw createError({ statusCode: e.status, message: e.message, data: { message: e.message } })
    throw e
  }
})
