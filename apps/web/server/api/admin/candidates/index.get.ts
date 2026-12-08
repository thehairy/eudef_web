import { candidateAdmin } from '../../../lib/candidates'

/** Adminpanel › Personal › Anwärter: offene Prüfungen, Anwärter mit Mentor, Bogen je Rang (je nach Recht) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['aar.candidate.decide', 'candidate.mentor', 'ranks.edit'])
  return runService(() => candidateAdmin(useDb(), viewerOf(auth)))
})
