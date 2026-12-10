import { creditRulesAdmin } from '../../../../lib/credit-rules'

/** Meilenstein-Regeln mit Auszahlungen, Bereiche und Ausbildungs-Meilensteine zur Auswahl (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return creditRulesAdmin(useDb())
})
