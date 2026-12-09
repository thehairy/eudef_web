import { z } from 'zod'
import { setupArsenalTables } from '../../../lib/arsenal-admin'

const Body = z.object({ backup: z.literal(true, { error: 'Bitte zuerst die Arma-DB in Plesk sichern und das bestätigen.' }) })

/** „Tabellen einrichten“ in der Arma-DB (nur Superuser, nach bestätigter Sicherung) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await readValidatedBody(event, Body.parse)
  return runService(() => setupArsenalTables(useDb(), useArmaEnv(), actorOf(auth)))
})
