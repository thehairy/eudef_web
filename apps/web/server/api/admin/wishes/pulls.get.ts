import { searchPulls } from '../../../lib/portal-wishes'

/** PR-Suche für „PR verknüpfen“ im Ticket (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const q = String(getQuery(event).q ?? '').slice(0, 100)
  return { pulls: await runGithub(() => runService(() => searchPulls(githubConfig(event), q))) }
})
