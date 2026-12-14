import { z } from 'zod'
import { dropLegacyTables } from '../../../lib/arsenal-migrate'

const Body = z.object({
  backup: z.literal(true, { error: 'Bitte zuerst die Arma-DB in Plesk sichern und das bestätigen.' }),
  confirm: z.literal('LÖSCHEN', { error: 'Zum Bestätigen LÖSCHEN eintippen.' }),
})

/** Alte Tabellen Arsenal_<Klasse> löschen (Superuser, nach der Umstellung und dem Spieltest) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await readValidatedBody(event, Body.parse)
  return runService(() => dropLegacyTables(useDb(), useArmaEnv(), actorOf(auth)))
})
