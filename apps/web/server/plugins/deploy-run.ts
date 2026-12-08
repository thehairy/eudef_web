import { buildInfo, recordDeployRun } from '../lib/deploy'

/**
 * Entwicklerportal › 02 Deploy: beim Start festhalten, mit welchem Stand (Datei VERSION des Pakets) das Portal läuft.
 * Ohne VERSION (lokal, Tests ohne EUDEF_BUILD) passiert nichts; ein Fehler hält den Start nicht auf.
 */
export default defineNitroPlugin(() => {
  const info = buildInfo()
  if (!info.commit) return
  void recordDeployRun(useDb(), info).catch(e => console.warn(`[deploy] Stand nicht gespeichert: ${(e as Error).message}`))
})
