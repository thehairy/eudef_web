import { z } from 'zod'
import { runJobNow } from '../../../lib/dev-jobs'

const Body = z.object({ name: z.string().min(1).max(64) })

/** Entwicklerportal › 04 Jobs: „Jetzt ausführen“ über dieselbe Sperre wie der Takt (nur Superuser, mit Audit-Eintrag) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => runJobNow(useDb(), actorOf(auth), await useJobContext(), body.name))
})
