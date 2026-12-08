import { DbQuotaInput, saveDbQuota } from '../../../lib/db-usage'

/** 06 Datenbank: Kontingente (Datenbank, Webspace) von Hand eintragen; null = nicht hinterlegt (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DbQuotaInput.parse)
  return runService(() => saveDbQuota(useDb(), actorOf(auth), body))
})
