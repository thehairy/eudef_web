import { loadRepoViews } from '../../../lib/github-repos'

/** 03 GitHub › Repositories: Portal-Repo (fest) und weitere Repos mit Einstellungen; nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const base = githubConfig(event)
  return {
    repos: await loadRepoViews(useDb(), base),
    /** Portal-Token gesetzt (NUXT_GITHUB_TOKEN) */
    hasToken: Boolean(base.token),
    /** Eigene Tokens lassen sich speichern (NUXT_SECRET_KEY) */
    canStoreToken: secrets.available(),
  }
})
