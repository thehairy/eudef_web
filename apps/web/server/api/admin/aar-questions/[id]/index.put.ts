import { AarQuestionBody } from '../../../../lib/aar-question-body'
import { aarQuestionAdmin, saveAarQuestion } from '../../../../lib/aar-questions'

/** AAR-Frage ändern (auch aktivieren/deaktivieren) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.questions')
  const body = await readValidatedBody(event, AarQuestionBody.parse)
  const db = useDb()
  await runService(() => saveAarQuestion(db, actorOf(auth), idParam(event), body))
  return aarQuestionAdmin(db)
})
