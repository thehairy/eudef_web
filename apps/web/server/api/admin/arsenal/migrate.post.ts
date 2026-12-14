import { z } from 'zod'
import { migrateArsenal, requireArsenalLists } from '../../../lib/arsenal-migrate'

const Body = z.object({ backup: z.literal(true, { error: 'Bitte zuerst die Arma-DB in Plesk sichern und das bestätigen.' }) })

/** „Umstellen“ (Superuser, nach bestätigter Sicherung): neue Tabellen einrichten, alte kopieren, vergleichen */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await readValidatedBody(event, Body.parse)
  const db = useDb()
  return runService(async () => {
    await requireArsenalLists(db, { id: auth.memberId, isSuperuser: true })
    return migrateArsenal(db, useArmaEnv(), actorOf(auth))
  })
})
