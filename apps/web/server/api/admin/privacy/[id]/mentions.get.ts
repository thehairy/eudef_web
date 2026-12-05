import { eq, schema as s } from '@eudef/db'
import { textMentions } from '../../../../lib/privacy'

/** Fundstellen des Namens in Freitexten, die bei der Löschung ersetzt werden (DS-05), nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const [r] = await db.select({ name: s.member.callsign, status: s.deletionRequest.status }).from(s.deletionRequest)
    .innerJoin(s.member, eq(s.member.id, s.deletionRequest.memberId)).where(eq(s.deletionRequest.id, idParam(event)))
  if (!r || r.status !== 'open') throw createError({ statusCode: 404, statusMessage: 'Kein offener Löschauftrag' })
  return textMentions(db, r.name)
})
