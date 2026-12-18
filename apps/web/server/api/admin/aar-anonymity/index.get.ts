import { loadAarAnonymity } from '../../../lib/aar-credit'

/** Anonyme Auswertung: ab wie vielen Abgaben Kommentare für alle sichtbar sind (Adminpanel › Missionen › AAR-Fragen) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'aar.questions')
  return loadAarAnonymity(useDb())
})
