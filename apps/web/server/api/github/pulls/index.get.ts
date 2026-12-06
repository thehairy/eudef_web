import { loadPullPage } from '../../../lib/github'

/** 07.1 GitHub-Changelog: gemergte PRs, nur für Superuser. `?page=2` lädt die nächsten 30, `?q=` sucht. */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const query = getQuery(event)
  const page = Math.min(Math.max(Number(query.page) || 1, 1), 100)
  const q = String(query.q ?? '').slice(0, 200)
  return runGithub(() => loadPullPage(githubConfig(event), page, q))
})
