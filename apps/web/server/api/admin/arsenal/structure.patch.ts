import { z } from 'zod'
import { requireArsenalLists, setArsenalStructure } from '../../../lib/arsenal-migrate'

const Body = z.object({ structure: z.enum(['v1', 'v2']) })

/** Struktur von Hand wechseln (Superuser): zurück auf die alten Tabellen, solange es sie gibt */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  return runService(async () => {
    await requireArsenalLists(db, { id: auth.memberId, isSuperuser: true })
    const settings = await setArsenalStructure(db, useArmaEnv(), actorOf(auth), body.structure)
    return { structure: settings.structure }
  })
})
