import { aarQuestionAdmin, deleteAarQuestion } from '../../../../lib/aar-questions'

/** AAR-Frage löschen (nur ohne Antworten) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.questions')
  const db = useDb()
  await runService(() => deleteAarQuestion(db, actorOf(auth), idParam(event)))
  return aarQuestionAdmin(db)
})
