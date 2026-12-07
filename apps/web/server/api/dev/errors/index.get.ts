import { buildInfo, loadDeploySummary } from '../../../lib/deploy'
import { loadErrorList, rememberDeployNo } from '../../../lib/errors-log'

/** Entwicklerportal › 05 Fehlerprotokoll (nur Superuser): Kennzahlen und Fehlergruppen mit Stundenbalken */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  // Deploy-Nummer des laufenden Stands aus dem GitHub-Zwischenspeicher (für „NEU SEIT #N“); ohne GitHub nur der Commit
  const deploy = await loadDeploySummary(db, githubConfig(event), deployConfig(event)).catch(() => null)
  await rememberDeployNo(db, buildInfo().commit, deploy?.liveNumber).catch(() => {})
  return runService(() => loadErrorList(db))
})
