import { AAR_SECTION_KEYS } from '@eudef/domain'
import { z } from 'zod'
import { aarQuestionAdmin, reorderAarQuestions } from '../../../lib/aar-questions'

const Body = z.object({ section: z.enum(AAR_SECTION_KEYS), ids: z.array(z.number().int().positive()).max(200) })

/** Reihenfolge der Fragen eines Abschnitts */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.questions')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  await runService(() => reorderAarQuestions(db, actorOf(auth), body.section, body.ids))
  return aarQuestionAdmin(db)
})
