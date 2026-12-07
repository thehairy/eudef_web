import { buildInfo, loadDeploySummary } from '../../lib/deploy'
import { loadJobsSummary } from '../../lib/dev-jobs'
import { loadErrorSummary, rememberDeployNo } from '../../lib/errors-log'

/**
 * Entwicklerportal: Kurzstand für Kopfzeile und Seitenleiste (Deploy-Lage, wartende PRs, offene Fehlergruppen). Aus dem
 * Zwischenspeicher; scheitert GitHub oder die Abfrage, kommt null statt eines Fehlers, damit die Seiten trotzdem laden.
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  // 04 Jobs: Zahl der scheiternden Jobs und ob der Takt läuft (aus der Datenbank, ohne GitHub)
  const jobs = await loadJobsSummary(db).then(j => ({ failing: j.failing.length, tick: j.tick })).catch(() => null)
  const deploy = await loadDeploySummary(db, githubConfig(event), deployConfig(event)).catch(() => null)
  await rememberDeployNo(db, buildInfo().commit, deploy?.liveNumber).catch(() => {})
  // 05 Fehlerprotokoll: offene Gruppen
  const errors = await loadErrorSummary(db).then(e => ({ open: e.open, fresh: e.fresh }), () => null)
  return { deploy, jobs, errors }
})
