import { loadDeploySummary } from '../../lib/deploy'

/**
 * Entwicklerportal: Kurzstand für Kopfzeile und Seitenleiste (Deploy-Lage, wartende PRs). Aus dem Zwischenspeicher;
 * scheitert GitHub, kommt null statt eines Fehlers, damit die Seiten trotzdem laden.
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  try {
    return { deploy: await loadDeploySummary(useDb(), githubConfig(event), deployConfig(event)) }
  }
  catch {
    return { deploy: null }
  }
})
