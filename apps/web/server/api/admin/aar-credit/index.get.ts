import { loadAarCredit } from '../../../lib/aar-credit'

/** Ausfüllpflicht & Zeitstaffel lesen (Adminpanel › Missionen › AAR-Fragen) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'aar.questions')
  return loadAarCredit(useDb())
})
