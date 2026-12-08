import { forgetReadTarget } from '../../../lib/db-console'
import { DbConnectionsInput, saveConnection } from '../../../lib/db-connections'
import { forgetWritePool } from '../../../lib/db-write'

/** 06 Datenbank › Verbindungen: speichern (vorher Probeanmeldung) oder entfernen; nur wer schreiben darf */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbConnectionsInput.parse(b))
  const cfg = useRuntimeConfig()
  return runService(async () => {
    const res = await saveConnection(useDb(), actorOf(auth), { url: String(cfg.databaseUrl), roUrl: String(cfg.databaseRoUrl ?? '') }, useSecretKey(), body)
    // Alte Pools der Verbindung schließen; der nächste Aufruf öffnet mit den neuen Zugangsdaten
    forgetReadTarget(res.key)
    forgetWritePool(res.key)
    return res
  })
})
