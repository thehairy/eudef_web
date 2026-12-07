import { loadConnectionInfo, useReadTarget } from '../../../lib/db-console'
import { DbConnectionParam } from '../../../lib/db-connections'

/** 06 Datenbank › Werkzeug: Verbindung (Benutzer, Modus, Version), Grenzen, Tabellenliste (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return runService(async () => loadConnectionInfo(await useReadTarget(DbConnectionParam.parse(getQuery(event).c))))
})
