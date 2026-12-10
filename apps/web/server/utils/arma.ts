import type { ArmaEnv } from '../lib/arma-sync'

/** Arsenal-Abgleich: Portal-Datenbank (Vorlage für die Verbindungs-URL) und Schlüssel der gespeicherten Zugangsdaten */
export function useArmaEnv(): ArmaEnv {
  const cfg = useRuntimeConfig()
  return { url: String(cfg.databaseUrl), roUrl: String(cfg.databaseRoUrl ?? ''), secretKey: String(cfg.secretKey ?? '') }
}
