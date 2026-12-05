import { eq, schema as s } from '@eudef/db'
import { privacyReport } from '../../../../lib/privacy'

/** Bericht zu einem offenen Löschauftrag vor der Löschung (DS-05), nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const [r] = await db.select().from(s.deletionRequest).where(eq(s.deletionRequest.id, idParam(event)))
  if (!r || r.status !== 'open' || !r.memberId) throw createError({ statusCode: 404, statusMessage: 'Kein offener Löschauftrag' })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return runService(() => privacyReport(db, r.memberId!))
})
