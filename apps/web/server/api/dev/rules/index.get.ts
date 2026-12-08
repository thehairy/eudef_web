import { loadCalcRulesPage } from '../../../lib/calc-rules-page'

/** Entwicklerportal › 10 Rechenregeln (nur Superuser): Versionen, Zustand, Vergleich alt/neu je Person, Verlauf */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const repo = githubConfig(event).repo
  return { ...await loadCalcRulesPage(useDb()), repoUrl: repo ? `https://github.com/${repo}` : null }
})
