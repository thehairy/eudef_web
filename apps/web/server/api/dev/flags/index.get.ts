import { loadFlagsPage } from '../../../lib/feature-flags'

/** Entwicklerportal › 07 Feature-Schalter (nur Superuser): Schalter mit Stufe, Tester-Liste, Verlauf */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const repo = githubConfig(event).repo
  return { ...await loadFlagsPage(useDb()), repoUrl: repo ? `https://github.com/${repo}` : null }
})
