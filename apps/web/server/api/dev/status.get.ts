import { loadDbSummary } from '../../lib/db-usage'
import { buildInfo, loadDeploySummary } from '../../lib/deploy'
import { loadJobsSummary } from '../../lib/dev-jobs'
import { loadErrorSummary, rememberDeployNo } from '../../lib/errors-log'

/**
 * Entwicklerportal: Kurzstand für Kopfzeile und Seitenleiste (Deploy-Lage, wartende PRs, scheiternde Jobs, offene
 * Fehlergruppen, Migrationen und Kontingent der Datenbank). Aus dem Zwischenspeicher; scheitert eine Quelle, kommt null
 * statt eines Fehlers, damit die Seiten trotzdem laden.
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const [deploy, jobs, dbUsage] = await Promise.all([
    loadDeploySummary(db, githubConfig(event), deployConfig(event)).catch(() => null),
    // 04 Jobs: Zahl der scheiternden Jobs und ob der Takt läuft (aus der Datenbank, ohne GitHub)
    loadJobsSummary(db).then(j => ({ failing: j.failing.length, tick: j.tick }), () => null),
    // 06 Datenbank: Migrationen vollständig? Anteil am Kontingent
    loadDbSummary(db).then(d => ({ migrationsOk: d.migrations.ok, share: d.share }), () => null),
  ])
  await rememberDeployNo(db, buildInfo().commit, deploy?.liveNumber).catch(() => {})
  // 05 Fehlerprotokoll: offene Gruppen
  const errors = await loadErrorSummary(db).then(e => ({ open: e.open, fresh: e.fresh }), () => null)
  return { deploy, jobs, errors, db: dbUsage }
})
