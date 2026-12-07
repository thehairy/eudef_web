import { AarQuestionBody } from '../../../lib/aar-question-body'
import { aarQuestionAdmin, saveAarQuestion } from '../../../lib/aar-questions'

/** Neue AAR-Frage anlegen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.questions')
  const body = await readValidatedBody(event, AarQuestionBody.parse)
  const db = useDb()
  const id = await runService(() => saveAarQuestion(db, actorOf(auth), null, body))
  return { id, ...await aarQuestionAdmin(db) }
})
