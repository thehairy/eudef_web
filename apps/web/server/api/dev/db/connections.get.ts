import { loadConnectionsView } from '../../../lib/db-connections'

/** 06 Datenbank › Verbindungen: Arma-3-Datenbank und Lese-Benutzer, ohne Passwörter (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const cfg = useRuntimeConfig()
  return loadConnectionsView(useDb(), actorOf(auth), { url: String(cfg.databaseUrl), roUrl: String(cfg.databaseRoUrl ?? '') }, useSecretKey())
})
