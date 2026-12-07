import { aarQuestionAdmin } from '../../../lib/aar-questions'

/** Adminpanel › Missionen › AAR-Fragen: Fragenkatalog mit Anzahl der Antworten, Rollen und Bereiche für Bedingungen */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'aar.questions')
  return aarQuestionAdmin(useDb())
})
