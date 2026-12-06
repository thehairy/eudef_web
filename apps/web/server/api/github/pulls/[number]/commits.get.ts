import { loadPullCommits } from '../../../../lib/github'

/** 07.1 GitHub-Changelog: Commits eines PRs (ohne Merge-Commits), nur für Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const number = Number(getRouterParam(event, 'number'))
  if (!Number.isInteger(number) || number <= 0) throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  return { commits: await runGithub(() => loadPullCommits(githubConfig(event), number)) }
})
