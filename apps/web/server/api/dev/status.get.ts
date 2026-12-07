import { loadDeploySummary } from '../../lib/deploy'
import { loadJobsSummary } from '../../lib/dev-jobs'

/**
 * Entwicklerportal: Kurzstand für Kopfzeile und Seitenleiste (Deploy-Lage, wartende PRs). Aus dem Zwischenspeicher;
 * scheitert GitHub, kommt null statt eines Fehlers, damit die Seiten trotzdem laden.
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  // 04 Jobs: Zahl der scheiternden Jobs und ob der Takt läuft (aus der Datenbank, ohne GitHub)
  const jobs = await loadJobsSummary(useDb()).then(j => ({ failing: j.failing.length, tick: j.tick })).catch(() => null)
  try {
    return { deploy: await loadDeploySummary(useDb(), githubConfig(event), deployConfig(event)), jobs }
  }
  catch {
    return { deploy: null, jobs }
  }
})
