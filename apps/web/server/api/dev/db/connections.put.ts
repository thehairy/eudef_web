import { DbConnectionsInput, saveConnection } from '../../../lib/db-connections'

/** 06 Datenbank › Verbindungen: speichern (vorher Probeanmeldung) oder entfernen; nur wer schreiben darf */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, b => DbConnectionsInput.parse(b))
  const cfg = useRuntimeConfig()
  return runService(() => saveConnection(useDb(), actorOf(auth), { url: String(cfg.databaseUrl), roUrl: String(cfg.databaseRoUrl ?? '') }, useSecretKey(), body))
})
